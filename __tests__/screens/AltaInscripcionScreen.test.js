import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { Keyboard, ScrollView } from 'react-native';

jest.mock('../../src/api', () => {
  const alta = jest.requireActual('../../src/api/alta');
  const jinetes = jest.requireActual('../../src/api/jinetes');
  return {
    // El alta de un jinete nuevo se ofrece desde el buscador del paso 5.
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
    fetchEventosAlta: jest.fn(),
    buscarAnimalesAlta: jest.fn(),
    fetchOpcionesAlta: jest.fn(),
    buscarJinetes: jest.fn(),
    buscarDomadores: jest.fn(),
    buscarYuntaCandidatos: jest.fn(),
    fetchEquipos: jest.fn(),
    crearEquipo: jest.fn(),
    mapYuntaCandidato: alta.mapYuntaCandidato,
    mapEquipo: alta.mapEquipo,
    mapEquipoCreado: alta.mapEquipoCreado,
    companieroAPayload: alta.companieroAPayload,
    integranteAPayload: alta.integranteAPayload,
    crearInscripcion: jest.fn(),
    // El resumen cotiza antes de confirmar: la ficha del animal da el número
    // de propietario y con eso se pide el precio.
    fetchAnimal: jest.fn(),
    cotizarInscripcion: jest.fn(),
    cuerpoCotizacion: alta.cuerpoCotizacion,
    mapCotizacion: alta.mapCotizacion,
    propietarioDelAnimal: alta.propietarioDelAnimal,
    // Y la participación muestra el costo de cada opción, por el mismo camino:
    // la ficha del animal da el propietario y con eso se piden los costos.
    fetchCostosEvento: jest.fn(),
    mapCostos: alta.mapCostos,
    precioDe: alta.precioDe,
    fetchAnimalPedigree: jest.fn(),
    fetchAlertasAlta: jest.fn(),
    fetchCabanias: jest.fn(),
    mapAlertas: alta.mapAlertas,
    mapEventoAlta: alta.mapEventoAlta,
    mapAnimalAlta: alta.mapAnimalAlta,
    mapOpciones: alta.mapOpciones,
    mapJinete: alta.mapJinete,
    mapAltaCreada: alta.mapAltaCreada,
    animalAPayload: alta.animalAPayload,
    // El alta monta PagoJineteScreen (el «Pagar la cuota» del jinete impago),
    // que importa del mismo barrel: sin esto, abrirlo revienta con «no es una
    // función». El flujo del pago se prueba en PagoJineteScreen.test.js.
    buscarJinetePago: jest.fn(),
    fetchOpcionesPago: jest.fn(),
    crearPago: jest.fn(),
    fetchPago: jest.fn(),
    esperarAcreditacion: jest.fn(),
    mapJinetePago: jest.requireActual('../../src/api/pagos').mapJinetePago,
    mapOpcionesPago: jest.requireActual('../../src/api/pagos').mapOpcionesPago,
    mapPagoCreado: jest.requireActual('../../src/api/pagos').mapPagoCreado,
    mapPago: jest.requireActual('../../src/api/pagos').mapPago,
  };
});

const api = require('../../src/api');
const { ApiError } = require('../../src/api/client');
const AltaInscripcionScreen = require('../../src/screens/AltaInscripcionScreen').default;
const { T } = require('../helpers');

const EVENTO = {
  id: 9059001, nombre: 'Expo Palermo 2026', inscripcion_hasta: '2026-07-01',
  evento_desde: '2026-07-20', por_rehacer: false, pide_renspa: false, alertas: [],
};
const ANIMAL = { id: 'exis:9059010', nombre: 'LA ÑANDÚ', sba: '123456', rp: '45', sexo: 2, ya_inscripto: false };
const OPCIONES = {
  morfologia: { categoria: { id: 12, nombre: 'Potrancas' }, habilitada: true },
  tipo_aptitud: { categoria: null, habilitada: false },
  pruebas: [
    { prueba: { id: 1, nombre: 'Rienda' }, modalidad: 'individual',
      categorias: [{ id: 12, nombre: 'Mayor', habilitada: true, cupo: 30, ocupacion: 12, lista_espera: false }] },
    { prueba: { id: 2, nombre: 'Paleteada' }, modalidad: 'yunta',
      categorias: [{ id: 7, nombre: 'Mayor', habilitada: true, cupo: 20, ocupacion: 1, lista_espera: false }] },
  ],
};

// La cotización que contesta el servidor por default: el caso de
// `hastaConfirmar` (sólo morfología), con la tarifa del propietario.
const COTIZACION = {
  evento: 9059001, propietario: '4000',
  tarifa: { clave: 'ACTIVO', porcentaje: 0, texto: 'Socio Activo (por el propietario Nº 4000)' },
  morfologia: { categoria: 12, precio: 15000 }, tipo_aptitud: null, pruebas: [], total: 15000,
};

// Los costos del evento para ese propietario: lo que se muestra al lado de
// cada opción mientras se elige.
const COSTOS = {
  evento: 9059001, propietario: '4000',
  tarifa: { clave: 'ACTIVO', porcentaje: 0, texto: 'Socio Activo (por el propietario Nº 4000)' },
  morfologia: [{ categoria: { id: 12, nombre: 'Potrancas' }, precio: 15000 }],
  tipo_aptitud: [],
  pruebas: [
    { prueba: { id: 1, nombre: 'Rienda' }, modalidad: 'individual',
      categorias: [{ id: 12, nombre: 'Mayor', propia: false, precio: 8000 }] },
    { prueba: { id: 2, nombre: 'Paleteada' }, modalidad: 'yunta',
      categorias: [{ id: 7, nombre: 'Mayor', propia: false, precio: 12000 }] },
  ],
};

// Padrón con el animal que se inscribe + dos compañeros, como lo trae A7.
const EQUIPO = {
  id: 9059040, nombre: 'EL TRÍO', anio: 2026,
  animales: [
    { id: 'exis:9059010', nombre: 'LA ÑANDÚ', sba: '123456', rp: '45', sexo: 2,
      jinete: { id: 31, nombre: 'Ana', apellido: 'Gómez' } },
    { id: 'pdre:1', nombre: 'EL PRIMERO', sba: '1', rp: '1', sexo: 1, jinete: null },
    { id: 'exis:2', nombre: 'LA SEGUNDA', sba: '2', rp: '2', sexo: 2, jinete: null },
  ],
  habilitado: true, jinetes_inhabilitados: [], bloqueado: false, bloqueado_por: null,
};

const renderAlta = (onSalir = jest.fn(), onHecho = jest.fn()) =>
  render(<AltaInscripcionScreen t={T} topInset={0} onSalir={onSalir} onHecho={onHecho} />);

// Lleva el asistente hasta la pantalla de participación. Va montado porque es
// la única presentación que ofrece pruebas funcionales, y casi todo lo que se
// prueba desde acá pasa por ellas.
async function hastaParticipacion(utils) {
  fireEvent.press(await utils.findByText('Expo Palermo 2026'));
  fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
  fireEvent.press(utils.getByText('Hembra'));
  fireEvent.press(utils.getByText('Buscar'));
  fireEvent.press(await utils.findByText('LA ÑANDÚ'));
  fireEvent.press(await utils.findByText('Montado'));
  fireEvent.press(utils.getByText('Continuar'));
  fireEvent.press(await utils.findByLabelText('Cabaña'));
  fireEvent.press(await utils.findByText('LA ESTANCIA'));
  fireEvent.changeText(utils.getByLabelText('Provincia'), 'Córdoba');
  fireEvent.changeText(utils.getByLabelText('Localidad'), 'Jesús María');
  fireEvent.press(utils.getByText('Continuar'));
  await utils.findByText('Pruebas');
}

// Elige un jinete desde el selector indicado. El jinete es obligatorio, así que
// casi todos los flujos que siguen de participación pasan por acá.
async function ponerJinete(utils, etiqueta = 'Elegir jinete') {
  fireEvent.press(await utils.findByText(etiqueta));
  await utils.findByLabelText('Apellido');
  fireEvent.changeText(utils.getByLabelText('Apellido'), 'Gómez');
  fireEvent.press(utils.getByText('Buscar'));
  fireEvent.press(await utils.findByText('Gómez Ana'));
  return utils.findByText('Pruebas');
}

beforeEach(() => {
  api.fetchEventosAlta.mockReset().mockResolvedValue([EVENTO]);
  api.fetchAnimal.mockReset().mockResolvedValue(
    { id: 'exis:9059010', nombre: 'LA ÑANDÚ', propietario: { numero: '4000', nombre: 'LA CABAÑA' } },
  );
  api.cotizarInscripcion.mockReset().mockResolvedValue(COTIZACION);
  api.fetchCostosEvento.mockReset().mockResolvedValue(COSTOS);
  api.buscarAnimalesAlta.mockReset().mockResolvedValue([ANIMAL]);
  api.fetchOpcionesAlta.mockReset().mockResolvedValue(OPCIONES);
  api.buscarJinetes.mockReset().mockResolvedValue([
    { id: 7, nombre: 'Ana', apellido: 'Gómez', documento: '1', tiene_deuda: false },
  ]);
  api.buscarDomadores.mockReset().mockResolvedValue([]);
  api.buscarYuntaCandidatos.mockReset().mockResolvedValue([
    { id: 'pdre:9059012', nombre: 'EL COMPAÑERO', sba: '99', rp: '12', sexo: 1, permitido: true },
  ]);
  api.fetchEquipos.mockReset().mockResolvedValue([EQUIPO]);
  api.crearEquipo.mockReset().mockResolvedValue({
    equipo: {
      id: 9059041, nombre: 'LOS FRASQUEADOS', anio: 2026,
      animales: [
        EQUIPO.animales[0],
        { id: 'pdre:134355', nombre: 'EL CASTRADO', sba: '99', rp: '7', sexo: 0,
          jinete: { id: 8, nombre: 'Luis', apellido: 'Pérez' } },
        { id: 'extr:6703', nombre: 'EL EXTRANJERO', sba: '88', rp: '8', sexo: 1,
          jinete: { id: 9, nombre: 'Juan', apellido: 'Díaz' } },
      ],
      habilitado: true, jinetes_inhabilitados: [], bloqueado: false, bloqueado_por: null,
    },
  });
  // Sin alertas: el asistente saltea esa pantalla y arranca en el evento.
  api.fetchAlertasAlta.mockReset().mockResolvedValue({ terminos: null, alertas: [] });
  api.fetchCabanias.mockReset().mockResolvedValue(['LA ESTANCIA', 'LA SOÑADA']);
  api.fetchAnimalPedigree.mockReset().mockResolvedValue({
    animal: {
      nombre: 'LA ÑANDÚ',
      propietario: { numero: 221, nombre: 'LA ENTABLADA S.A.' },
      criador: { numero: 221, nombre: 'LA ENTABLADA S.A.' },
    },
  });
  api.crearInscripcion.mockReset().mockResolvedValue({
    inscripcion: { id: 185901, estado: 1, estado_nombre: 'Definitiva', precio: 2151, pruebas: [] },
  });
});

describe('AltaInscripcionScreen — paso a paso', () => {
  test('arranca listando los eventos con inscripción abierta', async () => {
    const { findByText, getByText } = renderAlta();
    expect(await findByText('Expo Palermo 2026')).toBeTruthy();
    expect(getByText('Cierra el 01/07/2026')).toBeTruthy();
  });

  test('sin eventos abiertos lo dice en vez de mostrar una lista vacía', async () => {
    api.fetchEventosAlta.mockResolvedValue([]);
    const { findByText } = renderAlta();
    expect(await findByText(/No hay eventos con la inscripción abierta/)).toBeTruthy();
  });

  test('después de elegir el evento muestra sus condiciones', async () => {
    // Es expositores_alerta2.php: tarifas, cierre, reglas del evento.
    api.fetchEventosAlta.mockResolvedValue([{
      ...EVENTO,
      alerta2: '<p>TARIFAS: las inscripciones se abonan en el evento</p>',
      alerta3: null,
    }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    expect(await utils.findByText('Condiciones del evento')).toBeTruthy();
    // Todavía no se busca animal.
    expect(utils.queryByLabelText('S.B.A.')).toBeNull();
    fireEvent.press(utils.getByLabelText('Aceptar condiciones'));
    expect(await utils.findByLabelText('S.B.A.')).toBeTruthy();
  });

  test('el aviso del evento avanza con un solo Aceptar', async () => {
    // Antes el aviso iba como popup encima de la página y hacían falta dos
    // clicks: uno para cerrarlo y otro para avanzar.
    api.fetchEventosAlta.mockResolvedValue([{
      ...EVENTO, alerta2: null, alerta3: null,
      alertas: [{ titulo: 'Condiciones 2026', texto: '<p>Tarifas y cierre</p>' }],
    }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    expect(await utils.findByText('Condiciones 2026')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Aceptar condiciones'));
    expect(await utils.findByLabelText('S.B.A.')).toBeTruthy();
  });

  test('una condición con HTML vacío no gasta una pantalla', async () => {
    api.fetchEventosAlta.mockResolvedValue([{
      ...EVENTO, alerta2: '<p>Tarifas</p>', alerta3: '<p>&nbsp;</p>',
    }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.press(await utils.findByLabelText('Aceptar condiciones'));
    // alerta3 no existe a efectos prácticos: pasa derecho al animal.
    expect(await utils.findByLabelText('S.B.A.')).toBeTruthy();
  });

  test('el aviso repetido en alerta2 no se muestra dos veces', async () => {
    // El evento suele traer el mismo texto en su aviso y en alerta2. Dos
    // páginas idénticas parecen un botón que no responde.
    api.fetchEventosAlta.mockResolvedValue([{
      ...EVENTO,
      alertas: [{ titulo: 'Condiciones', texto: '<p>ART. 42 - TODOS LOS REPRODUCTORES</p>' }],
      alerta2: '<p>ART. 42 - TODOS LOS  REPRODUCTORES</p>',
      alerta3: null,
    }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    await utils.findByText('Condiciones');
    // Una sola página: no hay contador y un Aceptar pasa al animal.
    expect(utils.queryByText('1 de 2')).toBeNull();
    fireEvent.press(utils.getByLabelText('Aceptar condiciones'));
    expect(await utils.findByLabelText('S.B.A.')).toBeTruthy();
  });

  test('alerta3 no sale con las condiciones del evento', async () => {
    // En la web, alerta3 es la pantalla previa a paso7 (la que confirma), no un
    // aviso del evento: va en el paso de confirmar.
    api.fetchEventosAlta.mockResolvedValue([{
      ...EVENTO, alerta2: '<p>Condiciones</p>', alerta3: '<p>Declaración final</p>',
    }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    await utils.findByText('Condiciones del evento');
    // Una sola página de condiciones: alerta3 no está acá.
    expect(utils.queryByText('1 de 2')).toBeNull();
    fireEvent.press(utils.getByLabelText('Aceptar condiciones'));
    expect(await utils.findByLabelText('S.B.A.')).toBeTruthy();
  });

  test('dos avisos distintos del evento sí son dos páginas', async () => {
    api.fetchEventosAlta.mockResolvedValue([{
      ...EVENTO, alerta2: '<p>Condiciones</p>', alerta3: null,
      alertas: [{ titulo: 'Aviso', texto: '<p>Otra cosa</p>' }],
    }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    expect(await utils.findByText('1 de 2')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Aceptar condiciones'));
    expect(await utils.findByText('2 de 2')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Aceptar condiciones'));
    expect(await utils.findByLabelText('S.B.A.')).toBeTruthy();
  });

  test('un evento sin condiciones saltea ese paso', async () => {
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    expect(await utils.findByLabelText('S.B.A.')).toBeTruthy();
  });

  test('si la lista de eventos falla, se puede reintentar sin salir del alta', async () => {
    // Probado cortándole la API a la app: sin reintento, un hipo de red dejaba
    // la pantalla muerta y la única salida era abandonar el alta. Lo mismo vale
    // para las opciones de participación y la lista de equipos, que también se
    // quedan en blanco cuando la lectura falla.
    api.fetchEventosAlta.mockRejectedValueOnce(new Error('Sin conexión. Revisá tu internet e intentá de nuevo.'));
    const utils = renderAlta();

    expect(await utils.findByText('Sin conexión. Revisá tu internet e intentá de nuevo.')).toBeTruthy();
    expect(utils.queryByText('Expo Palermo 2026')).toBeNull();

    fireEvent.press(utils.getByText('Reintentar'));
    expect(await utils.findByText('Expo Palermo 2026')).toBeTruthy();
    expect(utils.queryByText('Reintentar')).toBeNull();
    expect(api.fetchEventosAlta).toHaveBeenCalledTimes(2);
  });

  test('si las opciones de participación fallan, se puede reintentar', async () => {
    api.fetchOpcionesAlta.mockRejectedValueOnce(new Error('Sin conexión. Revisá tu internet e intentá de nuevo.'));
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));
    fireEvent.press(await utils.findByLabelText('Cabaña'));
    fireEvent.press(await utils.findByText('LA ESTANCIA'));
    fireEvent.changeText(utils.getByLabelText('Provincia'), 'Córdoba');
    fireEvent.changeText(utils.getByLabelText('Localidad'), 'Jesús María');
    fireEvent.press(utils.getByText('Continuar'));

    expect(await utils.findByText('Sin conexión. Revisá tu internet e intentá de nuevo.')).toBeTruthy();
    fireEvent.press(utils.getByText('Reintentar'));
    expect(await utils.findByText('Pruebas')).toBeTruthy();
  });

  test('no busca animales sin S.B.A./R.P. y sexo', async () => {
    const { findByText, getByText } = renderAlta();
    fireEvent.press(await findByText('Expo Palermo 2026'));
    fireEvent.press(await findByText('Buscar'));
    expect(api.buscarAnimalesAlta).not.toHaveBeenCalled();
    expect(getByText('Buscar')).toBeTruthy();
  });

  test('un S.B.A. con letras no se busca, y buscar sólo por R.P. sigue andando', async () => {
    // La API castea a 0 lo que no es número: con un S.B.A. así busca por 0 y
    // contesta animales que no tienen nada que ver, sin ningún aviso. El R.P. no
    // se valida, que es alfanumérico.
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    await utils.findByLabelText('S.B.A.');
    fireEvent.press(utils.getByText('Hembra'));

    for (const malo of ['abc', '0', '12 34', '-1', '0123']) {
      fireEvent.changeText(utils.getByLabelText('S.B.A.'), malo);
      fireEvent.press(utils.getByText('Buscar'));
      expect(utils.getByText('El S.B.A. es un número: sin letras, sin espacios y sin ceros adelante.')).toBeTruthy();
    }
    // Tampoco con el R.P. puesto: los dos campos van en la misma consulta.
    fireEvent.changeText(utils.getByLabelText('R.P.'), 'QA1');
    fireEvent.press(utils.getByText('Buscar'));
    expect(api.buscarAnimalesAlta).not.toHaveBeenCalled();

    // Vacío sí vale: el S.B.A. es opcional acá.
    fireEvent.changeText(utils.getByLabelText('S.B.A.'), '');
    expect(utils.queryByText('El S.B.A. es un número: sin letras, sin espacios y sin ceros adelante.')).toBeNull();
    fireEvent.press(utils.getByText('Buscar'));
    expect(await utils.findByText('LA ÑANDÚ')).toBeTruthy();
    expect(api.buscarAnimalesAlta).toHaveBeenCalledWith(expect.objectContaining({ sba: '', rp: 'QA1' }));
  });

  test('un 400 del borde de la API no le muestra la jerga al socio', async () => {
    // El contrato puede rechazar algo que la app dejó pasar (pasó con el #240 y
    // los ceros a la izquierda). Cuando pasa, el socio ve qué revisar, no
    // «sba: se esperaba un entero positivo».
    api.buscarAnimalesAlta.mockRejectedValueOnce({
      status: 400, code: 'entrada_invalida', campo: 'rp',
      detail: "rp: rp en blanco o '0'",
      message: "/inscripciones/animales → HTTP 400: rp: rp en blanco o '0'",
    });
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('R.P.'), '0');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));

    expect(await utils.findByText('Revisá el R.P. que escribiste.')).toBeTruthy();
    expect(utils.queryByText(/en blanco o/)).toBeNull();
    expect(utils.queryByText(/HTTP 400/)).toBeNull();
  });

  test('un error que no es del borde se sigue mostrando tal cual', async () => {
    // Los 422 y los de /auth están redactados para el socio: ésos no se tocan.
    api.buscarAnimalesAlta.mockRejectedValueOnce({
      status: 503, detail: 'El sistema está en mantenimiento.', message: 'x',
    });
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    expect(await utils.findByText('El sistema está en mantenimiento.')).toBeTruthy();
  });

  test('el 403 de la cuenta operativa se traduce, en cualquier paso del alta', async () => {
    // `mensaje()` es el único punto por el que pasan los cinco pasos, así que
    // con cubrir uno queda cubierto el flujo entero.
    api.buscarAnimalesAlta.mockRejectedValueOnce({
      status: 403, code: 'usuario_solo_web', detail: 'Este usuario inscribe sólo por el sitio web',
    });
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));

    expect(await utils.findByText(/caballoscriollos\.com/)).toBeTruthy();
    expect(utils.queryByText(/Este usuario/)).toBeNull();
  });

  test('al buscar se cierra el teclado, que si no tapa los resultados', async () => {
    const cerrar = jest.spyOn(Keyboard, 'dismiss');
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123783');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    expect(cerrar).toHaveBeenCalled();
    cerrar.mockRestore();
  });

  test('un animal ya inscripto en el evento no se puede elegir', async () => {
    api.buscarAnimalesAlta.mockResolvedValue([{ ...ANIMAL, ya_inscripto: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    expect(await utils.findByText('Ya está inscripto en este evento')).toBeTruthy();
    fireEvent.press(utils.getByText('LA ÑANDÚ'));
    // No avanza: la presentación no aparece.
    expect(utils.queryByText('Cabestro')).toBeNull();
  });

  test('un animal que no figura a tu nombre no se puede elegir', async () => {
    // A2 lista los candidatos de cualquier dueño, como el paso 3 de la web, y
    // los marca con `propio` (#248). El alta valida la pertenencia con la misma
    // función (`PreparacionAlta::EsPropietario`), así que elegir uno ajeno sólo
    // podía terminar en el 422 `Pertenencia` — cinco pasos más adelante.
    api.buscarAnimalesAlta.mockResolvedValue([{ ...ANIMAL, propio: false }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));

    // Se muestra, y no se esconde: el socio buscó por S.B.A. y «No encontramos
    // animales con esos datos» sería falso.
    expect(await utils.findByText('No figura a tu nombre')).toBeTruthy();
    fireEvent.press(utils.getByText('LA ÑANDÚ'));
    expect(utils.queryByText('Cabestro')).toBeNull();
  });

  test('un animal ajeno y ya inscripto dice sólo que no es tuyo', async () => {
    // La inscripción que ya existe es de otro: «ya está inscripto» le haría
    // creer al socio que la anotó él.
    api.buscarAnimalesAlta.mockResolvedValue([{ ...ANIMAL, propio: false, ya_inscripto: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));

    expect(await utils.findByText('No figura a tu nombre')).toBeTruthy();
    expect(utils.queryByText('Ya está inscripto en este evento')).toBeNull();
  });

  test('un castrado buscado como macho no se puede elegir', async () => {
    // Es el 422 `SexoCastrado` adelantado al paso del animal (#2). La regla es
    // la del POST, no la de la web: la web, buscando sólo por S.B.A., lo deja
    // pasar (B22), así que acá se avisa también en ese camino.
    api.buscarAnimalesAlta.mockResolvedValue([{ ...ANIMAL, sexo: 1, castrado: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Macho'));
    fireEvent.press(utils.getByText('Buscar'));

    expect(await utils.findByText('Está registrado como castrado: no puede participar como macho')).toBeTruthy();
    fireEvent.press(utils.getByText('LA ÑANDÚ'));
    expect(utils.queryByText('Cabestro')).toBeNull();
  });

  test('el mismo castrado, buscado como castrado, se elige sin aviso', async () => {
    // El castrado no es un impedimento en sí: lo es sólo contra el macho. Si
    // la pantalla mirara `castrado` a secas, no se podría inscribir a ningún
    // castrado en su propia categoría.
    api.buscarAnimalesAlta.mockResolvedValue([{ ...ANIMAL, sexo: 0, castrado: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Castrado'));
    fireEvent.press(utils.getByText('Buscar'));

    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    expect(await utils.findByText('Cabestro')).toBeTruthy();
    expect(utils.queryByText(/registrado como castrado/)).toBeNull();
  });

  test('sin el campo castrado el macho se sigue pudiendo elegir', async () => {
    // Mismo fail-open que `propio`: si un deploy dejara de mandar el campo, el
    // alta vuelve al 422 al confirmar en vez de bloquear a todos los machos.
    api.buscarAnimalesAlta.mockResolvedValue([{ ...ANIMAL, sexo: 1 }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Macho'));
    fireEvent.press(utils.getByText('Buscar'));

    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    expect(await utils.findByText('Cabestro')).toBeTruthy();
    expect(utils.queryByText(/registrado como castrado/)).toBeNull();
  });

  test('un castrado ajeno dice sólo que no es tuyo', async () => {
    // Una sola leyenda por animal: cambiar el sexo de la búsqueda no lo haría
    // suyo, así que lo que corresponde decir es lo otro.
    api.buscarAnimalesAlta.mockResolvedValue([{ ...ANIMAL, sexo: 1, castrado: true, propio: false }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Macho'));
    fireEvent.press(utils.getByText('Buscar'));

    expect(await utils.findByText('No figura a tu nombre')).toBeTruthy();
    expect(utils.queryByText(/registrado como castrado/)).toBeNull();
  });

  test('sin el campo propio el animal se sigue pudiendo elegir', async () => {
    // Fail-open a propósito: si un deploy dejara de mandar `propio`, el alta
    // vuelve a lo de antes (el 422 al confirmar) en vez de quedarse sin ningún
    // animal elegible. ANIMAL no trae el campo.
    api.buscarAnimalesAlta.mockResolvedValue([ANIMAL]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));

    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    expect(await utils.findByText('Cabestro')).toBeTruthy();
    expect(utils.queryByText('No figura a tu nombre')).toBeNull();
  });

  test('primero los popups, después los términos y recién el evento', async () => {
    api.fetchAlertasAlta.mockResolvedValue({
      terminos: '<p>Términos generales</p>',
      alertas: [
        { titulo: 'Asociar Propietarios SRA', texto: '<p>Sólo los propietarios…</p>' },
        { titulo: 'Segundo aviso', texto: '<p>Otra cosa</p>' },
      ],
    });
    const utils = renderAlta();

    // 1) El primer popup, por encima de la página de términos.
    expect(await utils.findByText('Asociar Propietarios SRA')).toBeTruthy();
    expect(utils.queryByText('Expo Palermo 2026')).toBeNull();

    // 2) Un popup por alerta, en orden.
    fireEvent.press(utils.getByLabelText('Aceptar aviso'));
    expect(await utils.findByText('Segundo aviso')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Aceptar aviso'));

    // 3) Cerrados los popups queda la página de términos, y recién de ahí
    //    se pasa a elegir el evento.
    expect(utils.queryByText('Segundo aviso')).toBeNull();
    expect(utils.getByText('Términos y condiciones generales')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Aceptar términos'));
    expect(await utils.findByText('Expo Palermo 2026')).toBeTruthy();
  });

  test('la alerta que ya va en los términos no se repite como popup', async () => {
    // El caso real: `terminos` ES el cuerpo de la última alerta, porque la web
    // lo imprime así por un defecto de su bucle y el contrato lo replica. Con
    // una sola alerta eso dejaba al socio leyendo el mismo párrafo dos veces,
    // una con título y otra sin él. Medido en A1: la web lo muestra una vez y
    // nunca muestra el título.
    const texto = '<p>Sólo los propietarios…</p>';
    api.fetchAlertasAlta.mockResolvedValue({
      terminos: texto,
      alertas: [{ titulo: 'Asociar Propietarios SRA', texto }],
    });
    const utils = renderAlta();

    expect(await utils.findByText('Términos y condiciones generales')).toBeTruthy();
    expect(utils.queryByText('Asociar Propietarios SRA')).toBeNull();
    expect(utils.queryByLabelText('Aceptar aviso')).toBeNull();

    fireEvent.press(utils.getByLabelText('Aceptar términos'));
    expect(await utils.findByText('Expo Palermo 2026')).toBeTruthy();
  });

  test('con varias alertas sólo se saltea la que repite los términos', async () => {
    // Las otras siguen siendo avisos que el socio no vio en ninguna parte.
    const ultima = '<p>Otra cosa</p>';
    api.fetchAlertasAlta.mockResolvedValue({
      terminos: ultima,
      alertas: [
        { titulo: 'Asociar Propietarios SRA', texto: '<p>Sólo los propietarios…</p>' },
        { titulo: 'Segundo aviso', texto: ultima },
      ],
    });
    const utils = renderAlta();

    expect(await utils.findByText('Asociar Propietarios SRA')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Aceptar aviso'));

    expect(utils.queryByText('Segundo aviso')).toBeNull();
    expect(utils.getByText('Términos y condiciones generales')).toBeTruthy();
  });

  test('sin alertas pero con términos, muestra la página sin popups', async () => {
    api.fetchAlertasAlta.mockResolvedValue({ terminos: '<p>Términos generales</p>', alertas: [] });
    const utils = renderAlta();
    expect(await utils.findByText('Términos y condiciones generales')).toBeTruthy();
    expect(utils.queryByLabelText('Aceptar aviso')).toBeNull();
    fireEvent.press(utils.getByLabelText('Aceptar términos'));
    expect(await utils.findByText('Expo Palermo 2026')).toBeTruthy();
  });

  test('sin alertas ni términos saltea esa pantalla, como la web', async () => {
    const { findByText } = renderAlta();
    expect(await findByText('Expo Palermo 2026')).toBeTruthy();
  });

  test('si la lectura de alertas falla, el alta sigue igual', async () => {
    // Son informativas: no vale la pena trabar la inscripción por ellas.
    api.fetchAlertasAlta.mockRejectedValueOnce(new Error('x'));
    const { findByText } = renderAlta();
    expect(await findByText('Expo Palermo 2026')).toBeTruthy();
  });

  test('muestra criador, propietario y expositor del animal', async () => {
    // El expositor no se elige: el servidor lo deriva del dueño, así que es el
    // propietario. La web muestra los tres igual.
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));

    expect(await utils.findByText('Criador')).toBeTruthy();
    expect(utils.getByText('Propietario')).toBeTruthy();
    expect(utils.getByText('Expositor')).toBeTruthy();
    // Los rótulos salen en el primer render; los VALORES los trae otro fetch
    // (la ficha del animal) y hasta que llega se muestra «…». Leerlos con un
    // `getAllByText` sincrónico pasaba sólo si ese fetch ganaba la carrera.
    expect(await utils.findAllByText('LA ENTABLADA S.A.')).toHaveLength(3);
  });

  test('el Renspa sólo se pide si el evento lo pide', async () => {
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByLabelText('Cabaña');
    expect(utils.queryByLabelText('Renspa')).toBeNull();
  });

  test('con un evento que lo pide, el Renspa aparece', async () => {
    api.fetchEventosAlta.mockResolvedValue([{ ...EVENTO, pide_renspa: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));
    expect(await utils.findByLabelText('Renspa')).toBeTruthy();
  });

  test('el paso de datos le hace lugar al teclado', async () => {
    // Con el Renspa, los campos llegan justo al borde de la pantalla: el
    // teclado tapa el último y, como no sobra contenido abajo, el scroll no
    // tiene para dónde subirlo. El `FormScroll` le suma al final el alto del
    // teclado, que es lo que le da el lugar para correrse.
    api.fetchEventosAlta.mockResolvedValue([{ ...EVENTO, pide_renspa: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByLabelText('Renspa');
    const scrolls = utils.UNSAFE_getAllByType(ScrollView);
    expect(scrolls.some((s) => s.props.automaticallyAdjustKeyboardInsets)).toBe(true);
  });

  test('un Renspa incompleto no deja seguir, y dice qué formato va', async () => {
    // El backend exige el formato exacto (`PreparacionAlta::RenspaFormato`,
    // #242) y lo rechaza con un 422 RenspaInvalido al confirmar, dos pantallas
    // después del campo. Antes de #242 sólo miraba el largo: 17 caracteres
    // cualesquiera entraban (probado contra el ambiente).
    api.fetchEventosAlta.mockResolvedValue([{ ...EVENTO, pide_renspa: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));

    const renspa = await utils.findByLabelText('Renspa');
    fireEvent.changeText(utils.getByLabelText('Provincia'), 'Buenos Aires');
    fireEvent.changeText(utils.getByLabelText('Localidad'), 'Bragado');
    fireEvent.press(utils.getByLabelText('Cabaña'));
    fireEvent.changeText(await utils.findByLabelText('Buscar o escribir una nueva'), 'LA QA');
    fireEvent.press(await utils.findByText('Usar «LA QA»'));

    const aviso = 'El Renspa tiene 13 números — los puntos y la barra los pone la app: 00.000.0.00000/00.';
    fireEvent.changeText(renspa, '123');
    expect(utils.getByText(aviso)).toBeTruthy();
    fireEvent.press(utils.getByText('Continuar'));
    expect(utils.queryByText('Pruebas')).toBeNull();

    fireEvent.changeText(renspa, '21.123.4.56789/01');
    expect(utils.queryByText(aviso)).toBeNull();
    fireEvent.press(utils.getByText('Continuar'));
    expect(await utils.findByText('Pruebas')).toBeTruthy();
  });

  test('el Renspa se enmascara como en la web', async () => {
    // La web descarta todo lo que no sea número y arma el formato sola
    // (expositores_inscripcion_paso4.php:1007). La app hace lo mismo, así que
    // pegar texto o tipear letras no deja pasar nada raro, y los puntos y la
    // barra no se escriben a mano.
    api.fetchEventosAlta.mockResolvedValue([{ ...EVENTO, pide_renspa: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));
    const renspa = await utils.findByLabelText('Renspa');

    const casos = [
      ['2', '2'],
      ['21', '21'],
      ['211', '21.1'],
      ['2112345', '21.123.4.5'],
      ['2112345678901', '21.123.4.56789/01'],
      // Los números de más se cortan, como el substring de la web.
      ['21123456789012345', '21.123.4.56789/01'],
      // Letras y símbolos se descartan; los separadores los pone la máscara.
      ['21.123.4.56789/01', '21.123.4.56789/01'],
      ['ab21cd123', '21.123'],
      ['XXXXXXXXXXXXXXXXX', ''],
    ];
    for (const [tecleado, esperado] of casos) {
      fireEvent.changeText(renspa, tecleado);
      expect(renspa.props.value).toBe(esperado);
    }
  });

  // Deja el asistente en el paso de datos, con el selector de cabaña a mano.
  async function hastaDatos(utils) {
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));
    return utils.findByLabelText('Cabaña');
  }

  test('la cabaña se busca en vez de listarse entera', async () => {
    // El socio puede tener decenas: la lista desplegada no sirve.
    api.fetchCabanias.mockResolvedValue(['ARROYO DE LOS HUESOS', 'DEL JUNCAL', 'EL ESPINILLO']);
    const utils = renderAlta();
    await hastaDatos(utils);

    // Cerrado, no muestra ninguna.
    expect(utils.queryByText('DEL JUNCAL')).toBeNull();

    fireEvent.press(utils.getByLabelText('Cabaña'));
    fireEvent.changeText(await utils.findByLabelText('Buscar o escribir una nueva'), 'junc');
    expect(await utils.findByText('DEL JUNCAL')).toBeTruthy();
    expect(utils.queryByText('EL ESPINILLO')).toBeNull(); // filtrada

    fireEvent.press(utils.getByText('DEL JUNCAL'));
    expect(await utils.findByText('DEL JUNCAL')).toBeTruthy(); // ya en el campo
  });

  test('lo que se escribe sirve como cabaña nueva', async () => {
    // El POST acepta texto libre: el mismo buscador hace de campo.
    api.fetchCabanias.mockResolvedValue(['DEL JUNCAL']);
    const utils = renderAlta();
    await hastaDatos(utils);
    fireEvent.press(utils.getByLabelText('Cabaña'));
    fireEvent.changeText(await utils.findByLabelText('Buscar o escribir una nueva'), 'LA NUEVA');
    fireEvent.press(await utils.findByText('Usar «LA NUEVA»'));
    expect(await utils.findByText('LA NUEVA')).toBeTruthy();
  });

  test('una cabaña que ya está en la lista no se ofrece como nueva', async () => {
    api.fetchCabanias.mockResolvedValue(['DEL JUNCAL']);
    const utils = renderAlta();
    await hastaDatos(utils);
    fireEvent.press(utils.getByLabelText('Cabaña'));
    fireEvent.changeText(await utils.findByLabelText('Buscar o escribir una nueva'), 'del juncal');
    expect(utils.queryByText('Usar «del juncal»')).toBeNull();
  });

  test('sin cabañas previas invita a escribir la suya', async () => {
    api.fetchCabanias.mockResolvedValue([]);
    const utils = renderAlta();
    await hastaDatos(utils);
    fireEvent.press(utils.getByLabelText('Cabaña'));
    expect(await utils.findByText('Escribí el nombre de tu cabaña.')).toBeTruthy();
  });

  test('una prueba de yunta pide el compañero además del jinete', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));
    expect(await utils.findByText('Elegir compañero de yunta')).toBeTruthy();
    expect(utils.getByText('Falta el compañero de Paleteada.')).toBeTruthy();
  });

  test('J-1: un compañero ya tomado en esa categoría no se puede elegir', async () => {
    // El POST no lo frena salvo de rebote: si la app lo deja pasar queda una
    // yunta cruzada.
    api.buscarYuntaCandidatos.mockResolvedValue([
      { id: 'pdre:9059012', nombre: 'EL TOMADO', sba: '99', sexo: 1, permitido: false },
    ]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));
    fireEvent.press(await utils.findByText('Elegir compañero de yunta'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A. del compañero'), '99');
    fireEvent.press(utils.getByText('Macho'));
    fireEvent.press(utils.getByText('Buscar'));

    expect(await utils.findByText('Ya está inscripto en esta categoría con otra yunta')).toBeTruthy();
    fireEvent.press(utils.getByText('EL TOMADO'));
    // No lo eligió: sigue en el buscador.
    expect(utils.getByLabelText('S.B.A. del compañero')).toBeTruthy();
  });

  test('un S.B.A. que no es un número no se busca', async () => {
    // La API castea a 0 lo que no es número, y con sba=0 devolvía un fatal de
    // PHP: status 200 con HTML, que la pantalla mostraba como «JSON Parse
    // error». No tiene sentido mandarlo.
    //
    // Desde el #240 la API lo rechaza con 400 `entrada_invalida` y la regla es
    // `/^[1-9]\d*/`: ésta es la misma, ceros a la izquierda incluidos («0123»
    // parece un número pero la API no lo toma).
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));
    fireEvent.press(await utils.findByText('Elegir compañero de yunta'));
    fireEvent.press(utils.getByText('Macho'));

    for (const malo of ['abc', '0', '12 34', '-1', '0123']) {
      fireEvent.changeText(utils.getByLabelText('S.B.A. del compañero'), malo);
      fireEvent.press(utils.getByText('Buscar'));
      expect(utils.getByText('El S.B.A. es un número: sin letras, sin espacios y sin ceros adelante.')).toBeTruthy();
    }
    expect(api.buscarYuntaCandidatos).not.toHaveBeenCalled();

    fireEvent.changeText(utils.getByLabelText('S.B.A. del compañero'), '99');
    expect(utils.queryByText('El S.B.A. es un número: sin letras, sin espacios y sin ceros adelante.')).toBeNull();
    fireEvent.press(utils.getByText('Buscar'));
    expect(await utils.findByText('EL COMPAÑERO')).toBeTruthy();
  });

  test('el compañero elegido viaja con su tabla y su sexo', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));
    fireEvent.press(await utils.findByText('Elegir compañero de yunta'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A. del compañero'), '99');
    fireEvent.press(utils.getByText('Macho'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('EL COMPAÑERO'));

    expect(await utils.findByText('EL COMPAÑERO')).toBeTruthy(); // ya en el selector
    expect(api.buscarYuntaCandidatos).toHaveBeenCalledWith(
      expect.objectContaining({ sba: '99', sexo: 1, prueba: 2, categoria: 7, animal: 'exis:9059010' }),
    );
  });

  test('una prueba con una sola categoría va en una línea, con su nombre', async () => {
    // La categoría venía sin nombre y la fila quedaba con un checkbox suelto.
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [{ prueba: { id: 3, nombre: 'Marchita' }, modalidad: 'individual',
        categorias: [{ id: 30, nombre: '', habilitada: true, cupo: 50, ocupacion: 0, lista_espera: false }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    // El checkbox se etiqueta con el nombre de la prueba.
    expect(utils.getByLabelText('Marchita')).toBeTruthy();
    expect(utils.getByText('Cupo 0/50')).toBeTruthy();
  });

  test('con varias categorías cada una es una fila propia', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [{ prueba: { id: 1, nombre: 'Rienda' }, modalidad: 'individual', categorias: [
        { id: 12, nombre: 'Mayor', habilitada: true, cupo: 30, ocupacion: 12, lista_espera: false },
        { id: 13, nombre: 'Menor', habilitada: true, cupo: 30, ocupacion: 3, lista_espera: false },
      ] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.getByText('Rienda')).toBeTruthy(); // el encabezado
    expect(utils.getByLabelText('Mayor')).toBeTruthy();
    expect(utils.getByLabelText('Menor')).toBeTruthy();
  });

  // ── Varias categorías de la misma prueba ──────────────────────────
  //
  // Una sola común más cualquier cantidad de propias, según el `propia` que
  // trae cada categoría.
  const DOS_COMUNES = {
    ...OPCIONES,
    pruebas: [{ prueba: { id: 3, nombre: 'Rienda' }, modalidad: 'individual', categorias: [
      { id: 12, nombre: 'Mayor', propia: false, habilitada: true, cupo: 30, ocupacion: 0, lista_espera: false },
      { id: 13, nombre: 'Menor', propia: false, habilitada: true, cupo: 30, ocupacion: 0, lista_espera: false },
    ] }],
  };
  const DOS_PROPIAS = {
    ...OPCIONES,
    pruebas: [{ prueba: { id: 1, nombre: 'F.Z.B.' }, modalidad: 'individual', categorias: [
      { id: 101, nombre: 'Mayor', propia: true, habilitada: true, cupo: 30, ocupacion: 0, lista_espera: false },
      { id: 102, nombre: 'Menor', propia: true, habilitada: true, cupo: 30, ocupacion: 0, lista_espera: false },
    ] }],
  };

  // Elige un jinete desde el selector que indica el rótulo accesible. Con dos
  // categorías de la misma prueba hay dos «Elegir jinete», y cada uno se
  // distingue por la categoría.
  async function jineteDe(utils, label, nombre = 'Gómez Ana') {
    fireEvent.press(await utils.findByLabelText(label));
    fireEvent.changeText(await utils.findByLabelText('Apellido'), 'x');
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText(nombre));
    return utils.findByText('Pruebas');
  }

  test('de dos categorías comunes queda elegida una sola', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(DOS_COMUNES);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Mayor'));
    fireEvent.press(utils.getByLabelText('Menor'));
    // Si las dos quedaran elegidas habría dos selectores de jinete.
    expect(utils.getAllByText('Elegir jinete')).toHaveLength(1);

    await ponerJinete(utils);
    fireEvent.press(await utils.findByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));
    expect(api.crearInscripcion.mock.calls[0][0].pruebas).toEqual([
      expect.objectContaining({ prueba: 3, categoria: 13 }),
    ]);
  });

  test('las categorías propias se acumulan, cada una con su jinete', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(DOS_PROPIAS);
    api.buscarJinetes.mockResolvedValue([
      { id: 7, nombre: 'Ana', apellido: 'Gómez', documento: '1', tiene_deuda: false },
      { id: 8, nombre: 'Luis', apellido: 'Pérez', documento: '2', tiene_deuda: false },
    ]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Mayor'));
    fireEvent.press(utils.getByLabelText('Menor'));
    expect(utils.getAllByText('Elegir jinete')).toHaveLength(2);

    await jineteDe(utils, 'Elegir jinete · Mayor', 'Gómez Ana');
    await jineteDe(utils, 'Elegir jinete · Menor', 'Pérez Luis');
    fireEvent.press(await utils.findByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));

    expect(api.crearInscripcion.mock.calls[0][0].pruebas).toEqual([
      expect.objectContaining({ prueba: 1, categoria: 101, jinete: 7 }),
      expect.objectContaining({ prueba: 1, categoria: 102, jinete: 8 }),
    ]);
  });

  test('con dos categorías de la misma prueba, el aviso dice cuál', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(DOS_PROPIAS);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Mayor'));
    fireEvent.press(utils.getByLabelText('Menor'));
    expect(await utils.findByText('Falta el jinete de F.Z.B. · Mayor, el jinete de F.Z.B. · Menor.')).toBeTruthy();
  });

  test('al destildar una categoría la otra conserva su jinete', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(DOS_PROPIAS);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Mayor'));
    fireEvent.press(utils.getByLabelText('Menor'));
    await jineteDe(utils, 'Elegir jinete · Mayor');
    fireEvent.press(utils.getByLabelText('Menor')); // se destilda

    expect(await utils.findByText('Gómez Ana')).toBeTruthy();
    expect(utils.queryByText('Elegir jinete')).toBeNull();
  });

  test('el cupo dice que es el cupo, y la categoría completa no se elige', async () => {
    // «10/10» solo no dice qué es, y una completa daría 422 CupoLleno.
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [{ prueba: { id: 3, nombre: 'Rienda' }, modalidad: 'individual', categorias: [
        { id: 12, nombre: 'Mayor', propia: false, habilitada: true, cupo: 10, ocupacion: 7, lista_espera: false },
        { id: 13, nombre: 'Menor', propia: false, habilitada: true, cupo: 10, ocupacion: 10, lista_espera: false },
      ] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.getByText('Cupo 7/10')).toBeTruthy();
    expect(utils.getByText('Cupo completo')).toBeTruthy();

    fireEvent.press(utils.getByLabelText('Menor'));
    expect(utils.queryByText('Elegir jinete')).toBeNull();
    // La que tiene lugar sí.
    fireEvent.press(utils.getByLabelText('Mayor'));
    expect(await utils.findByText('Elegir jinete')).toBeTruthy();
  });

  test('lista de espera se elige aunque pase el cupo', async () => {
    // Freno de Oro admite más que el cupo: ahí el cupo no bloquea.
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [{ prueba: { id: 5, nombre: 'Freno de Oro' }, modalidad: 'individual',
        categorias: [{ id: 24, nombre: 'Machos', propia: false, habilitada: true, cupo: 15, ocupacion: 19, lista_espera: true }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.getByText('Lista de espera')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Freno de Oro · Machos'));
    expect(await utils.findByText('Elegir jinete')).toBeTruthy();
  });

  test('una categoría que se completa mientras se inscribe se puede desmarcar', async () => {
    // La carrera por el último cupo, probada contra el ambiente: se marca una
    // categoría en x-1/x, otro socio toma el lugar, y al confirmar vuelve el 422
    // CupoLleno. Al volver atrás las opciones se piden de nuevo y ya llegan
    // completas — y ahí la elección tiene que poder sacarse. Mientras estuvo
    // bloqueada no había salida: Confirmar fallaba siempre y el alta quedaba
    // trabada. La regla es sobre elegir, no sobre desmarcar.
    const conLugar = {
      ...OPCIONES,
      pruebas: [{ prueba: { id: 3, nombre: 'Rienda' }, modalidad: 'individual',
        categorias: [{ id: 12, nombre: 'Mayor', propia: false, habilitada: true, cupo: 3, ocupacion: 2, lista_espera: false }] }],
    };
    const completa = {
      ...conLugar,
      pruebas: [{ ...conLugar.pruebas[0],
        categorias: [{ ...conLugar.pruebas[0].categorias[0], ocupacion: 3 }] }],
    };
    api.fetchOpcionesAlta.mockReset().mockResolvedValueOnce(conLugar).mockResolvedValue(completa);

    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.getByText('Cupo 2/3')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    expect(await utils.findByText('Elegir jinete')).toBeTruthy();

    // Salir y volver vuelve a pedir las opciones: ahora está completa.
    fireEvent.press(utils.getByLabelText('Volver'));
    fireEvent.press(await utils.findByText('Continuar'));
    expect(await utils.findByText('Cupo completo')).toBeTruthy();
    // Sigue elegida, con su jinete pendiente.
    expect(utils.getByText('Elegir jinete')).toBeTruthy();

    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    expect(utils.queryByText('Elegir jinete')).toBeNull();
  });

  test('sin cupo configurado no se muestra ningún cupo', async () => {
    // `cupo` 0 o null es «sin límite» (CupoService:113), no «no quedan».
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [{ prueba: { id: 3, nombre: 'Rienda' }, modalidad: 'individual',
        categorias: [{ id: 12, nombre: 'Mayor', propia: false, habilitada: true, cupo: 0, ocupacion: 0, lista_espera: false }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.queryByText(/Cupo/)).toBeNull();
  });

  test('una prueba elegida ofrece jinete y domador', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    expect(await utils.findByText('Elegir jinete')).toBeTruthy();
    expect(utils.getByText('Elegir domador (opcional)')).toBeTruthy();
  });

  test('el buscador de domador habla de domadores, no de jinetes', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    fireEvent.press(await utils.findByText('Elegir domador (opcional)'));

    expect(await utils.findByPlaceholderText('Apellido del domador')).toBeTruthy();
    expect(utils.getByPlaceholderText('Nombre del domador')).toBeTruthy();
    expect(utils.queryByPlaceholderText('Apellido del jinete')).toBeNull();
  });

  test('morfología muestra la categoría calculada', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa'));
    expect(await utils.findByText('Participa — Potrancas')).toBeTruthy();
  });

  test('habilitada pero sin categoría no se puede elegir', async () => {
    // La categoría la calcula el servidor contra las del evento; sin una que
    // matchee al animal, el alta daría 422 CategoriaSinCalcular.
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      morfologia: { categoria: null, habilitada: true },
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.getByText('Este evento no tiene una categoría para este animal.')).toBeTruthy();
    expect(utils.queryByText(/categoría a calcular/)).toBeNull();
  });

  test('tipo y aptitud aparece igual que morfología', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      tipo_aptitud: { categoria: { id: 9, nombre: 'Machos T&A' }, habilitada: true },
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.getByText('Tipo y aptitud')).toBeTruthy();
    // Dos «No participa»: uno por participación.
    expect(utils.getAllByText('No participa')).toHaveLength(2);
  });

  test('tipo y aptitud elegida viaja en el payload', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      morfologia: { categoria: null, habilitada: false },
      tipo_aptitud: { categoria: { id: 9, nombre: 'Machos T&A' }, habilitada: true },
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa')); // el único: T&A
    await ponerJinete(utils);
    fireEvent.press(await utils.findByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));

    const payload = api.crearInscripcion.mock.calls[0][0];
    expect(payload.tipo_aptitud).toEqual({ jinete: 7 });
    expect(payload.morfologia).toBeNull();
  });

  test('no deja continuar sin el jinete, y dice cuál falta', async () => {
    // El servidor lo valida (JineteFaltante / JineteMorfologia): avisarlo acá
    // evita cargar todo para enterarse con un 422.
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    expect(await utils.findByText('Falta el jinete de Rienda.')).toBeTruthy();

    await ponerJinete(utils);
    expect(utils.queryByText('Falta el jinete de Rienda.')).toBeNull();
  });

  test('con morfología y una prueba, nombra los dos jinetes que faltan', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa'));
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    expect(await utils.findByText('Falta el jinete de morfología, el jinete de Rienda.')).toBeTruthy();
  });

  // Opciones con una prueba de equipo (Aparte Campero).
  const CON_EQUIPO = {
    ...OPCIONES,
    pruebas: [{ prueba: { id: 6, nombre: 'Aparte Campero' }, modalidad: 'equipo',
      categorias: [{ id: 9, nombre: 'Mayor', habilitada: true, cupo: 20, ocupacion: 2, lista_espera: false }] }],
  };

  test('J-2: los equipos salen de la lista del animal', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(CON_EQUIPO);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));

    expect(await utils.findByText('EL TRÍO')).toBeTruthy();
    expect(api.fetchEquipos).toHaveBeenCalledWith(
      expect.objectContaining({ animal: 'exis:9059010', evento: 9059001, prueba: 6, categoria: 9 }),
    );
  });

  test('sin equipos para el animal lo dice', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(CON_EQUIPO);
    api.fetchEquipos.mockResolvedValue([]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));
    expect(await utils.findByText(/no figura en ningún equipo/)).toBeTruthy();
  });

  test('J-3: el equipo completa los compañeros y el jinete del padrón', async () => {
    // El socio no los elige: salen del padrón, como en la web.
    api.fetchOpcionesAlta.mockResolvedValue(CON_EQUIPO);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));
    fireEvent.press(await utils.findByText('EL TRÍO'));

    // Los dos compañeros y el jinete propio, a la vista.
    expect(await utils.findByText(/EL PRIMERO · LA SEGUNDA — jinete Gómez Ana/)).toBeTruthy();
    // Y no pide jinete aparte: en Aparte Campero sale del equipo.
    expect(utils.queryByText('Elegir jinete')).toBeNull();
  });

  test('J-4: un equipo sin trío completo no deja continuar', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(CON_EQUIPO);
    api.fetchEquipos.mockResolvedValue([{
      ...EQUIPO,
      animales: [EQUIPO.animales[0], EQUIPO.animales[1]], // falta el segundo compañero
    }]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));
    fireEvent.press(await utils.findByText('EL TRÍO'));
    expect(await utils.findByText('Falta el trío completo de Aparte Campero.')).toBeTruthy();
  });

  test('un equipo con jinetes no vigentes o bloqueado no se puede elegir', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(CON_EQUIPO);
    api.fetchEquipos.mockResolvedValue([
      { ...EQUIPO, id: 1, nombre: 'IMPAGO', habilitado: false, jinetes_inhabilitados: ['Ana Gómez'] },
      { ...EQUIPO, id: 2, nombre: 'BLOQUEADO', bloqueado: true, bloqueado_por: 'EL PRIMERO' },
    ]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));

    expect(await utils.findByText('Jinetes no vigentes: Ana Gómez')).toBeTruthy();
    expect(utils.getByText('EL PRIMERO ya está inscripto en esta prueba con otro equipo')).toBeTruthy();
    fireEvent.press(utils.getByText('IMPAGO'));
    // No eligió ninguno: sigue en la lista.
    expect(utils.getByText('BLOQUEADO')).toBeTruthy();
  });

  test('regla 4.5: dos pruebas de yunta en la misma categoría no se permiten', async () => {
    // El compañero viaja en un campo por categoría sola: se pisarían.
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [
        { prueba: { id: 2, nombre: 'Rodeos' }, modalidad: 'yunta',
          categorias: [{ id: 7, nombre: 'Mayor', habilitada: true, cupo: 9, ocupacion: 1, lista_espera: false }] },
        { prueba: { id: 6, nombre: 'Aparte Campero' }, modalidad: 'equipo',
          categorias: [{ id: 7, nombre: 'Mayor', habilitada: true, cupo: 9, ocupacion: 1, lista_espera: false }] },
      ],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rodeos · Mayor'));
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    expect(await utils.findByText('No se pueden inscribir dos pruebas de yunta o equipo en la misma categoría.')).toBeTruthy();
  });

  test('sin participación elegida no deja continuar', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    expect(utils.getByText('Elegí al menos una participación.')).toBeTruthy();
  });
});

describe('AltaInscripcionScreen — jinete', () => {
  async function hastaJinete(utils) {
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa')); // activa morfología
    fireEvent.press(await utils.findByText('Elegir jinete'));
    return utils.findByLabelText('Apellido');
  }

  test('busca por nombre, apellido y documento', async () => {
    // La A4 acepta los tres y los combina con AND; faltaba el nombre.
    const utils = renderAlta();
    await hastaJinete(utils);
    fireEvent.changeText(utils.getByLabelText('Nombre'), 'Ana');
    fireEvent.changeText(utils.getByLabelText('Apellido'), 'Gómez');
    fireEvent.press(utils.getByText('Buscar'));

    expect(api.buscarJinetes).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Ana', apellido: 'Gómez', documento: '', evento: 9059001 }),
    );
  });

  test('con sólo el nombre ya se puede buscar', async () => {
    const utils = renderAlta();
    await hastaJinete(utils);
    fireEvent.changeText(utils.getByLabelText('Nombre'), 'Ana');
    fireEvent.press(utils.getByText('Buscar'));
    expect(api.buscarJinetes).toHaveBeenCalled();
  });

  test('sin ningún campo no busca', async () => {
    const utils = renderAlta();
    await hastaJinete(utils);
    fireEvent.press(utils.getByText('Buscar'));
    expect(api.buscarJinetes).not.toHaveBeenCalled();
  });

  test('un jinete con deuda no se puede elegir', async () => {
    // La deuda se evalúa a la fecha del evento, no a la de hoy.
    api.buscarJinetes.mockResolvedValue([
      { id: 7, nombre: 'Ana', apellido: 'Gómez', documento: '123', tiene_deuda: true },
    ]);
    const utils = renderAlta();
    await hastaJinete(utils);
    fireEvent.changeText(utils.getByLabelText('Apellido'), 'Gómez');
    fireEvent.press(utils.getByText('Buscar'));
    expect(await utils.findByText('Tiene la cuota impaga a la fecha del evento')).toBeTruthy();
    fireEvent.press(utils.getByText('Gómez Ana'));
    // No lo eligió: sigue en el buscador.
    expect(utils.getByLabelText('Apellido')).toBeTruthy();
  });

  test('pero se le puede pagar ahí mismo: «Realizar Pago», como en la web', async () => {
    // La fila está deshabilitada, así que este botón es el único toque que
    // acepta. El flujo del pago se prueba en PagoJineteScreen.test.js.
    api.buscarJinetes.mockResolvedValue([
      { id: 7, nombre: 'Ana', apellido: 'Gómez', documento: '123', tiene_deuda: true },
    ]);
    const utils = renderAlta();
    await hastaJinete(utils);
    fireEvent.changeText(utils.getByLabelText('Apellido'), 'Gómez');
    fireEvent.press(utils.getByText('Buscar'));
    expect(await utils.findByLabelText('Realizar Pago de Gómez Ana')).toBeTruthy();
  });

  test('si el jinete no existe, se lo puede dar de alta ahí mismo', async () => {
    // Que no aparezca es justo cuando el socio sabe que hay que crearlo; el
    // formulario está probado en AltaJineteScreen.test.js.
    api.buscarJinetes.mockResolvedValue([]);
    const utils = renderAlta();
    await hastaJinete(utils);
    fireEvent.changeText(utils.getByLabelText('Apellido'), 'Nadie');
    fireEvent.press(utils.getByText('Buscar'));
    await utils.findByText('No encontramos jinetes con esos datos.');
    fireEvent.press(utils.getByText('Dar de alta un jinete'));
    expect(await utils.findByText('Nuevo jinete')).toBeTruthy();
  });

  test('a los domadores no se les ofrece el alta: no está en el contrato', async () => {
    api.buscarDomadores.mockResolvedValue([]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    fireEvent.press(await utils.findByText('Elegir domador (opcional)'));
    fireEvent.changeText(await utils.findByLabelText('Apellido'), 'Nadie');
    fireEvent.press(utils.getByText('Buscar'));
    await utils.findByText('No encontramos domadores con esos datos.');
    expect(utils.queryByText('Dar de alta un jinete')).toBeNull();
  });

  test('un jinete sin deuda no ofrece pagar nada', async () => {
    api.buscarJinetes.mockResolvedValue([
      { id: 7, nombre: 'Ana', apellido: 'Gómez', documento: '123', tiene_deuda: false },
    ]);
    const utils = renderAlta();
    await hastaJinete(utils);
    fireEvent.changeText(utils.getByLabelText('Apellido'), 'Gómez');
    fireEvent.press(utils.getByText('Buscar'));
    await utils.findByText('Gómez Ana');
    expect(utils.queryByText('Realizar Pago')).toBeNull();
  });
});

describe('AltaInscripcionScreen — confirmación', () => {
  // Deja el asistente en la pantalla de confirmar, con morfología elegida.
  async function hastaConfirmar(utils) {
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa')); // activa morfología
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByText('Confirmar inscripción');
  }

  test('el resumen muestra el Renspa cuando el evento lo pide', async () => {
    // Es un dato que el socio tipeó dos pantallas antes y que el evento exige:
    // tiene que poder revisarlo antes de confirmar, como la cabaña.
    api.fetchEventosAlta.mockResolvedValue([{ ...EVENTO, pide_renspa: true }]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Cabestro'));
    fireEvent.press(utils.getByText('Continuar'));
    fireEvent.press(await utils.findByLabelText('Cabaña'));
    fireEvent.press(await utils.findByText('LA ESTANCIA'));
    fireEvent.changeText(utils.getByLabelText('Provincia'), 'Córdoba');
    fireEvent.changeText(utils.getByLabelText('Localidad'), 'Jesús María');
    fireEvent.changeText(utils.getByLabelText('Renspa'), '21.123.4.56789/01');
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByText('Pruebas');
    fireEvent.press(utils.getByText('No participa'));
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));

    expect(await utils.findByText('Confirmar inscripción')).toBeTruthy();
    expect(utils.getByText('Renspa')).toBeTruthy();
    expect(utils.getByText('21.123.4.56789/01')).toBeTruthy();
  });

  test('arma el payload con el evento de inscripciones y el animal como {tabla, id}', async () => {
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));

    expect(api.crearInscripcion).toHaveBeenCalledTimes(1);
    const payload = api.crearInscripcion.mock.calls[0][0];
    expect(payload).toMatchObject({
      evento: 9059001,
      animal: { tabla: 'IdExis', id: 9059010 },
      sexo: 2,
      presentacion: 'M',
      cabania: 'LA ESTANCIA',
      provincia: 'Córdoba',
      localidad: 'Jesús María',
      // Otoño es de los eventos 61/62, cerrados desde 2012.
      otonio: 0,
      ficcc: 0,
      tipo_aptitud: null,
    });
    expect(payload.morfologia).toEqual({ jinete: 7 });
  });

  test('alerta3 es una pantalla propia: se acepta y recién después se confirma', async () => {
    // Es expositores_alerta3.php, la página cuyo formulario postea a paso7.
    api.fetchEventosAlta.mockResolvedValue([{ ...EVENTO, alerta3: '<p>Declaración final</p>' }]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa'));
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));

    // Primero el aviso, sin el botón de confirmar a la vista.
    expect(await utils.findByText('Antes de confirmar')).toBeTruthy();
    expect(utils.queryByText('Confirmar inscripción')).toBeNull();

    fireEvent.press(utils.getByLabelText('Acepto'));
    expect(await utils.findByText('Confirmar inscripción')).toBeTruthy();
  });

  test('un evento sin alerta3 va directo a confirmar', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa'));
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));
    expect(await utils.findByText('Confirmar inscripción')).toBeTruthy();
  });

  test('el domador elegido viaja en el payload de su prueba', async () => {
    api.buscarDomadores.mockResolvedValue([{ id: 55, nombre: 'Luis', apellido: 'Pérez', documento: '9' }]);
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    fireEvent.press(await utils.findByText('Elegir domador (opcional)'));
    await utils.findByLabelText('Apellido'); // el paso ya montó
    fireEvent.changeText(utils.getByLabelText('Apellido'), 'Pérez');
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('Pérez Luis'));
    await ponerJinete(utils);

    fireEvent.press(await utils.findByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));

    const payload = api.crearInscripcion.mock.calls[0][0];
    expect(payload.pruebas[0]).toMatchObject({ prueba: 1, categoria: 12, domador: 55, jinete: 7 });
    expect(api.buscarDomadores).toHaveBeenCalled();
  });

  test('una prueba sin nombre de categoría dice que participa, no un guión', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [{ prueba: { id: 3, nombre: 'Marchita' }, modalidad: 'individual',
        categorias: [{ id: 30, nombre: '', habilitada: true, cupo: 50, ocupacion: 0, lista_espera: false }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Marchita'));
    await ponerJinete(utils);
    fireEvent.press(await utils.findByText('Continuar'));
    await utils.findByText('Confirmar inscripción');
    expect(utils.getByText('Participa')).toBeTruthy();
  });

  test('el equipo viaja con sus dos compañeros y el jinete del padrón', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      morfologia: { categoria: null, habilitada: false },
      tipo_aptitud: { categoria: null, habilitada: false },
      pruebas: [{ prueba: { id: 6, nombre: 'Aparte Campero' }, modalidad: 'equipo',
        categorias: [{ id: 9, nombre: 'Mayor', habilitada: true, cupo: 20, ocupacion: 2, lista_espera: false }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));
    fireEvent.press(await utils.findByText('EL TRÍO'));
    fireEvent.press(await utils.findByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));

    expect(api.crearInscripcion.mock.calls[0][0].pruebas[0]).toEqual({
      prueba: 6, categoria: 9,
      jinete: 31,                                  // del padrón, no elegido
      domador: null,
      yunta:  { tabla: 'IdPdre', id: 1, sexo: 1 }, // los dos compañeros,
      yunta2: { tabla: 'IdExis', id: 2, sexo: 2 }, // con su tabla y su sexo
      equipo: 9059040,
    });
  });

  test('un 201 sin `pago` muestra el número de inscripción y ningún importe', async () => {
    // El `precio` del 201 es el de la base y no se muestra nunca: lo que el
    // socio tiene que pagar es `pago`, y acá la API no lo mandó (sin costo, o
    // un backend viejo).
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    expect(await utils.findByText('Inscripción N° 185901')).toBeTruthy();
    expect(utils.getByText('Definitiva')).toBeTruthy();
    expect(utils.queryByText('$ 2151')).toBeNull();
    expect(utils.queryByText(/\$/)).toBeNull();
    // Con `precio` 2151 tampoco se afirma que no hay nada que abonar: no se
    // sabe, y decirlo sería mentir.
    expect(utils.queryByText(/No hay nada que abonar/)).toBeNull();
  });

  test('con costo, el comprobante dice cuánto es y cómo transferir', async () => {
    api.crearInscripcion.mockResolvedValue({
      inscripcion: {
        id: 185904, estado: 1, estado_nombre: 'Definitiva', precio: 125500.5, pruebas: [],
        pago: {
          importe: 125500.5, en_espera: 0, estado: 'pendiente', estado_nombre: 'Pendiente - vence el 13/12/2026',
          vence: '2026-12-13', pagado: null,
          textos: {
            origen: 'global', formato: 'html',
            mensaje: 'Transferí a la cuenta de la ACCC.', datos_bancarios: 'Banco Nación - CBU 2850100',
            mensaje_html: '<p>Transferí a la cuenta de la ACCC.</p>',
            datos_bancarios_html: '<p><strong>Banco Nación</strong></p><ul><li>CBU 2850100</li></ul>',
          },
        },
        a_abonar: { total: 125500.5, pagado: 0, saldo: 125500.5, en_espera: 0, pruebas_en_espera: 0, inscripciones: 1, mostrar: { saldo: true, textos: true, espera: false } },
      },
    });
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    expect(await utils.findByText('Inscripción N° 185904')).toBeTruthy();
    expect(utils.getByText('A ABONAR')).toBeTruthy();
    expect(utils.getByText('$ 125.500,50')).toBeTruthy();
    expect(utils.getByText('Pendiente - vence el 13/12/2026')).toBeTruthy();
    expect(utils.getByText('Transferí a la cuenta de la ACCC.')).toBeTruthy();
    expect(utils.getByText('DATOS PARA LA TRANSFERENCIA')).toBeTruthy();
    expect(utils.getByText('CBU 2850100')).toBeTruthy();
    // Con una sola inscripción, el total del evento repetiría el importe.
    expect(utils.queryByText(/pendientes en total/)).toBeNull();
  });

  test('con otra inscripción en el mismo evento, también el total pendiente', async () => {
    api.crearInscripcion.mockResolvedValue({
      inscripcion: {
        id: 185905, estado: 1, estado_nombre: 'Definitiva', precio: 1000, pruebas: [],
        pago: { importe: 1000, en_espera: 0, estado: 'pendiente', estado_nombre: 'Pendiente', vence: null, pagado: null, textos: null },
        a_abonar: { total: 2500, pagado: 0, saldo: 2500, en_espera: 0, pruebas_en_espera: 0, inscripciones: 2, mostrar: { saldo: true, textos: true, espera: false } },
      },
    });
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    await utils.findByText('Inscripción N° 185905');
    // El monto va en la misma línea, así que la frase entera lo lleva adentro.
    expect(utils.getByText(/Por este evento tenés \$ 2\.500,00 pendientes en total/)).toBeTruthy();
  });

  test('sin costo se dice con palabras, no con un cero', async () => {
    api.crearInscripcion.mockResolvedValue({
      inscripcion: { id: 185906, estado: 1, estado_nombre: 'Definitiva', precio: 0, pruebas: [], pago: null, a_abonar: null },
    });
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    await utils.findByText('Inscripción N° 185906');
    expect(utils.getByText('No hay nada que abonar a la ACCC por esta inscripción.')).toBeTruthy();
    expect(utils.queryByText(/\$/)).toBeNull();
  });

  test('la lista de espera sí se avisa en el comprobante', async () => {
    api.crearInscripcion.mockResolvedValue({
      inscripcion: {
        id: 185903, estado: 1, estado_nombre: 'Definitiva', precio: 2151,
        pruebas: [{ prueba: 5, categoria: 14, lista_espera: true, precio: 0 }],
      },
    });
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    expect(await utils.findByText(/lista de espera/)).toBeTruthy();
    expect(utils.queryByText(/\$/)).toBeNull();
  });

  test('un 201 con pruebas null igual confirma el alta', async () => {
    // No hay que reintentar: el alta se hizo y un reintento daría 409.
    api.crearInscripcion.mockResolvedValue({
      inscripcion: { id: 185902, estado: 1, estado_nombre: 'Definitiva', precio: null, pruebas: null },
    });
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    expect(await utils.findByText('Inscripción N° 185902')).toBeTruthy();
    expect(utils.getByText(/La inscripción quedó registrada/)).toBeTruthy();
  });

  test('un 422 muestra cada regla traducida y deja volver a intentar', async () => {
    api.crearInscripcion.mockRejectedValueOnce(new ApiError({
      path: '/inscripciones', status: 422, detail: 'x', code: 'inscripcion_invalida',
      errores: [
        { codigo: 'CupoLleno', campo: null, prueba: 1, categoria: 12 },
        { codigo: 'JineteMorfologia', campo: null, prueba: null, categoria: null },
      ],
    }));
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));

    expect(await utils.findByText('No se pudo inscribir')).toBeTruthy();
    expect(utils.getByText('· Esta categoría ya no tiene cupo.')).toBeTruthy();
    expect(utils.getByText('· Falta elegir el jinete para la morfología.')).toBeTruthy();
    expect(utils.getByText('Confirmar inscripción')).toBeTruthy(); // sigue ahí
  });

  test('un error que no es 422 se muestra como mensaje, sin lista de reglas', async () => {
    api.crearInscripcion.mockRejectedValueOnce(new ApiError({
      path: '/inscripciones', status: 500, detail: 'Algo falló', code: '',
    }));
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    expect(await utils.findByText('Algo falló')).toBeTruthy();
    expect(utils.queryByText('No se pudo inscribir')).toBeNull();
  });

  test('el 503 del alta dice que no quedó anotado, y no el texto de sistema', async () => {
    // Desde #241 el alta contesta `base_no_disponible` también cuando no
    // consigue el lock del evento en 5 s: hay otra alta del mismo evento en
    // curso. El `message` de la API («No se pudo escribir la inscripción») no
    // le dice al socio lo único que necesita para animarse a reintentar.
    api.crearInscripcion.mockRejectedValueOnce(new ApiError({
      path: '/inscripciones', status: 503,
      detail: 'No se pudo escribir la inscripción', code: 'base_no_disponible',
    }));
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));

    expect(await utils.findByText(/no quedó nada anotado/)).toBeTruthy();
    expect(utils.queryByText('No se pudo escribir la inscripción')).toBeNull();
    expect(utils.getByText('Confirmar inscripción')).toBeTruthy(); // se puede reintentar
  });

  test('el 503 de mantenimiento se traduce igual', async () => {
    api.crearInscripcion.mockRejectedValueOnce(new ApiError({
      path: '/inscripciones', status: 503,
      detail: 'La inscripción está en mantenimiento', code: 'mantenimiento',
    }));
    const utils = renderAlta();
    await hastaConfirmar(utils);
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    expect(await utils.findByText(/cerrada por mantenimiento/)).toBeTruthy();
  });
});

describe('AltaInscripcionScreen — equipo nuevo', () => {
  const CON_EQUIPO = {
    ...OPCIONES,
    pruebas: [{ prueba: { id: 6, nombre: 'Aparte Campero' }, modalidad: 'equipo',
      categorias: [{ id: 9, nombre: 'Mayor', habilitada: true, cupo: 20, ocupacion: 2, lista_espera: false }] }],
  };

  // Los dos compañeros que se cargan a mano. El segundo es un castrado de
  // IdPdre: el caso más común entre los integrantes reales, y el que se
  // guardaría con el sexo equivocado si la app no ofreciera «Castrado».
  const SEGUNDO = { id: 'pdre:134355', nombre: 'EL CASTRADO', sba: '99', rp: '7', sexo: 0 };
  const TERCERO = { id: 'extr:6703', nombre: 'EL EXTRANJERO', sba: '88', rp: '8', sexo: 1 };
  const LUIS = { id: 8, nombre: 'Luis', apellido: 'Pérez', documento: '2', tiene_deuda: false };
  const JUAN = { id: 9, nombre: 'Juan', apellido: 'Díaz', documento: '3', tiene_deuda: false };

  // El 201: el mismo elemento que daría GET /equipos, con el padrón completo.
  const CREADO = {
    id: 9059041, nombre: 'LOS FRASQUEADOS', anio: 2026,
    animales: [
      { ...EQUIPO.animales[0] },
      { ...SEGUNDO, jinete: { id: 8, nombre: 'Luis', apellido: 'Pérez' } },
      { ...TERCERO, jinete: { id: 9, nombre: 'Juan', apellido: 'Díaz' } },
    ],
    habilitado: true, jinetes_inhabilitados: [], bloqueado: false, bloqueado_por: null,
  };

  // Hasta la pantalla de equipo nuevo, desde la lista de equipos.
  async function hastaNuevo(utils) {
    api.fetchOpcionesAlta.mockResolvedValue(CON_EQUIPO);
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));
    fireEvent.press(await utils.findByLabelText('Cargar un equipo nuevo'));
    return utils.findByLabelText('Nombre del equipo');
  }

  async function elegirAnimal(utils, rotulo, animal, sexo = 'Macho') {
    api.buscarAnimalesAlta.mockResolvedValueOnce([animal]);
    fireEvent.press(utils.getByLabelText(`Elegir animal · ${rotulo}`));
    fireEvent.changeText(await utils.findByLabelText('S.B.A. del integrante'), animal.sba);
    fireEvent.press(utils.getByText(sexo));
    fireEvent.press(utils.getByText('Buscar'));
    // Por label: el nombre del animal puede estar también en otro casillero.
    fireEvent.press(await utils.findByLabelText(`Elegir ${animal.nombre}`));
  }

  async function elegirJinete(utils, rotulo, persona) {
    api.buscarJinetes.mockResolvedValueOnce([persona]);
    fireEvent.press(utils.getByLabelText(`Elegir jinete · ${rotulo}`));
    fireEvent.changeText(await utils.findByLabelText('Apellido'), 'x');
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText(`${persona.apellido} ${persona.nombre}`));
  }

  // El trío completo, con el nombre puesto.
  async function completar(utils) {
    fireEvent.changeText(utils.getByLabelText('Nombre del equipo'), '  LOS FRASQUEADOS  ');
    await elegirJinete(utils, 'El que inscribís', { id: 7, nombre: 'Ana', apellido: 'Gómez', tiene_deuda: false });
    await elegirAnimal(utils, 'Segundo animal', SEGUNDO, 'Castrado');
    await elegirJinete(utils, 'Segundo animal', LUIS);
    await elegirAnimal(utils, 'Tercer animal', TERCERO, 'Macho');
    await elegirJinete(utils, 'Tercer animal', JUAN);
  }

  test('se puede cargar un equipo nuevo aunque el animal ya tenga equipos', async () => {
    const utils = renderAlta();
    api.fetchOpcionesAlta.mockResolvedValue(CON_EQUIPO);
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));
    expect(await utils.findByText('EL TRÍO')).toBeTruthy();
    expect(utils.getByLabelText('Cargar un equipo nuevo')).toBeTruthy();
  });

  test('el animal que se inscribe va primero y fijo, pero su jinete se elige acá', async () => {
    // Al revés que al elegir un equipo ya cargado, donde el jinete sale del
    // padrón (J-3): en el equipo nuevo todavía no hay padrón.
    const utils = renderAlta();
    await hastaNuevo(utils);
    expect(utils.getByText('LA ÑANDÚ')).toBeTruthy();
    expect(utils.getByLabelText('Elegir animal · El que inscribís').props.accessibilityState?.disabled).toBe(true);
    expect(utils.getByLabelText('Elegir jinete · El que inscribís')).toBeTruthy();
  });

  test('el payload lleva los tres animales con su tabla, su sexo y su jinete', async () => {
    const utils = renderAlta();
    await hastaNuevo(utils);
    await completar(utils);
    fireEvent.press(utils.getByText('Crear el equipo'));

    await utils.findByText('Pruebas');
    expect(api.crearEquipo).toHaveBeenCalledWith({
      nombre: 'LOS FRASQUEADOS', // recortado
      evento: 9059001, prueba: 6, categoria: 9,
      animales: [
        { animal: { tabla: 'IdExis', id: 9059010, sexo: 2 }, jinete: 7 },
        // Castrado: el 0 es el que eligió el socio, no el 1 de la yunta.
        { animal: { tabla: 'IdPdre', id: 134355, sexo: 0 }, jinete: 8 },
        { animal: { tabla: 'IdExtr', id: 6703, sexo: 1 }, jinete: 9 },
      ],
    });
  });

  test('el equipo creado queda elegido en la prueba, como uno de la lista', async () => {
    const utils = renderAlta();
    await hastaNuevo(utils);
    await completar(utils);
    fireEvent.press(utils.getByText('Crear el equipo'));

    expect(await utils.findByText('LOS FRASQUEADOS')).toBeTruthy();
    // El padrón del 201 completa los dos compañeros y el jinete propio.
    expect(utils.getByText(/EL CASTRADO · EL EXTRANJERO — jinete Gómez Ana/)).toBeTruthy();
  });

  test('sin el nombre y los seis casilleros no postea', async () => {
    const utils = renderAlta();
    await hastaNuevo(utils);
    fireEvent.changeText(utils.getByLabelText('Nombre del equipo'), 'LOS FRASQUEADOS');
    await elegirAnimal(utils, 'Segundo animal', SEGUNDO, 'Castrado');
    fireEvent.press(utils.getByText('Crear el equipo'));
    expect(api.crearEquipo).not.toHaveBeenCalled();
    expect(utils.getByText('Falta el nombre, los tres animales y el jinete de cada uno.')).toBeTruthy();
  });

  test('un animal repetido se avisa antes de postear', async () => {
    // El POST lo rechaza con AnimalRepetido; decirlo acá ahorra el viaje.
    const utils = renderAlta();
    await hastaNuevo(utils);
    await elegirAnimal(utils, 'Segundo animal', ANIMAL, 'Hembra');
    expect(await utils.findByText(/ya está en el equipo/)).toBeTruthy();
    // Y el casillero quedó vacío: no se guardó el repetido.
    expect(utils.queryByText('Falta el nombre, los tres animales y el jinete de cada uno.')).toBeTruthy();
  });

  test('el 422 de equipos muestra cada regla traducida', async () => {
    api.crearEquipo.mockRejectedValueOnce(new ApiError({
      path: '/equipos', status: 422, detail: 'x', code: 'equipo_invalido',
      errores: [{ codigo: 'NombreRepetido', campo: 'nombre' }, { codigo: 'AnimalAjeno', campo: 'animales' }],
    }));
    const utils = renderAlta();
    await hastaNuevo(utils);
    await completar(utils);
    fireEvent.press(utils.getByText('Crear el equipo'));

    expect(await utils.findByText('Ya hay un equipo con ese nombre este año. Elegí otro.')).toBeTruthy();
    expect(utils.getByText('Al menos uno de los tres animales tiene que figurar a tu nombre.')).toBeTruthy();
  });

  test('un 201 que trae sólo el id vuelve a la lista en vez de elegir un trío vacío', async () => {
    api.crearEquipo.mockResolvedValueOnce({ equipo: { id: 9059041 } });
    const utils = renderAlta();
    await hastaNuevo(utils);
    await completar(utils);
    fireEvent.press(utils.getByText('Crear el equipo'));

    // La lista se vuelve a pedir: el equipo nuevo ya figura ahí.
    expect(await utils.findByText('EL TRÍO')).toBeTruthy();
    expect(api.fetchEquipos).toHaveBeenCalledTimes(2);
  });

  test('un equipo creado pero bloqueado dice por qué y no queda elegido', async () => {
    api.crearEquipo.mockResolvedValueOnce({
      equipo: { ...CREADO, bloqueado: true, bloqueado_por: 'EL CASTRADO' },
    });
    const utils = renderAlta();
    await hastaNuevo(utils);
    await completar(utils);
    fireEvent.press(utils.getByText('Crear el equipo'));

    expect(await utils.findByText('EL CASTRADO ya está inscripto en esta prueba con otro equipo')).toBeTruthy();
    fireEvent.press(utils.getByText('Volver a los equipos'));
    expect(await utils.findByText('EL TRÍO')).toBeTruthy();
  });

  test('el S.B.A. del integrante se valida igual que los otros dos', async () => {
    const utils = renderAlta();
    await hastaNuevo(utils);
    fireEvent.press(utils.getByLabelText('Elegir animal · Segundo animal'));
    await utils.findByLabelText('S.B.A. del integrante');
    fireEvent.press(utils.getByText('Macho'));
    api.buscarAnimalesAlta.mockClear();

    fireEvent.changeText(utils.getByLabelText('S.B.A. del integrante'), 'abc');
    fireEvent.press(utils.getByText('Buscar'));
    expect(utils.getByText('El S.B.A. es un número: sin letras, sin espacios y sin ceros adelante.')).toBeTruthy();
    expect(api.buscarAnimalesAlta).not.toHaveBeenCalled();

    api.buscarAnimalesAlta.mockResolvedValueOnce([SEGUNDO]);
    fireEvent.changeText(utils.getByLabelText('S.B.A. del integrante'), SEGUNDO.sba);
    fireEvent.press(utils.getByText('Buscar'));
    expect(await utils.findByLabelText(`Elegir ${SEGUNDO.nombre}`)).toBeTruthy();
  });

  test('un integrante ajeno se marca, pero se puede elegir igual', async () => {
    // Acá `propio: false` es un dato y no un impedimento: al equipo le alcanza
    // con que uno de los tres figure a nombre del socio (`AnimalAjeno`), al
    // revés que en el paso 2 del alta. Dos de tres ajenos es lo normal.
    const utils = renderAlta();
    await hastaNuevo(utils);
    fireEvent.press(utils.getByLabelText('Elegir animal · Segundo animal'));
    await utils.findByLabelText('S.B.A. del integrante');
    fireEvent.press(utils.getByText('Castrado'));
    api.buscarAnimalesAlta.mockResolvedValueOnce([{ ...SEGUNDO, propio: false }]);
    fireEvent.changeText(utils.getByLabelText('S.B.A. del integrante'), SEGUNDO.sba);
    fireEvent.press(utils.getByText('Buscar'));

    expect(await utils.findByText('No figura a tu nombre')).toBeTruthy();
    fireEvent.press(await utils.findByLabelText(`Elegir ${SEGUNDO.nombre}`));
    // Quedó en el casillero: la búsqueda se cerró.
    expect(await utils.findByText(SEGUNDO.nombre)).toBeTruthy();
    expect(utils.queryByLabelText('S.B.A. del integrante')).toBeNull();
  });
});

// Lo que el socio ve antes de decidir: las tarjetas de animal, el resumen y el
// 422. Todo esto salió de probar el alta contra una copia de la base real.
describe('AltaInscripcionScreen — qué muestra antes de confirmar', () => {
  test('la tarjeta del animal trae fecha y pelo, y marca el registro extranjero', async () => {
    // Dos registros distintos pueden traer el mismo S.B.A. y el mismo R.P.:
    // con esos dos datos solos las tarjetas quedaban idénticas. Es lo mismo
    // que muestra la web en buscar_caballos_resultado.php.
    api.buscarAnimalesAlta.mockResolvedValue([
      { id: 'exis:9061101', nombre: 'QA YEGUA', sba: '9061101', rp: 'QA101', sexo: 2,
        fecha_nacimiento: '2015-03-02', pelo: 'ALAZAN\r', ya_inscripto: false },
      { id: 'extr:9061101', nombre: 'QA EXTRANJERO', sba: '9061101', rp: 'QA101', sexo: 2,
        fecha_nacimiento: '2016-04-03', pelo: 'ZAINO\r', ya_inscripto: false },
    ]);
    const utils = renderAlta();
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '9061101');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));

    // El pelo viene del catálogo con un retorno de carro al final.
    expect(await utils.findByText('S.B.A. 9061101 · R.P. QA101 · 02/03/2015 · ALAZAN')).toBeTruthy();
    expect(utils.getByText('S.B.A. 9061101 · R.P. QA101 · 03/04/2016 · ZAINO')).toBeTruthy();
    expect(utils.getAllByText('Registro extranjero')).toHaveLength(1);
  });

  test('el pie no duplica el punto de una prueba que ya termina en punto', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      morfologia: { categoria: null, habilitada: false },
      tipo_aptitud: { categoria: null, habilitada: false },
      pruebas: [{ prueba: { id: 1, nombre: 'F.Z.B.' }, modalidad: 'individual',
        categorias: [{ id: 6, nombre: 'A', habilitada: true, cupo: 20, ocupacion: 0, lista_espera: false }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('F.Z.B. · A'));
    expect(await utils.findByText('Falta el jinete de F.Z.B.')).toBeTruthy();
  });

  test('el resumen dice el jinete de la participación', async () => {
    // Antes decía sólo «Participa»: se confirmaba sin ver a quién se eligió.
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa'));
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByText('Confirmar inscripción');
    expect(utils.getByText('Jinete Gómez Ana')).toBeTruthy();
  });

  test('el resumen nombra el equipo, sus compañeros y el jinete', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      morfologia: { categoria: null, habilitada: false },
      tipo_aptitud: { categoria: null, habilitada: false },
      pruebas: [{ prueba: { id: 6, nombre: 'Aparte Campero' }, modalidad: 'equipo',
        categorias: [{ id: 9, nombre: 'Mayor', habilitada: true, cupo: 20, ocupacion: 2, lista_espera: false }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    fireEvent.press(await utils.findByText('Elegir equipo'));
    fireEvent.press(await utils.findByText('EL TRÍO'));
    fireEvent.press(await utils.findByText('Continuar'));
    await utils.findByText('Confirmar inscripción');
    expect(utils.getByText('Equipo EL TRÍO · Con EL PRIMERO y LA SEGUNDA · Jinete Gómez Ana')).toBeTruthy();
  });

  test('el 422 dice en qué prueba y categoría falló', async () => {
    api.crearInscripcion.mockRejectedValueOnce(new ApiError({
      path: '/inscripciones', status: 422, detail: 'x', code: 'inscripcion_invalida',
      errores: [{ codigo: 'AnimalEnOtroEquipo', campo: null, prueba: 1, categoria: 12 }],
    }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));

    expect(await utils.findByText(
      '· Rienda · Mayor: Un integrante del equipo ya está anotado en esta categoría con otro equipo.',
    )).toBeTruthy();
  });
});

describe('AltaInscripcionScreen — volver y cambiar el animal', () => {
  // Las opciones las calcula el servidor con animal + sexo + presentación, así
  // que al cambiar cualquiera de los tres lo ya elegido deja de valer. Lo más
  // visible era tipo y aptitud: con la otra presentación el evento puede no
  // tener categoría, la pantalla deja de ofrecerla — y la elección seguía viva,
  // con el pie pidiendo un jinete que no había dónde elegir ni cómo desmarcar.
  async function volverAlAnimal(utils) {
    fireEvent.press(utils.getByLabelText('Volver')); // participación → datos
    fireEvent.press(utils.getByLabelText('Volver')); // datos → animal
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
  }

  // Los datos (cabaña, provincia, localidad) ya quedaron cargados, así que de
  // vuelta sólo hay que pasar las dos pantallas.
  async function hastaParticipacionDeNuevo(utils) {
    fireEvent.press(utils.getByText('Continuar'));
    fireEvent.press(await utils.findByText('Continuar'));
    return utils.findByText('Pruebas');
  }

  test('cambiar la presentación borra lo elegido con la anterior', async () => {
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      tipo_aptitud: { categoria: { id: 9, nombre: 'Adulta mayor' }, habilitada: true },
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    fireEvent.press(utils.getAllByText('No participa')[1]); // tipo y aptitud
    expect(await utils.findByText('Falta el jinete de tipo y aptitud, el jinete de Rienda.')).toBeTruthy();

    await volverAlAnimal(utils);
    // Cabestro: con esta presentación el evento no tiene categoría de T&A.
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      tipo_aptitud: { categoria: null, habilitada: true },
    });
    fireEvent.press(await utils.findByText('Cabestro'));
    await hastaParticipacionDeNuevo(utils);

    expect(utils.getByText('Este evento no tiene una categoría para este animal.')).toBeTruthy();
    // Ni la prueba ni la T&A siguen elegidas: nada que reclamar en el pie.
    expect(utils.queryByText(/^Falta /)).toBeNull();
  });

  test('volver y elegir lo mismo no borra nada', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    expect(await utils.findByText('Falta el jinete de Rienda.')).toBeTruthy();

    await volverAlAnimal(utils);
    fireEvent.press(await utils.findByText('Montado'));
    await hastaParticipacionDeNuevo(utils);

    expect(utils.getByText('Falta el jinete de Rienda.')).toBeTruthy();
  });
});

// El Freno de Oro no admite castrados. El id 5 es global —el mismo en todos
// los eventos—, así que el corte va por ahí y no por el nombre de la prueba.
describe('AltaInscripcionScreen — al Freno de Oro no va un castrado', () => {
  const AVISO = 'El Freno de Oro no admite animales castrados, así que no figura en la lista.';
  const CON_FRENO = {
    ...OPCIONES,
    pruebas: [
      ...OPCIONES.pruebas,
      { prueba: { id: 5, nombre: 'Freno de Oro' }, modalidad: 'individual',
        categorias: [{ id: 14, nombre: 'A', habilitada: true, cupo: 20, ocupacion: 3, lista_espera: false }] },
    ],
  };

  // El mismo recorrido que `hastaParticipacion`, pero declarando al animal
  // castrado. El sexo se elige en la búsqueda y es el que viaja al POST.
  async function hastaParticipacionCastrado(utils) {
    fireEvent.press(await utils.findByText('Expo Palermo 2026'));
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Castrado'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Montado'));
    fireEvent.press(utils.getByText('Continuar'));
    fireEvent.press(await utils.findByLabelText('Cabaña'));
    fireEvent.press(await utils.findByText('LA ESTANCIA'));
    fireEvent.changeText(utils.getByLabelText('Provincia'), 'Córdoba');
    fireEvent.changeText(utils.getByLabelText('Localidad'), 'Jesús María');
    fireEvent.press(utils.getByText('Continuar'));
    return utils.findByText('Pruebas');
  }

  test('el Freno no se lista, y se explica por qué', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(CON_FRENO);
    const utils = renderAlta();
    await hastaParticipacionCastrado(utils);

    expect(utils.queryByLabelText('Freno de Oro · A')).toBeNull();
    expect(utils.getByText(AVISO)).toBeTruthy();
  });

  test('las demás pruebas del evento se siguen ofreciendo', async () => {
    // El corte es de UNA prueba, no de la sección: lo que se va es el Freno.
    api.fetchOpcionesAlta.mockResolvedValue(CON_FRENO);
    const utils = renderAlta();
    await hastaParticipacionCastrado(utils);

    expect(utils.getByLabelText('Rienda · Mayor')).toBeTruthy();
    expect(utils.getByLabelText('Paleteada · Mayor')).toBeTruthy();
  });

  test('a una hembra se le ofrece igual', async () => {
    // El corte es por sexo: el evento y el animal son los mismos.
    api.fetchOpcionesAlta.mockResolvedValue(CON_FRENO);
    const utils = renderAlta();
    await hastaParticipacion(utils);

    expect(utils.getByLabelText('Freno de Oro · A')).toBeTruthy();
    expect(utils.queryByText(AVISO)).toBeNull();
  });

  test('si el evento no tiene Freno, no se avisa nada', async () => {
    // No se escondió nada: no hay ausencia que explicar.
    const utils = renderAlta();
    await hastaParticipacionCastrado(utils);

    expect(utils.getByLabelText('Rienda · Mayor')).toBeTruthy();
    expect(utils.queryByText(AVISO)).toBeNull();
  });

  test('cambiar el sexo a hembra lo vuelve a traer', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(CON_FRENO);
    const utils = renderAlta();
    await hastaParticipacionCastrado(utils);
    expect(utils.queryByLabelText('Freno de Oro · A')).toBeNull();

    // Los datos (cabaña, provincia, localidad) ya quedaron cargados: de vuelta
    // sólo hay que volver a pasar las dos pantallas.
    fireEvent.press(utils.getByLabelText('Volver')); // participación → datos
    fireEvent.press(utils.getByLabelText('Volver')); // datos → animal
    fireEvent.changeText(await utils.findByLabelText('S.B.A.'), '123456');
    fireEvent.press(utils.getByText('Hembra'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('LA ÑANDÚ'));
    fireEvent.press(await utils.findByText('Montado'));
    fireEvent.press(utils.getByText('Continuar'));
    fireEvent.press(await utils.findByText('Continuar'));

    expect(await utils.findByLabelText('Freno de Oro · A')).toBeTruthy();
  });
});

// La `unidad` de A3: lo que OTRAS inscripciones vivas del evento ya declararon
// para este animal en esa categoría. Llega como sugerencia editable, así que la
// pantalla la deja elegida y el selector se sigue abriendo igual.
describe('AltaInscripcionScreen — la yunta y el equipo ya declarados', () => {
  // El caso de todos los días: la Yegua ya se inscribió declarando a este
  // animal de compañero, y ahora se inscribe él.
  const DECLARANTE = { id: 'exis:9061001', nombre: 'LA DECLARANTE', sba: '9061001', rp: 'QA1', sexo: 2 };
  const AVISO = 'Ya lo declaró otra inscripción de este evento. Podés cambiarlo.';

  const conYunta = (unidad) => ({
    ...OPCIONES,
    morfologia: { categoria: null, habilitada: false },
    tipo_aptitud: { categoria: null, habilitada: false },
    pruebas: [{ prueba: { id: 2, nombre: 'Paleteada' }, modalidad: 'yunta',
      categorias: [{ id: 7, nombre: 'Mayor', habilitada: true, cupo: 20, ocupacion: 1, lista_espera: false, unidad }] }],
  });

  const conEquipo = (unidad) => ({
    ...OPCIONES,
    morfologia: { categoria: null, habilitada: false },
    tipo_aptitud: { categoria: null, habilitada: false },
    pruebas: [{ prueba: { id: 6, nombre: 'Aparte Campero' }, modalidad: 'equipo',
      categorias: [{ id: 9, nombre: 'Mayor', habilitada: true, cupo: 20, ocupacion: 2, lista_espera: false, unidad }] }],
  });

  test('la yunta ya declarada viene elegida, sin buscar el S.B.A.', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(conYunta({ equipo: null, companeros: [DECLARANTE] }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));

    expect(await utils.findByText('LA DECLARANTE')).toBeTruthy();
    expect(utils.getByText(AVISO)).toBeTruthy();
    // Ya no falta el compañero: sólo el jinete, que la unidad no trae.
    expect(utils.getByText('Falta el jinete de Paleteada.')).toBeTruthy();
    // Y no hizo falta buscar a nadie.
    expect(api.buscarYuntaCandidatos).not.toHaveBeenCalled();
  });

  test('el compañero preseleccionado viaja con su tabla y su sexo', async () => {
    // Un extranjero: IdExtr admite macho y hembra, así que el `sexo` de la
    // unidad es el único lugar de donde sacarlo (#126).
    api.fetchOpcionesAlta.mockResolvedValue(conYunta({
      equipo: null,
      companeros: [{ id: 'extr:6703', nombre: 'EL EXTRANJERO', sba: '88', rp: '8', sexo: 2 }],
    }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));
    await utils.findByText('EL EXTRANJERO');
    await ponerJinete(utils);
    fireEvent.press(await utils.findByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));

    expect(api.crearInscripcion.mock.calls[0][0].pruebas[0]).toMatchObject({
      prueba: 2, categoria: 7, yunta: { tabla: 'IdExtr', id: 6703, sexo: 2 }, yunta2: null,
    });
  });

  test('lo preseleccionado se puede cambiar', async () => {
    // Es una sugerencia, no un dato confirmado: el selector se sigue abriendo
    // y lo que elija el socio reemplaza lo que vino.
    api.fetchOpcionesAlta.mockResolvedValue(conYunta({ equipo: null, companeros: [DECLARANTE] }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));
    await utils.findByText('LA DECLARANTE');

    fireEvent.press(utils.getByLabelText('Elegir compañero de yunta'));
    // El paso dice con quién va ahora, para saber qué se está reemplazando.
    expect(await utils.findByText(/Ahora va con/)).toBeTruthy();
    fireEvent.changeText(utils.getByLabelText('S.B.A. del compañero'), '99');
    fireEvent.press(utils.getByText('Macho'));
    fireEvent.press(utils.getByText('Buscar'));
    fireEvent.press(await utils.findByText('EL COMPAÑERO'));

    expect(await utils.findByText('EL COMPAÑERO')).toBeTruthy();
    expect(utils.queryByText('LA DECLARANTE')).toBeNull();
    // Lo eligió el socio: el aviso de que lo declaró otro ya no corresponde.
    expect(utils.queryByText(AVISO)).toBeNull();
  });

  test('el equipo ya declarado viene elegido, con el trío del padrón', async () => {
    // La unidad trae {id, nombre}; el trío y el jinete salen de A7 (J-3).
    api.fetchOpcionesAlta.mockResolvedValue(conEquipo({
      equipo: { id: 9059040, nombre: 'EL TRÍO' },
      companeros: [{ id: 'pdre:1', nombre: 'EL PRIMERO', sba: '1', rp: '1', sexo: 1 }],
    }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));

    expect(await utils.findByText(/EL PRIMERO · LA SEGUNDA — jinete Gómez Ana/)).toBeTruthy();
    expect(utils.getByText('EL TRÍO')).toBeTruthy();
    expect(utils.getByText(AVISO)).toBeTruthy();
    expect(utils.queryByText(/^Falta /)).toBeNull();
    expect(api.fetchEquipos).toHaveBeenCalledWith(
      expect.objectContaining({ animal: 'exis:9059010', evento: 9059001, prueba: 6, categoria: 9 }),
    );
  });

  test('el equipo preseleccionado viaja completo', async () => {
    api.fetchOpcionesAlta.mockResolvedValue(conEquipo({
      equipo: { id: 9059040, nombre: 'EL TRÍO' }, companeros: [],
    }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    await utils.findByText(/EL PRIMERO · LA SEGUNDA/);
    fireEvent.press(await utils.findByText('Continuar'));
    fireEvent.press(await utils.findByText('Confirmar inscripción'));

    expect(api.crearInscripcion.mock.calls[0][0].pruebas[0]).toEqual({
      prueba: 6, categoria: 9, jinete: 31, domador: null,
      yunta: { tabla: 'IdPdre', id: 1, sexo: 1 },
      yunta2: { tabla: 'IdExis', id: 2, sexo: 2 },
      equipo: 9059040,
    });
  });

  test('el equipo preseleccionado queda marcado en la lista, y se puede cambiar', async () => {
    api.fetchEquipos.mockResolvedValue([EQUIPO, { ...EQUIPO, id: 9059050, nombre: 'EL OTRO' }]);
    api.fetchOpcionesAlta.mockResolvedValue(conEquipo({
      equipo: { id: 9059040, nombre: 'EL TRÍO' }, companeros: [],
    }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));
    await utils.findByText(/EL PRIMERO · LA SEGUNDA/);

    fireEvent.press(utils.getByLabelText('Elegir equipo'));
    expect(await utils.findByText('Elegido')).toBeTruthy();
    fireEvent.press(utils.getByText('EL OTRO'));

    expect(await utils.findByText('EL OTRO')).toBeTruthy();
    expect(utils.queryByText(AVISO)).toBeNull();
  });

  test('un equipo declarado sin id lo elige el socio a mano', async () => {
    // `equipo: null` CON compañeros en una prueba de equipo: la declarante lo
    // guardó sólo con el nombre. No es una yunta — sin id no hay equipo que
    // elegir, y el trío sale del padrón.
    api.fetchOpcionesAlta.mockResolvedValue(conEquipo({
      equipo: null,
      companeros: [{ id: 'pdre:1', nombre: 'EL PRIMERO', sba: '1', rp: '1', sexo: 1 }],
    }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));

    expect(await utils.findByText('Elegir equipo')).toBeTruthy();
    expect(utils.getByText('Falta el equipo de Aparte Campero.')).toBeTruthy();
    expect(utils.queryByText('EL PRIMERO')).toBeNull();
    // Nada se pidió solo: A7 se consulta al abrir el paso, como siempre.
    expect(api.fetchEquipos).not.toHaveBeenCalled();
  });

  test('un equipo declarado que ya no se puede elegir no queda elegido', async () => {
    // Entre la lectura de las opciones y esto, el equipo pudo quedar bloqueado
    // o con un jinete con deuda. La pantalla se comporta como si no hubiera
    // sugerencia: el socio elige.
    api.fetchEquipos.mockResolvedValue([{ ...EQUIPO, bloqueado: true, bloqueado_por: 'EL PRIMERO' }]);
    api.fetchOpcionesAlta.mockResolvedValue(conEquipo({
      equipo: { id: 9059040, nombre: 'EL TRÍO' }, companeros: [],
    }));
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Aparte Campero · Mayor'));

    expect(await utils.findByText('Falta el equipo de Aparte Campero.')).toBeTruthy();
    expect(utils.getByText('Elegir equipo')).toBeTruthy();
  });

  test('sin unidad la pantalla se comporta como siempre', async () => {
    // `null` es lo normal: nadie lo declaró, las declarantes discrepan, o quien
    // pide no es el dueño. Y una API vieja no manda la clave.
    for (const unidad of [null, undefined]) {
      api.fetchEquipos.mockClear();
      api.fetchOpcionesAlta.mockResolvedValue(conYunta(unidad));
      const utils = renderAlta();
      await hastaParticipacion(utils);
      fireEvent.press(utils.getByLabelText('Paleteada · Mayor'));

      expect(await utils.findByText('Elegir compañero de yunta')).toBeTruthy();
      expect(utils.getByText('Falta el compañero de Paleteada.')).toBeTruthy();
      expect(api.fetchEquipos).not.toHaveBeenCalled();
      utils.unmount();
    }
  });
});

// El resumen dice cuánto sale la inscripción ANTES de confirmar: la API cotiza
// la elección con la misma regla con que el alta guarda el precio.
//
// Dos cosas que no son estéticas: el número de propietario sale de la ficha del
// animal (ninguna lectura del alta lo trae), y la cotización NO puede bloquear
// el alta — si falla, el resumen queda como estaba y se confirma igual.
describe('AltaInscripcionScreen — costo en el resumen', () => {
  async function hastaConfirmar(utils) {
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa')); // activa morfología
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByText('Confirmar inscripción');
  }

  // Un selector de jinete por participación: se llenan de a uno, porque con
  // dos elegidas hay dos «Elegir jinete» en pantalla.
  async function ponerJinetes(utils) {
    while (utils.queryAllByText('Elegir jinete').length > 0) {
      fireEvent.press(utils.queryAllByText('Elegir jinete')[0]);
      await utils.findByLabelText('Apellido');
      fireEvent.changeText(utils.getByLabelText('Apellido'), 'Gómez');
      fireEvent.press(utils.getByText('Buscar'));
      fireEvent.press(await utils.findByText('Gómez Ana'));
      await utils.findByText('Pruebas');
    }
  }

  test('muestra el total y la tarifa con la que se calculó', async () => {
    const utils = renderAlta();
    await hastaConfirmar(utils);

    expect(await utils.findByText('$ 15.000,00')).toBeTruthy();
    expect(utils.getByText('Total')).toBeTruthy();
    // La tarifa explica por qué ese precio y no otro: es la del propietario del
    // animal, no la de la cuenta.
    expect(utils.getByText('Socio Activo (por el propietario Nº 4000)')).toBeTruthy();
  });

  test('cotiza con el propietario de la ficha del animal y la categoría elegida', async () => {
    const utils = renderAlta();
    await hastaConfirmar(utils);
    await utils.findByText('$ 15.000,00');

    expect(api.fetchAnimal).toHaveBeenCalledWith('exis:9059010');
    expect(api.cotizarInscripcion).toHaveBeenCalledWith({
      evento: 9059001,
      propietario: '4000',
      morfologia: { categoria: 12 },
      tipo_aptitud: null,
      pruebas: [],
    });
  });

  test('con más de una participación muestra el detalle, no sólo el total', async () => {
    api.cotizarInscripcion.mockResolvedValue({
      ...COTIZACION,
      pruebas: [{ prueba: 1, categoria: 12, precio: 8250.5 }],
      total: 23250.5,
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByText('No participa'));
    fireEvent.press(utils.getByLabelText('Rienda · Mayor'));
    await ponerJinetes(utils);
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByText('Confirmar inscripción');

    expect(await utils.findByText('$ 23.250,50')).toBeTruthy();
    expect(utils.getByText('$ 15.000,00')).toBeTruthy();
    expect(utils.getByText('$ 8.250,50')).toBeTruthy();
    expect(api.cotizarInscripcion).toHaveBeenCalledWith(expect.objectContaining({
      morfologia: { categoria: 12 },
      pruebas: [{ prueba: 1, categoria: 12 }],
    }));
  });

  test('un total 0 dice que no hay nada que abonar, sin inventar un «$ 0»', async () => {
    api.cotizarInscripcion.mockResolvedValue({
      ...COTIZACION, morfologia: { categoria: 12, precio: 0 }, total: 0,
    });
    const utils = renderAlta();
    await hastaConfirmar(utils);

    expect(await utils.findByText('Sin costo')).toBeTruthy();
    expect(utils.getByText('No hay nada que abonar a la ACCC')).toBeTruthy();
    expect(utils.queryByText('Total')).toBeNull();
  });

  test('sin el porcentaje de la tarifa el importe lo confirma la ACCC', async () => {
    // Costo-faltante P-1: la API contesta 200 con cada precio y el total en
    // null. Mostrar «$ 0,00» ahí sería mentir.
    api.cotizarInscripcion.mockResolvedValue({
      ...COTIZACION,
      tarifa: { clave: 'ACTIVO', porcentaje: null, texto: 'Socio Activo' },
      morfologia: { categoria: 12, precio: null }, total: null,
    });
    const utils = renderAlta();
    await hastaConfirmar(utils);

    expect(await utils.findByText('Lo confirma la ACCC')).toBeTruthy();
    expect(utils.queryByText('$ 0,00')).toBeNull();
  });

  test('si la cotización falla no se muestra costo y la inscripción se confirma igual', async () => {
    // Es el caso de una API sin la ruta (404) y el de un propietario que no
    // matchea por texto. El socio no tiene por qué quedarse sin inscribir.
    api.cotizarInscripcion.mockRejectedValue(new ApiError(404, 'no_encontrada', 'Ruta no encontrada'));
    api.crearInscripcion.mockResolvedValue({ inscripcion: { id: 7, estado: 1, estado_nombre: 'Definitiva' } });
    const utils = renderAlta();
    await hastaConfirmar(utils);

    expect(utils.queryByText('Costo')).toBeNull();
    fireEvent.press(utils.getByText('Confirmar inscripción'));
    expect(await utils.findByText('Inscripción confirmada')).toBeTruthy();
  });

  test('un animal sin número de propietario no dispara la cotización', async () => {
    api.fetchAnimal.mockResolvedValue({ id: 'exis:9059010', propietario: null });
    const utils = renderAlta();
    await hastaConfirmar(utils);

    expect(api.cotizarInscripcion).not.toHaveBeenCalled();
    expect(utils.queryByText('Costo')).toBeNull();
  });

  test('avisa que la prueba en lista de espera no se suma al importe a abonar', async () => {
    // El total de la cotización la incluye (no sabe si va a entrar), pero el
    // `a_abonar` del alta la descuenta: sin el aviso, el número de arriba
    // parecería lo que hay que pagar.
    api.fetchOpcionesAlta.mockResolvedValue({
      ...OPCIONES,
      pruebas: [{ prueba: { id: 5, nombre: 'Freno de Oro' }, modalidad: 'individual',
        categorias: [{ id: 50, nombre: 'Mayor', habilitada: true, cupo: 10, ocupacion: 10, lista_espera: true }] }],
    });
    api.cotizarInscripcion.mockResolvedValue({
      ...COTIZACION, morfologia: null, pruebas: [{ prueba: 5, categoria: 50, precio: 9000 }], total: 9000,
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);
    fireEvent.press(utils.getByLabelText('Freno de Oro · Mayor'));
    await ponerJinetes(utils);
    fireEvent.press(utils.getByText('Continuar'));
    await utils.findByText('Confirmar inscripción');

    expect(await utils.findByText(
      'La prueba en lista de espera está incluida en el total: no se suma al importe a abonar hasta que la organización confirme el lugar.',
    )).toBeTruthy();
  });
});

describe('AltaInscripcionScreen — costo de cada opción al elegir', () => {
  test('muestra lo que cuesta cada participación al lado de cada una', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);

    // Morfología, y cada categoría de cada prueba, con su precio para el
    // propietario del animal: antes se veía recién en el resumen.
    expect(await utils.findByText('$ 15.000,00')).toBeTruthy();
    expect(utils.getByText('$ 8.000,00')).toBeTruthy();
    expect(utils.getByText('$ 12.000,00')).toBeTruthy();
  });

  test('los costos se piden con el propietario de la ficha del animal', async () => {
    const utils = renderAlta();
    await hastaParticipacion(utils);
    await utils.findByText('$ 15.000,00');

    expect(api.fetchAnimal).toHaveBeenCalledWith('exis:9059010');
    expect(api.fetchCostosEvento).toHaveBeenCalledWith(9059001, '4000');
  });

  test('una opción sin costo no muestra nada, ni «$ 0,00»', async () => {
    api.fetchCostosEvento.mockResolvedValue({
      ...COSTOS,
      morfologia: [{ categoria: { id: 12 }, precio: 0 }],
      // Sin precio calculado: falta el porcentaje de la tarifa.
      pruebas: [{ prueba: { id: 1 }, categorias: [{ id: 12, precio: null }] }],
    });
    const utils = renderAlta();
    await hastaParticipacion(utils);

    expect(utils.queryByText('$ 0,00')).toBeNull();
    expect(utils.queryByText('$ 15.000,00')).toBeNull();
    expect(utils.queryByText('$ 8.000,00')).toBeNull();
  });

  test('sin número de propietario no se piden costos y el alta sigue', async () => {
    api.fetchAnimal.mockResolvedValue({ id: 'exis:9059010', propietario: null });
    const utils = renderAlta();
    await hastaParticipacion(utils);

    expect(api.fetchCostosEvento).not.toHaveBeenCalled();
    expect(utils.getByText('Rienda · Mayor')).toBeTruthy();
  });

  test('si el pedido de costos falla se elige igual: el precio no bloquea', async () => {
    api.fetchCostosEvento.mockRejectedValue(new ApiError(500, 'base_no_disponible'));
    const utils = renderAlta();
    await hastaParticipacion(utils);

    fireEvent.press(utils.getByText('No participa')); // activa morfología
    await ponerJinete(utils);
    fireEvent.press(utils.getByText('Continuar'));
    expect(await utils.findByText('Confirmar inscripción')).toBeTruthy();
  });
});

// ADN y Aprobación Funcional (#417): desde la 2.ª inscripción del año a pruebas
// funcionales el animal las necesita, y la regla rige para eventos desde 2027.
// El dato viene con el animal (A2, que ya manda `evento`), y acá se verifica
// que la pantalla lo use para ofrecer o no las pruebas.
describe('AltaInscripcionScreen — ADN y Aprobación Funcional', () => {
  const SIN_ADN = 'El animal no tiene ADN finalizado. Desde la segunda inscripción a pruebas funcionales del año se exige ADN.';
  const SIN_AF = 'El animal no tiene la Aprobación Funcional. Desde la segunda inscripción a pruebas funcionales del año se exige.';
  const PROXIMA = 'Esta es la primera inscripción del animal a pruebas funcionales del año. Desde la próxima se le va a exigir la Aprobación Funcional, que hoy no tiene.';

  const conAdnAf = (adn_af) => ({ ...ANIMAL, adn_af });

  test('sin ADN ni AF no se ofrece ninguna prueba, y se dice por qué', async () => {
    api.buscarAnimalesAlta.mockResolvedValue([conAdnAf({
      rige: true,
      inscribible_funcional: false,
      errores: [
        { codigo: 'AdnFaltante', mensaje: SIN_ADN },
        { codigo: 'FuncionalNoAprobado', mensaje: SIN_AF },
      ],
      aviso: null,
    })]);
    const utils = renderAlta();
    await hastaParticipacion(utils);

    // Ninguna funcional: el corte es de la sección entera, rodeo incluido.
    expect(utils.queryByLabelText('Rienda · Mayor')).toBeNull();
    expect(utils.queryByLabelText('Paleteada · Mayor')).toBeNull();
    // Los textos son los del servidor, tal cual vinieron.
    expect(utils.getByText(SIN_ADN)).toBeTruthy();
    expect(utils.getByText(SIN_AF)).toBeTruthy();
  });

  test('la morfología se sigue ofreciendo: la regla es sólo de funcionales', async () => {
    api.buscarAnimalesAlta.mockResolvedValue([conAdnAf({
      rige: true, inscribible_funcional: false,
      errores: [{ codigo: 'AdnFaltante', mensaje: SIN_ADN }], aviso: null,
    })]);
    const utils = renderAlta();
    await hastaParticipacion(utils);

    // Y el alta puede seguir con sólo morfología elegida.
    fireEvent.press(utils.getByText('No participa'));
    await ponerJinete(utils, 'Elegir jinete');
    fireEvent.press(utils.getByText('Continuar'));
    expect(await utils.findByText('Confirmar inscripción')).toBeTruthy();
  });

  test('en la 1.ª del año avisa qué se le va a exigir, y deja elegir', async () => {
    api.buscarAnimalesAlta.mockResolvedValue([conAdnAf({
      rige: true, inscribible_funcional: true, errores: [],
      aviso: { codigo: 'AdnAfProximaInscripcion', mensaje: PROXIMA },
    })]);
    const utils = renderAlta();
    await hastaParticipacion(utils);

    expect(utils.getByText(PROXIMA)).toBeTruthy();
    expect(utils.getByLabelText('Rienda · Mayor')).toBeTruthy();
  });

  test('un evento anterior a 2027 no muestra nada y ofrece todo', async () => {
    api.buscarAnimalesAlta.mockResolvedValue([conAdnAf({
      rige: false, inscribible_funcional: true, errores: [], aviso: null,
    })]);
    const utils = renderAlta();
    await hastaParticipacion(utils);

    expect(utils.getByLabelText('Rienda · Mayor')).toBeTruthy();
    expect(utils.queryByText(SIN_ADN)).toBeNull();
  });

  test('sin el campo (API vieja o animal ajeno) el alta sigue como siempre', async () => {
    // `adn_af` ausente es SIN DATO, no «no puede»: si bloqueara, un deploy que
    // dejara de mandarlo dejaría a todos sin funcionales.
    const utils = renderAlta();
    await hastaParticipacion(utils);

    expect(utils.getByLabelText('Rienda · Mayor')).toBeTruthy();
    expect(utils.getByLabelText('Paleteada · Mayor')).toBeTruthy();
  });

  test('aunque rija, un animal inscribible no ve ningún texto de ADN', async () => {
    api.buscarAnimalesAlta.mockResolvedValue([conAdnAf({
      rige: true, inscribible_funcional: true, errores: [], aviso: null,
    })]);
    const utils = renderAlta();
    await hastaParticipacion(utils);

    expect(utils.getByLabelText('Rienda · Mayor')).toBeTruthy();
    expect(utils.queryByText(SIN_ADN)).toBeNull();
    expect(utils.queryByText(PROXIMA)).toBeNull();
  });
});
