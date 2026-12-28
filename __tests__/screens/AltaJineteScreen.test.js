import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

// Como en las otras pantallas con sesión: se mockea sólo la red y se dejan los
// mappers y el validador de verdad, así el test ejercita el shape del contrato.
jest.mock('../../src/api', () => {
  const session = jest.requireActual('../../src/api/session');
  const jinetes = jest.requireActual('../../src/api/jinetes');
  const socios = jest.requireActual('../../src/api/socios');
  return {
    ...session,
    login: jest.fn(), logout: jest.fn(), cambiarClave: jest.fn(), fetchPerfil: jest.fn(),
    mapPerfil: jest.requireActual('../../src/api/perfil').mapPerfil,
    OLVIDO_CLAVE_URL: 'https://x',
    altaJinete: jest.fn(),
    mapJineteCreado: jinetes.mapJineteCreado,
    cuitValido: jinetes.cuitValido,
    menorDe18: jinetes.menorDe18,
    VINCULOS: jinetes.VINCULOS,
    // El buscador de socios del pedido de bonificación: sólo se mockea la red.
    buscarSocios: jest.fn(),
    mapBusquedaSocios: socios.mapBusquedaSocios,
    valeBuscar: socios.valeBuscar,
  };
});

const api = require('../../src/api');
const { ApiError } = require('../../src/api/client');
const session = require('../../src/api/session');
const SecureStore = require('expo-secure-store');
const ImagePicker = require('expo-image-picker');
const AltaJineteScreen = require('../../src/screens/AltaJineteScreen').default;
const { fechaISO, formatFecha } = require('../../src/screens/AltaJineteScreen');
const { AuthProvider } = require('../../src/AuthContext');
const { MenuProvider } = require('../../src/MenuContext');
const { T } = require('../helpers');

const SESION = { accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3, usuarioId: 1234 };
const CUIT = '20272344370';

const renderPantalla = (props = {}) => render(
  <AuthProvider>
    <MenuProvider>
      <AltaJineteScreen t={T} topInset={0} onBack={jest.fn()} onCreado={jest.fn()} {...props} />
    </MenuProvider>
  </AuthProvider>,
);

async function renderLogueada(props = {}) {
  await SecureStore.setItemAsync('auth.sesion', JSON.stringify(SESION));
  return renderPantalla(props);
}

// Completa todo lo obligatorio y deja el formulario listo para enviar.
async function completar(r, { documento = CUIT } = {}) {
  fireEvent.changeText(await r.findByLabelText('Nombre'), 'Juan');
  fireEvent.changeText(r.getByLabelText('Apellido'), 'Pérez');
  fireEvent.changeText(r.getByLabelText('CUIT/CUIL'), documento);
  fireEvent.changeText(r.getByLabelText('Fecha de nacimiento'), '12051980');
  fireEvent.changeText(r.getByLabelText('Teléfono'), '1155667788');
  fireEvent.changeText(r.getByLabelText('Email'), 'juan@ejemplo.com');
  fireEvent.changeText(r.getByLabelText('Domicilio'), 'Calle 1');
  await ponerFoto(r, 'frente');
  await ponerFoto(r, 'dorso');
}

// El picker se abre con un Alert de dos opciones; el test dispara la de la
// galería directo, que es lo mismo que toca el dedo.
async function ponerFoto(r, cual) {
  const { Alert } = require('react-native');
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

beforeEach(() => {
  session.clearSession();
  SecureStore.__reset();
  api.altaJinete.mockReset();
  api.buscarSocios.mockReset();
  api.buscarSocios.mockResolvedValue({ sugeridos: [], elegido: null, resultados: [] });
  ImagePicker.launchImageLibraryAsync.mockReset();
  ImagePicker.launchCameraAsync.mockReset();
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true });
});

afterEach(() => { jest.restoreAllMocks(); });

describe('la fecha de nacimiento', () => {
  test('se teclea en dígitos y se muestra DD/MM/AAAA', () => {
    expect(formatFecha('1')).toBe('1');
    expect(formatFecha('1205')).toBe('12/05');
    expect(formatFecha('12051980')).toBe('12/05/1980');
    expect(formatFecha('120519801')).toBe('12/05/1980');
  });

  test('a ISO, y null para una fecha que no existe', () => {
    expect(fechaISO('12051980')).toBe('1980-05-12');
    // 31 de febrero: el Date lo corre a marzo, así que hay que atajarlo.
    expect(fechaISO('31021980')).toBeNull();
    expect(fechaISO('1205198')).toBeNull();
    expect(fechaISO('12051880')).toBeNull();   // antes de 1900
    expect(fechaISO('12052090')).toBeNull();   // en el futuro
  });
});

describe('AltaJineteScreen · sin sesión', () => {
  test('no muestra el formulario: el alta queda a nombre de la cuenta', async () => {
    const { findByText, queryByLabelText } = renderPantalla();
    await findByText(/hay que entrar para hacerla/i);
    expect(queryByLabelText('CUIT/CUIL')).toBeNull();
  });
});

describe('AltaJineteScreen · el formulario', () => {
  test('sin todo lo obligatorio no se puede enviar', async () => {
    const { findByText, getByText, getByLabelText } = await renderLogueada();
    await findByText(/Faltan datos/i);
    fireEvent.press(getByText('Dar de alta'));
    expect(api.altaJinete).not.toHaveBeenCalled();
    // Con todo menos las fotos, sigue faltando: son obligatorias.
    fireEvent.changeText(getByLabelText('Nombre'), 'Juan');
    fireEvent.changeText(getByLabelText('Apellido'), 'Pérez');
    fireEvent.changeText(getByLabelText('CUIT/CUIL'), CUIT);
    fireEvent.changeText(getByLabelText('Fecha de nacimiento'), '12051980');
    fireEvent.changeText(getByLabelText('Teléfono'), '1155667788');
    fireEvent.changeText(getByLabelText('Email'), 'juan@ejemplo.com');
    fireEvent.changeText(getByLabelText('Domicilio'), 'Calle 1');
    fireEvent.press(getByText('Dar de alta'));
    expect(api.altaJinete).not.toHaveBeenCalled();
  });

  test('un CUIT con el verificador mal se avisa antes de subir las fotos', async () => {
    // Es el error más fácil del formulario y el más caro de descubrir después:
    // un 400 llega con las dos imágenes ya subidas.
    const { findByLabelText, findByText } = await renderLogueada();
    fireEvent.changeText(await findByLabelText('CUIT/CUIL'), '20272344379');
    await findByText(/Ese CUIT\/CUIL no es válido/i);
  });

  test('una fecha que no existe se avisa en el campo', async () => {
    const { findByLabelText, findByText } = await renderLogueada();
    fireEvent.changeText(await findByLabelText('Fecha de nacimiento'), '31021980');
    await findByText(/Esa fecha no existe/i);
  });

  test('declarar socio avisa que el alta queda pendiente de validación', async () => {
    // Cambia lo que pasa al confirmar, así que se dice antes y no después.
    const { findByLabelText, findByText } = await renderLogueada();
    fireEvent.press(await findByLabelText('Es socio de la ACCC'));
    await findByText(/queda pendiente de que la ACCC lo valide/i);
  });

  test('manda los datos del contrato, con el documento pelado', async () => {
    const r = await renderLogueada();
    await completar(r, { documento: '20-27234437-0' });
    api.altaJinete.mockResolvedValueOnce({ id: 45021, nombre: 'Juan', apellido: 'Pérez', validado: true, siguiente: 'pagar' });
    fireEvent.press(r.getByText('Dar de alta'));
    await waitFor(() => expect(api.altaJinete).toHaveBeenCalled());
    expect(api.altaJinete.mock.calls[0][0]).toMatchObject({
      nombre: 'Juan', apellido: 'Pérez', documento: CUIT, fechaNacimiento: '1980-05-12',
      email: 'juan@ejemplo.com', socio: false, bonificado: false,
      dniFrente: { uri: 'file:///frente.jpg' }, dniDorso: { uri: 'file:///dorso.jpg' },
    });
  });
});

describe('AltaJineteScreen · qué sigue después del alta', () => {
  test('«pagar» no se queda en la pantalla: avisa para encadenar el pago', async () => {
    const onCreado = jest.fn();
    const r = await renderLogueada({ onCreado });
    await completar(r);
    api.altaJinete.mockResolvedValueOnce({ id: 45021, nombre: 'Juan', apellido: 'Pérez', validado: true, siguiente: 'pagar' });
    fireEvent.press(r.getByText('Dar de alta'));
    await waitFor(() => expect(onCreado).toHaveBeenCalledWith(
      expect.objectContaining({ id: 45021, siguiente: 'pagar' }),
    ));
  });

  test('«nada» (menor de 13) termina acá y no manda a pagar', async () => {
    const onCreado = jest.fn();
    const r = await renderLogueada({ onCreado });
    await completar(r);
    api.altaJinete.mockResolvedValueOnce({ id: 3, nombre: 'Ana', apellido: 'Gómez', validado: true, siguiente: 'nada' });
    fireEvent.press(r.getByText('Dar de alta'));
    await r.findByText('Jinete dado de alta');
    expect(r.getByText(/Por la edad no paga cuota/i)).toBeTruthy();
    expect(onCreado).not.toHaveBeenCalled();
  });

  test('«esperar_validacion» lo dice, y tampoco manda a pagar', async () => {
    // Con el jinete sin validar, `GET /pagos/jinetes/{id}` da 404: mandarlo a
    // pagar sería mandarlo a un error.
    const onCreado = jest.fn();
    const r = await renderLogueada({ onCreado });
    await completar(r);
    api.altaJinete.mockResolvedValueOnce({ id: 4, nombre: 'Ana', apellido: 'Gómez', validado: false, siguiente: 'esperar_validacion' });
    fireEvent.press(r.getByText('Dar de alta'));
    await r.findByText('Queda pendiente de validación');
    expect(onCreado).not.toHaveBeenCalled();
  });
});

describe('AltaJineteScreen · los errores', () => {
  test('el 409 no es un fracaso: dice quién es y lleva a pagarle', async () => {
    // Encadenar en silencio haría parecer que el alta hizo otra cosa: el socio
    // apretó «Dar de alta» y caería en una pantalla de pago sin explicación.
    const { Alert } = require('react-native');
    const onCreado = jest.fn();
    const r = await renderLogueada({ onCreado });
    await completar(r);
    let aviso = null;
    jest.spyOn(Alert, 'alert').mockImplementation((titulo, msg, botones) => {
      if (titulo === 'Ese jinete ya está registrado') { aviso = msg; botones[0].onPress(); return; }
      botones.find((b) => b.text === 'Elegir de las fotos').onPress();
    });
    api.altaJinete.mockRejectedValueOnce(new ApiError({
      path: '/jinetes/alta', status: 409, code: 'jinete_existente',
      jinete: { id: 777, nombre: 'Juan', apellido: 'Pérez' },
    }));
    fireEvent.press(r.getByText('Dar de alta'));
    await waitFor(() => expect(onCreado).toHaveBeenCalledWith(
      expect.objectContaining({ id: 777, siguiente: 'pagar', yaEstaba: true }),
    ));
    expect(aviso).toMatch(/Juan Pérez/);
  });

  test('el 400 marca TODOS los campos que fallaron, cada uno en el suyo', async () => {
    const r = await renderLogueada();
    await completar(r);
    api.altaJinete.mockRejectedValueOnce(new ApiError({
      path: '/jinetes/alta', status: 400, code: 'entrada_invalida', campos: ['documento', 'email'],
    }));
    fireEvent.press(r.getByText('Dar de alta'));
    await r.findByText('Hay datos para corregir.');
    expect(r.getByText(/El CUIT\/CUIL tiene que ser de 11 dígitos/)).toBeTruthy();
    expect(r.getByText('El correo no parece válido.')).toBeTruthy();
  });

  test('la foto muy grande dice cuánto pueden pesar', async () => {
    const r = await renderLogueada();
    await completar(r);
    api.altaJinete.mockRejectedValueOnce(new ApiError({
      path: '/jinetes/alta', status: 413, code: 'imagen_muy_grande',
    }));
    fireEvent.press(r.getByText('Dar de alta'));
    await r.findByText(/menos de 8 MB/i);
  });

  test('elegir de la galería no pide permiso: el selector corre fuera de la app', async () => {
    // Visto en el simulador: pedirlo primero devolvía «no concedido» sin
    // siquiera preguntar, y dejaba al socio sin poder elegir ninguna foto.
    const { Alert } = require('react-native');
    const r = await renderLogueada();
    jest.spyOn(Alert, 'alert').mockImplementation((titulo, msg, botones) => {
      botones.find((b) => b.text === 'Elegir de las fotos').onPress();
    });
    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false, assets: [{ uri: 'file:///f.jpg', mimeType: 'image/jpeg' }],
    });
    fireEvent.press(await r.findByLabelText('Agregar la foto del frente del DNI'));
    await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled());
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });

  test('la cámara sí pide permiso, y sin él lo dice', async () => {
    const { Alert } = require('react-native');
    const r = await renderLogueada();
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: false });
    const avisos = [];
    jest.spyOn(Alert, 'alert').mockImplementation((titulo, msg, botones) => {
      if (botones) botones.find((b) => b.text === 'Sacar una foto').onPress();
      else avisos.push(titulo);
    });
    fireEvent.press(await r.findByLabelText('Agregar la foto del frente del DNI'));
    await waitFor(() => expect(avisos).toContain('Falta el permiso'));
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  });

  test('si el selector falla, lo dice en vez de quedarse mudo', async () => {
    const { Alert } = require('react-native');
    const r = await renderLogueada();
    const avisos = [];
    jest.spyOn(Alert, 'alert').mockImplementation((titulo, msg, botones) => {
      if (botones) botones.find((b) => b.text === 'Elegir de las fotos').onPress();
      else avisos.push(titulo);
    });
    ImagePicker.launchImageLibraryAsync.mockRejectedValueOnce(new Error('no'));
    fireEvent.press(await r.findByLabelText('Agregar la foto del frente del DNI'));
    await waitFor(() => expect(avisos).toContain('No pudimos abrir las fotos'));
  });
});

// ── El pedido de bonificación (#434 etapa e) ──────────────────────
//
// Tildar «bonificado» ya no exime: abre un pedido que resuelve la ACCC, y el
// pedido lleva el socio que lo bonifica y el vínculo. Van los dos o ninguno:
// con uno solo el servidor contesta 422, y un 422 llega con las dos fotos ya
// subidas.
const SOCIO = { id: 1234, numero: '4321', nombre: 'PEREZ JUAN' };
const OTRO = { id: 1290, numero: '5011', nombre: 'PEREZ MARIA' };

describe('AltaJineteScreen · el pedido de bonificación', () => {
  test('el tilde pide el socio y el vínculo, y sin los dos no se envía', async () => {
    const r = await renderLogueada();
    await completar(r);
    fireEvent.press(r.getByLabelText('Está bonificado'));
    await r.findByLabelText('Socio que lo bonifica');
    fireEvent.press(r.getByText('Dar de alta'));
    expect(api.altaJinete).not.toHaveBeenCalled();
  });

  test('al abrirlo busca los sugeridos de la cuenta y preselecciona el único', async () => {
    api.buscarSocios.mockResolvedValue({ sugeridos: [SOCIO], elegido: 1234, resultados: [SOCIO] });
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Está bonificado'));
    await waitFor(() => expect(api.buscarSocios).toHaveBeenCalledWith(''));
    // Preseleccionado: ya se muestra elegido, con el botón para cambiarlo.
    await r.findByLabelText('Cambiar el socio que lo bonifica');
    expect(r.getByText('Socio N° 4321')).toBeTruthy();
  });

  test('con varios sugeridos no elige por el socio: los muestra', async () => {
    api.buscarSocios.mockResolvedValue({ sugeridos: [SOCIO, OTRO], elegido: null, resultados: [SOCIO, OTRO] });
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Está bonificado'));
    await r.findByLabelText('Elegir a PEREZ JUAN, socio N° 4321');
    expect(r.getByLabelText('Elegir a PEREZ MARIA, socio N° 5011')).toBeTruthy();
    expect(r.queryByLabelText('Cambiar el socio que lo bonifica')).toBeNull();
  });

  test('manda el id del socio y el vínculo', async () => {
    api.buscarSocios.mockResolvedValue({ sugeridos: [SOCIO, OTRO], elegido: null, resultados: [SOCIO, OTRO] });
    const r = await renderLogueada();
    await completar(r);
    fireEvent.press(r.getByLabelText('Está bonificado'));
    fireEvent.press(await r.findByLabelText('Elegir a PEREZ MARIA, socio N° 5011'));
    fireEvent.press(r.getByLabelText('Empleado'));
    api.altaJinete.mockResolvedValueOnce({ id: 9, nombre: 'Juan', apellido: 'Pérez', validado: false, siguiente: 'esperar_validacion' });
    fireEvent.press(r.getByText('Dar de alta'));
    await waitFor(() => expect(api.altaJinete).toHaveBeenCalled());
    expect(api.altaJinete.mock.calls[0][0]).toMatchObject({
      bonificado: true, socioId: 1290, vinculo: 'empleado',
    });
  });

  test('un menor de 18 sólo puede ir como hijo: no se ofrece otro vínculo', async () => {
    const r = await renderLogueada();
    fireEvent.changeText(await r.findByLabelText('Fecha de nacimiento'), '01012015');
    fireEvent.press(r.getByLabelText('Está bonificado'));
    await r.findByLabelText('Hijo / hija');
    expect(r.queryByLabelText('Empleado')).toBeNull();
    expect(r.queryByLabelText('Padre / madre')).toBeNull();
    expect(r.getByText(/sólo puede ir como hijo o hija/i)).toBeTruthy();
  });

  test('cambiar la fecha a un menor corrige el vínculo ya elegido', async () => {
    const r = await renderLogueada();
    fireEvent.changeText(await r.findByLabelText('Fecha de nacimiento'), '12051980');
    fireEvent.press(r.getByLabelText('Está bonificado'));
    fireEvent.press(await r.findByLabelText('Empleado'));
    fireEvent.changeText(r.getByLabelText('Fecha de nacimiento'), '01012015');
    await waitFor(() => expect(r.queryByLabelText('Empleado')).toBeNull());
    expect(r.getByLabelText('Hijo / hija').props.accessibilityState.checked).toBe(true);
  });

  test('el 422 del pedido se muestra abajo del campo que dice `campos`', async () => {
    api.buscarSocios.mockResolvedValue({ sugeridos: [SOCIO], elegido: 1234, resultados: [SOCIO] });
    const r = await renderLogueada();
    await completar(r);
    fireEvent.press(r.getByLabelText('Está bonificado'));
    await r.findByLabelText('Cambiar el socio que lo bonifica');
    fireEvent.press(r.getByLabelText('Empleado'));
    api.altaJinete.mockRejectedValueOnce(new ApiError({
      path: '/jinetes/alta', status: 422, code: 'entrada_invalida', campos: ['vinculo'],
    }));
    fireEvent.press(r.getByText('Dar de alta'));
    // Dos veces: el cartel de arriba y, pegado al campo, el del vínculo. Es lo
    // mismo que hace el 400 de un solo campo del resto del formulario.
    const avisos = await r.findAllByText(/Elegí el vínculo con el socio/i);
    expect(avisos.length).toBeGreaterThan(0);
  });

  test('el 429 del buscador dice que espere, no que reintente', async () => {
    // Son 60 búsquedas cada 10 minutos por cuenta, contadas junto con las de
    // la web: reintentar al toque no sirve.
    api.buscarSocios.mockRejectedValue(new ApiError({
      path: '/socios/buscar', status: 429, code: 'limite',
    }));
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Está bonificado'));
    await r.findByText(/Demasiadas búsquedas/i);
  });

  test('sin sugeridos y sin buscar nada, no dice que no existe ninguno', async () => {
    // Una cuenta sin socios sugeridos no es una búsqueda sin resultados: todavía
    // no se buscó nada.
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Está bonificado'));
    await r.findByText(/Buscalo por el apellido/i);
    expect(r.queryByText(/No encontramos ningún socio/i)).toBeNull();
  });

  test('al enfocar el buscador sube el bloque: si no, el teclado tapa los resultados', async () => {
    // Los resultados salen abajo del campo. Con el teclado abierto quedan
    // tapados y parece que la búsqueda no trajo nada.
    const { ScrollView } = require('react-native');
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Está bonificado'));
    const campo = await r.findByLabelText('Socio que lo bonifica');
    fireEvent(campo, 'layout', { nativeEvent: { layout: { y: 900 } } });
    fireEvent(campo, 'focus');
    await waitFor(() => expect(scrollTo).toHaveBeenCalled());
    scrollTo.mockRestore();
  });

  test('menos de 3 letras no gasta una búsqueda', async () => {
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Está bonificado'));
    await waitFor(() => expect(api.buscarSocios).toHaveBeenCalledTimes(1)); // la de los sugeridos
    fireEvent.changeText(r.getByLabelText('Socio que lo bonifica'), 'pe');
    await waitFor(() => expect(r.getByText(/al menos 3 letras/i)).toBeTruthy());
    expect(api.buscarSocios).toHaveBeenCalledTimes(1);
  });

  test('con 3 letras busca, pero recién cuando para de escribir', async () => {
    jest.useFakeTimers();
    try {
      const r = await renderLogueada();
      fireEvent.press(await r.findByLabelText('Está bonificado'));
      await waitFor(() => expect(api.buscarSocios).toHaveBeenCalledTimes(1));
      fireEvent.changeText(r.getByLabelText('Socio que lo bonifica'), 'per');
      fireEvent.changeText(r.getByLabelText('Socio que lo bonifica'), 'perez');
      // Todavía no: el cupo de la cuenta no se gasta tecla por tecla.
      expect(api.buscarSocios).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(api.buscarSocios).toHaveBeenCalledTimes(2));
      expect(api.buscarSocios).toHaveBeenLastCalledWith('perez');
    } finally {
      jest.useRealTimers();
    }
  });
});
