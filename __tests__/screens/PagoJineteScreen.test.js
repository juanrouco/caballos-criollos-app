import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';

// Igual que en las otras pantallas con sesión: mockeamos sólo la red y dejamos
// los mappers de verdad, así el test ejercita el shape real del contrato.
jest.mock('../../src/api', () => {
  const session = jest.requireActual('../../src/api/session');
  const pagos = jest.requireActual('../../src/api/pagos');
  const jinetes = jest.requireActual('../../src/api/jinetes');
  return {
    // La sección también da de alta jinetes nuevos.
    altaJinete: jest.fn(),
    mapJineteCreado: jinetes.mapJineteCreado,
    cuitValido: jinetes.cuitValido,
    // Pieza del pedido de bonificación: la pantalla de alta las usa al
    // renderizar, así que tienen que estar en el mock del barrel.
    menorDe18: jinetes.menorDe18,
    VINCULOS: jinetes.VINCULOS,
    buscarSocios: jest.fn(() => Promise.resolve({ sugeridos: [], elegido: null, resultados: [] })),
    mapBusquedaSocios: jest.requireActual('../../src/api/socios').mapBusquedaSocios,
    valeBuscar: jest.requireActual('../../src/api/socios').valeBuscar,
    ...session,
    login: jest.fn(), logout: jest.fn(), cambiarClave: jest.fn(), fetchPerfil: jest.fn(),
    mapPerfil: jest.requireActual('../../src/api/perfil').mapPerfil,
    OLVIDO_CLAVE_URL: 'https://x',
    buscarJinetePago: jest.fn(),
    jinetesNoVigentes: jest.fn(),
    fetchOpcionesPago: jest.fn(),
    crearPago: jest.fn(),
    fetchPago: jest.fn(),
    // La espera real (los reintentos, el corte, el fallo en el medio) está
    // probada en __tests__/api/pagos.test.js y no se puede reusar acá: usa su
    // propio `fetchPago`, no el mockeado. Acá se reemplaza por el mismo bucle
    // sin dormir, para que la pantalla consulte de verdad el mock.
    esperarAcreditacion: jest.fn(),
    mapJinetePago: pagos.mapJinetePago,
    mapJinetesNoVigentes: pagos.mapJinetesNoVigentes,
    mapOpcionesPago: pagos.mapOpcionesPago,
    mapPagoCreado: pagos.mapPagoCreado,
    mapPago: pagos.mapPago,
  };
});

const api = require('../../src/api');
const { ApiError } = require('../../src/api/client');
const session = require('../../src/api/session');
const SecureStore = require('expo-secure-store');
const { Linking, Alert } = require('react-native');
const ImagePicker = require('expo-image-picker');
const PagoJineteScreen = require('../../src/screens/PagoJineteScreen').default;
const { AuthProvider } = require('../../src/AuthContext');
const { MenuProvider } = require('../../src/MenuContext');
const { T } = require('../helpers');

const SESION = { accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3, usuarioId: 1234 };

const OPCIONES = {
  jinete: { id: 9061104, nombre: 'QA CDEV', apellido: 'Deuda Pago' },
  vigente_hasta: null,
  exento: null,
  opciones: [
    { concepto: 'anual', monto: 45000, vigente_hasta: '2027-12-01' },
    { concepto: 'semestral', monto: 25000, vigente_hasta: '2027-06-01' },
  ],
  pago_pendiente: null,
};

// La lista de no vigentes, como la pagina el contrato: `total` es el padrón
// entero y `jinetes` sólo la página pedida.
const LISTA = {
  pagina: 1,
  por_pagina: 2,
  total: 3,
  jinetes: [
    { id: 11, nombre: 'Ana', apellido: 'Gómez', vigente_hasta: '2025-03-10' },
    { id: 12, nombre: 'Juan', apellido: 'López', vigente_hasta: null },
  ],
};

const renderPantalla = (props = {}) => render(
  <AuthProvider>
    <MenuProvider>
      <PagoJineteScreen t={T} topInset={0} onBack={jest.fn()} {...props} />
    </MenuProvider>
  </AuthProvider>,
);

async function renderLogueada(props = {}) {
  await SecureStore.setItemAsync('auth.sesion', JSON.stringify(SESION));
  return renderPantalla(props);
}

// La sección abre en la lista de no vigentes; el buscar por documento está a un
// toque, para el jinete que no está en la lista (el que está al día).
async function renderPorDocumento() {
  const r = await renderLogueada();
  fireEvent.press(await r.findByText('Buscar por documento'));
  return r;
}

// El alta del jinete, completa. El detalle del formulario está probado en
// __tests__/screens/AltaJineteScreen.test.js; acá sólo hace falta para llegar
// al encadenado con el pago.
async function completarAlta(r) {
  // La lista queda montada atrás con su filtro, que también tiene «Apellido» y
  // «Nombre»: el del alta es el último que se montó.
  const ultimo = (label) => r.getAllByLabelText(label).at(-1);
  fireEvent.changeText(ultimo('Nombre'), 'Juan');
  fireEvent.changeText(ultimo('Apellido'), 'Pérez');
  fireEvent.changeText(r.getByLabelText('CUIT/CUIL'), '20272344370');
  fireEvent.changeText(r.getByLabelText('Fecha de nacimiento'), '12051980');
  fireEvent.changeText(r.getByLabelText('Teléfono'), '1155667788');
  fireEvent.changeText(r.getByLabelText('Email'), 'juan@ejemplo.com');
  fireEvent.changeText(r.getByLabelText('Domicilio'), 'Calle 1');
  for (const cual of ['frente', 'dorso']) {
    const spy = jest.spyOn(Alert, 'alert').mockImplementation((titulo, msg, botones) => {
      botones.find((b) => b.text === 'Elegir de las fotos').onPress();
    });
    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false, assets: [{ uri: `file:///${cual}.jpg`, mimeType: 'image/jpeg' }],
    });
    fireEvent.press(r.getByLabelText(`Agregar la foto del ${cual} del DNI`));
    await waitFor(() => r.getByLabelText(`Cambiar la foto del ${cual} del DNI`));
    spy.mockRestore();
  }
}

beforeEach(() => {
  session.clearSession();
  SecureStore.__reset();
  api.altaJinete.mockReset();
  ImagePicker.launchImageLibraryAsync.mockReset();
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
  api.buscarJinetePago.mockReset();
  api.jinetesNoVigentes.mockReset();
  api.jinetesNoVigentes.mockResolvedValue({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] });
  api.fetchOpcionesPago.mockReset();
  api.crearPago.mockReset();
  api.fetchPago.mockReset();
  api.esperarAcreditacion.mockReset();
  api.esperarAcreditacion.mockImplementation(async (id) => {
    let ultimo = null;
    for (let i = 0; i < 5; i += 1) {
      ultimo = api.mapPago(await api.fetchPago(id));
      if (ultimo?.estado && ultimo.estado !== 'pendiente') return ultimo;
    }
    return ultimo;
  });
  // El `mockReset` no es de más: espiar dos veces el mismo método devuelve el
  // espía que ya estaba, con las llamadas del test anterior adentro, y un
  // `not.toHaveBeenCalled()` pasaría o fallaría según el orden de los tests.
  jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(true);
});

afterEach(() => { jest.restoreAllMocks(); });

describe('PagoJineteScreen · sin sesión', () => {
  test('no pide el documento: el pago queda a nombre de la cuenta', async () => {
    const { findByText, queryByLabelText } = renderPantalla();
    await findByText(/hay que entrar para hacerlo/i);
    expect(queryByLabelText('Documento')).toBeNull();
    expect(api.buscarJinetePago).not.toHaveBeenCalled();
  });
});

describe('PagoJineteScreen · la lista de no vigentes', () => {
  test('la sección abre en la lista, sin filtro, y cada fila ofrece Realizar Pago', async () => {
    api.jinetesNoVigentes.mockResolvedValueOnce(LISTA);
    const { findByText, getByLabelText } = await renderLogueada();
    await findByText('Gómez, Ana');
    expect(api.jinetesNoVigentes).toHaveBeenCalledWith({ apellido: '', nombre: '', pagina: 1 });
    expect(getByLabelText('Realizar Pago de Ana Gómez')).toBeTruthy();
    expect(getByLabelText('Realizar Pago de Juan López')).toBeTruthy();
    // El total es el padrón entero, no los dos de la página.
    expect(findByText(/3 jinetes con la cuota vencida/)).toBeTruthy();
  });

  test('el que nunca pagó no muestra una fecha inventada', async () => {
    api.jinetesNoVigentes.mockResolvedValueOnce(LISTA);
    const { findByText } = await renderLogueada();
    await findByText('Venció el 10/03/2025');
    expect(await findByText('Nunca pagó la cuota')).toBeTruthy();
  });

  test('el filtro viaja al tocar Buscar, no a cada letra', async () => {
    // Es el padrón entero: un POST por tecla sobre miles de jinetes.
    api.jinetesNoVigentes.mockResolvedValueOnce(LISTA);
    const { findByLabelText, getByText } = await renderLogueada();
    fireEvent.changeText(await findByLabelText('Apellido'), 'gom');
    expect(api.jinetesNoVigentes).toHaveBeenCalledTimes(1);
    api.jinetesNoVigentes.mockResolvedValueOnce({ ...LISTA, total: 1, jinetes: [LISTA.jinetes[0]] });
    fireEvent.press(getByText('Buscar'));
    await waitFor(() => expect(api.jinetesNoVigentes).toHaveBeenCalledWith({ apellido: 'gom', nombre: '', pagina: 1 }));
  });

  test('«Ver más» pide la página siguiente y la suma a lo que ya se vio', async () => {
    api.jinetesNoVigentes.mockResolvedValueOnce(LISTA);
    const { findByText, getByLabelText, getByText } = await renderLogueada();
    await findByText('Gómez, Ana');
    api.jinetesNoVigentes.mockResolvedValueOnce({
      pagina: 2, por_pagina: 2, total: 3,
      jinetes: [{ id: 13, nombre: 'Rosa', apellido: 'Pérez', vigente_hasta: '2024-01-01' }],
    });
    fireEvent.press(getByLabelText('Ver más jinetes'));
    await findByText('Pérez, Rosa');
    expect(api.jinetesNoVigentes).toHaveBeenLastCalledWith({ apellido: '', nombre: '', pagina: 2 });
    expect(getByText('Gómez, Ana')).toBeTruthy();
    expect(getByText('López, Juan')).toBeTruthy();
  });

  test('un filtro sin resultados lo dice, y no parece una lista vacía', async () => {
    api.jinetesNoVigentes.mockResolvedValueOnce({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] });
    const { findByLabelText, getByText, findByText } = await renderLogueada();
    await findByText('No hay jinetes con la cuota vencida.');
    fireEvent.changeText(await findByLabelText('Apellido'), 'zzzz');
    api.jinetesNoVigentes.mockResolvedValueOnce({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] });
    fireEvent.press(getByText('Buscar'));
    await findByText('Ningún jinete con la cuota vencida coincide con eso.');
  });

  test('al terminar el pago vuelve a la lista, recargada: el que pagó ya no debe', async () => {
    api.jinetesNoVigentes.mockResolvedValueOnce(LISTA);
    const { findByText, getByLabelText, getByText } = await renderLogueada();
    await findByText('Gómez, Ana');
    api.fetchOpcionesPago.mockResolvedValueOnce({ ...OPCIONES, jinete: { id: 11, nombre: 'Ana', apellido: 'Gómez' } });
    fireEvent.press(getByLabelText('Realizar Pago de Ana Gómez'));
    api.crearPago.mockResolvedValueOnce({ id: 820, estado: 'pendiente', concepto: 'anual', monto: 45000, checkout_url: 'https://mp/820' });
    fireEvent.press(await findByText('Cuota anual'));
    await findByText('Esperando el pago');
    api.fetchPago.mockResolvedValueOnce({
      id: 820, estado: 'acreditado', concepto: 'anual', monto: 45000,
      jinete: { id: 11, nombre: 'Ana', apellido: 'Gómez' }, vigente_hasta: '2027-12-01',
    });
    fireEvent.press(getByText('Ya pagué, ver el estado'));
    await findByText('Pago acreditado');
    // La lista que quedó atrás está vieja: Ana ya no debe.
    api.jinetesNoVigentes.mockResolvedValueOnce({ pagina: 1, por_pagina: 2, total: 2, jinetes: [LISTA.jinetes[1]] });
    fireEvent.press(getByText('Listo'));
    await findByText('López, Juan');
    expect(api.jinetesNoVigentes).toHaveBeenCalledTimes(2);
  });

  test('la lista ofrece dar de alta un jinete, y el alta termina en su pago', async () => {
    // Es el punto 3 de la web: después de cargarlo, va derecho a pagar.
    api.jinetesNoVigentes.mockResolvedValueOnce(LISTA);
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    fireEvent.press(r.getByText('Dar de alta un jinete'));
    await r.findByText('Nuevo jinete');
    await completarAlta(r);
    api.altaJinete.mockResolvedValueOnce({ id: 45021, nombre: 'Juan', apellido: 'Pérez', validado: true, siguiente: 'pagar' });
    api.fetchOpcionesPago.mockResolvedValueOnce({ ...OPCIONES, jinete: { id: 45021, nombre: 'Juan', apellido: 'Pérez' } });
    fireEvent.press(r.getByText('Dar de alta'));
    // Sin pasar por la lista ni por el buscador: cae en las opciones del nuevo.
    await r.findByText('Cuota anual');
    expect(api.fetchOpcionesPago).toHaveBeenCalledWith(45021);
  });

  test('el buscar por documento vacío ofrece darlo de alta ahí mismo', async () => {
    // Que no esté es justo cuando el socio sabe que hay que crearlo.
    const { findByText, getByText, findByLabelText } = await renderPorDocumento();
    fireEvent.changeText(await findByLabelText('Documento'), '12345678');
    api.buscarJinetePago.mockResolvedValueOnce([]);
    fireEvent.press(getByText('Buscar'));
    await findByText(/número completo y exacto/i);
    fireEvent.press(getByText('Dar de alta un jinete'));
    await findByText('Nuevo jinete');
  });

  test('elegir uno de la lista va a sus opciones de pago', async () => {
    api.jinetesNoVigentes.mockResolvedValueOnce(LISTA);
    const { findByText, getByLabelText } = await renderLogueada();
    await findByText('Gómez, Ana');
    api.fetchOpcionesPago.mockResolvedValueOnce({ ...OPCIONES, jinete: { id: 11, nombre: 'Ana', apellido: 'Gómez' } });
    fireEvent.press(getByLabelText('Realizar Pago de Ana Gómez'));
    await findByText('Cuota anual');
    expect(api.fetchOpcionesPago).toHaveBeenCalledWith(11);
  });
});

describe('PagoJineteScreen · buscar el jinete', () => {
  test('el documento incompleto no habilita el botón: la coincidencia es exacta', async () => {
    const { findByLabelText, getByText } = await renderPorDocumento();
    const campo = await findByLabelText('Documento');
    fireEvent.changeText(campo, '906');
    fireEvent.press(getByText('Buscar'));
    expect(api.buscarJinetePago).not.toHaveBeenCalled();
    fireEvent.changeText(campo, '9061104');
    api.buscarJinetePago.mockResolvedValueOnce([{ id: 9061104, nombre: 'QA CDEV', apellido: 'Deuda Pago' }]);
    fireEvent.press(getByText('Buscar'));
    await waitFor(() => expect(api.buscarJinetePago).toHaveBeenCalledWith({ documento: '9061104' }));
  });

  test('sin resultados lo dice y aclara que el número va completo', async () => {
    const { findByLabelText, getByText, findByText } = await renderPorDocumento();
    fireEvent.changeText(await findByLabelText('Documento'), '12345678');
    api.buscarJinetePago.mockResolvedValueOnce([]);
    fireEvent.press(getByText('Buscar'));
    await findByText(/número completo y exacto/i);
  });

  test('elegir el jinete pasa a sus opciones, con los montos del servidor', async () => {
    const { findByLabelText, getByText, findByText } = await renderPorDocumento();
    fireEvent.changeText(await findByLabelText('Documento'), '9061104');
    api.buscarJinetePago.mockResolvedValueOnce([{ id: 9061104, nombre: 'QA CDEV', apellido: 'Deuda Pago' }]);
    fireEvent.press(getByText('Buscar'));
    api.fetchOpcionesPago.mockResolvedValueOnce(OPCIONES);
    fireEvent.press(await findByText('QA CDEV Deuda Pago'));
    await findByText('Cuota anual');
    expect(api.fetchOpcionesPago).toHaveBeenCalledWith(9061104);
    expect(getByText('$ 45.000')).toBeTruthy();
    expect(getByText('$ 25.000')).toBeTruthy();
    expect(getByText('Sin cuota paga')).toBeTruthy();
  });
});

describe('PagoJineteScreen · las opciones', () => {
  test('desde el alta arranca en las opciones y no pide documento', async () => {
    api.fetchOpcionesPago.mockResolvedValueOnce(OPCIONES);
    const { findByText, queryByLabelText } = await renderLogueada({ jinete: 9061104 });
    await findByText('Cuota anual');
    expect(queryByLabelText('Documento')).toBeNull();
  });

  test('un jinete exento no paga y no se le ofrece nada', async () => {
    api.fetchOpcionesPago.mockResolvedValueOnce({
      jinete: { id: 7, nombre: 'Ana', apellido: 'Gómez' }, exento: 'socio', opciones: [], vigente_hasta: null,
    });
    const { findByText, queryByText } = await renderLogueada({ jinete: 7 });
    await findByText(/es socio de la ACCC y no paga cuota/i);
    expect(queryByText('Cuota anual')).toBeNull();
  });

  test('una cuota vencida no se anuncia como paga', async () => {
    // Visto contra cdev: el jinete vencido en 2020 leía «Cuota paga hasta el
    // 01/01/2020», que dice lo contrario de lo que pasa.
    api.fetchOpcionesPago.mockResolvedValueOnce({ ...OPCIONES, vigente_hasta: '2020-01-01' });
    const { findByText, queryByText } = await renderLogueada({ jinete: 9061104 });
    await findByText('Cuota vencida el 01/01/2020');
    expect(queryByText('Cuota paga hasta el 01/01/2020')).toBeNull();
    // Y tampoco se avisa que pierde días que ya perdió.
    expect(queryByText(/no se suman/i)).toBeNull();
  });

  test('con la cuota todavía paga avisa que la nueva arranca hoy', async () => {
    // Pagar antes de vencer pierde los días que quedaban: es plata del socio y
    // nada más se lo dice.
    const futuro = new Date(Date.now() + 90 * 86400e3).toISOString().slice(0, 10);
    api.fetchOpcionesPago.mockResolvedValueOnce({ ...OPCIONES, vigente_hasta: futuro });
    const { findByText } = await renderLogueada({ jinete: 9061104 });
    await findByText(/los días que le quedaban no se suman/i);
  });

  test('un pendiente de hoy se ofrece consultar antes que pagar de nuevo', async () => {
    api.fetchOpcionesPago.mockResolvedValueOnce({ ...OPCIONES, pago_pendiente: { id: 812, concepto: 'anual' } });
    const { findByText } = await renderLogueada({ jinete: 9061104 });
    const aviso = await findByText('Tenés un pago empezado hoy');
    api.fetchPago.mockResolvedValueOnce({ id: 812, estado: 'pendiente', concepto: 'anual', monto: 45000 });
    fireEvent.press(aviso);
    await findByText('Esperando el pago');
    // Un pago que ya venía empezado no trae checkout_url: no hay nada que abrir.
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(api.fetchPago).toHaveBeenCalledWith(812);
  });

  test('desde el alta, «Listo» cierra la hoja y no vuelve a las opciones', async () => {
    // Pagando dentro de una inscripción no hay paso previo adentro de la
    // pantalla: lo que sigue es la inscripción que quedó armada atrás.
    const onBack = jest.fn();
    const onAcreditado = jest.fn();
    api.fetchOpcionesPago.mockResolvedValue(OPCIONES);
    const { findByText, getByText } = await renderLogueada({ jinete: 9061104, onBack, onAcreditado });
    api.crearPago.mockResolvedValueOnce({ id: 830, estado: 'pendiente', concepto: 'anual', monto: 45000, checkout_url: 'https://mp/830' });
    fireEvent.press(await findByText('Cuota anual'));
    await findByText('Esperando el pago');
    api.fetchPago.mockResolvedValueOnce({
      id: 830, estado: 'acreditado', concepto: 'anual', monto: 45000,
      jinete: { id: 9061104, nombre: 'QA CDEV', apellido: 'Deuda Pago' }, vigente_hasta: '2027-12-01',
    });
    fireEvent.press(getByText('Ya pagué, ver el estado'));
    // El comprobante se ve: acreditar no cierra nada por su cuenta.
    await findByText('Pago acreditado');
    expect(onAcreditado).toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
    fireEvent.press(getByText('Listo'));
    expect(onBack).toHaveBeenCalled();
  });

  test('la opción de evento pide elegir el evento antes de cobrar', async () => {
    api.fetchOpcionesPago.mockResolvedValueOnce({
      ...OPCIONES,
      opciones: [
        ...OPCIONES.opciones,
        { concepto: 'evento', monto: 15000, eventos: [{ id: 3260, denominacion: 'Exposición de Otoño', desde: '2026-12-10' }] },
      ],
    });
    const { findByText, getByLabelText } = await renderLogueada({ jinete: 9061104 });
    await findByText('Exposición de Otoño');
    // Sin evento elegido el botón está deshabilitado y no llama a la API.
    fireEvent.press(getByLabelText('Pagar el registro en el evento'));
    expect(api.crearPago).not.toHaveBeenCalled();
    fireEvent.press(await findByText('Exposición de Otoño'));
    api.crearPago.mockResolvedValueOnce({ id: 813, estado: 'pendiente', concepto: 'evento', monto: 15000, checkout_url: 'https://mp/ev' });
    fireEvent.press(getByLabelText('Pagar el registro en el evento'));
    await waitFor(() => expect(api.crearPago).toHaveBeenCalledWith({ jinete: 9061104, concepto: 'evento', evento: 3260 }));
  });

  test('tiene_saldo_a_favor manda a la web y no ofrece reintentar', async () => {
    api.fetchOpcionesPago.mockResolvedValueOnce(OPCIONES);
    const { findByText, queryByText, getByLabelText } = await renderLogueada({ jinete: 9061104 });
    await findByText('Cuota anual');
    api.crearPago.mockRejectedValueOnce(new ApiError({ path: '/pagos', status: 409, code: 'tiene_saldo_a_favor' }));
    fireEvent.press(getByLabelText('Cuota anual, $ 45.000'));
    await findByText(/caballoscriollos\.com/i);
    expect(queryByText('Probar de nuevo')).toBeNull();
  });

  test('el 409 pago_no_pendiente lleva al pago que se acreditó, no a un error', async () => {
    api.fetchOpcionesPago.mockResolvedValueOnce(OPCIONES);
    const { findByText, getByLabelText } = await renderLogueada({ jinete: 9061104 });
    await findByText('Cuota anual');
    api.crearPago.mockRejectedValueOnce(new ApiError({ path: '/pagos', status: 409, code: 'pago_no_pendiente', id: 812 }));
    api.fetchPago.mockResolvedValueOnce({ id: 812, estado: 'acreditado', concepto: 'anual', monto: 45000, vigente_hasta: '2027-12-01', jinete: OPCIONES.jinete });
    fireEvent.press(getByLabelText('Cuota anual, $ 45.000'));
    await findByText('Pago acreditado');
    expect(api.fetchPago).toHaveBeenCalledWith(812);
  });
});

describe('PagoJineteScreen · el checkout y la vuelta', () => {
  async function hastaElCheckout() {
    api.fetchOpcionesPago.mockResolvedValueOnce(OPCIONES);
    const utils = await renderLogueada({ jinete: 9061104, onAcreditado: utils_onAcreditado });
    await utils.findByText('Cuota anual');
    api.crearPago.mockResolvedValueOnce({
      id: 812, estado: 'pendiente', concepto: 'anual', monto: 45000,
      vigente_hasta: '2027-12-01', checkout_url: 'https://mp/checkout?pref_id=1',
    });
    fireEvent.press(utils.getByLabelText('Cuota anual, $ 45.000'));
    await utils.findByText('Esperando el pago');
    return utils;
  }
  const utils_onAcreditado = jest.fn();

  beforeEach(() => utils_onAcreditado.mockReset());

  test('abre el checkout de Mercado Pago afuera de la app', async () => {
    await hastaElCheckout();
    expect(Linking.openURL).toHaveBeenCalledWith('https://mp/checkout?pref_id=1');
  });

  test('«Ya pagué» consulta hasta que acredita, porque acredita el webhook', async () => {
    const { getByText, findByText } = await hastaElCheckout();
    api.fetchPago
      .mockResolvedValueOnce({ id: 812, estado: 'pendiente', concepto: 'anual', monto: 45000 })
      .mockResolvedValueOnce({
        id: 812, estado: 'acreditado', concepto: 'anual', monto: 45000,
        vigente_hasta: '2027-12-01', jinete: OPCIONES.jinete,
      });
    await act(async () => { fireEvent.press(getByText('Ya pagué, ver el estado')); });
    await findByText('Pago acreditado');
    expect(findByText(/paga hasta el 01\/12\/2027/i)).toBeTruthy();
    expect(utils_onAcreditado).toHaveBeenCalledTimes(1);
  });

  test('un pago rechazado sigue pendiente, y se invita a probar otro medio', async () => {
    // El contrato: un rechazo en MP no anula el pago. Pintarlo como fracaso
    // mandaría al socio a empezar todo de nuevo sin necesidad.
    const { getByText, findByText, queryByText } = await hastaElCheckout();
    api.fetchPago.mockResolvedValue({ id: 812, estado: 'pendiente', concepto: 'anual', monto: 45000 });
    await act(async () => { fireEvent.press(getByText('Ya pagué, ver el estado')); });
    await findByText(/probar con otro medio/i);
    expect(queryByText('Pago acreditado')).toBeNull();
    expect(utils_onAcreditado).not.toHaveBeenCalled();
  });

  test('un pago anulado se dice como tal y cierra el paso', async () => {
    const { getByText, findByText } = await hastaElCheckout();
    api.fetchPago.mockResolvedValueOnce({ id: 812, estado: 'anulado', concepto: 'anual', monto: 45000 });
    await act(async () => { fireEvent.press(getByText('Ya pagué, ver el estado')); });
    await findByText('El pago se anuló');
    expect(getByText('Listo')).toBeTruthy();
  });
});
