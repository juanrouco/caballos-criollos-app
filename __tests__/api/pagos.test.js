import {
  buscarJinetePago, fetchOpcionesPago, crearPago, fetchPago, esperarAcreditacion,
  jinetesNoVigentes, mapJinetePago, mapOpcionesPago, mapPagoCreado, mapPago,
  mapJinetesNoVigentes, jinetesVigentes, mapJinetesVigentes, fetchPagos, mapPagos,
} from '../../src/api/pagos';
import { API_BASE } from '../../src/api/client';
import { setSession, clearSession } from '../../src/api/session';

const okJson = (body) => ({ ok: true, json: async () => body });
const errJson = (status, body) => ({ ok: false, status, json: async () => body });
const conSesion = () => setSession({ accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3 });

beforeEach(() => { global.fetch = jest.fn(); clearSession(); });
afterEach(() => { delete global.fetch; clearSession(); });

describe('buscarJinetePago', () => {
  test('el documento va en el body del POST y nunca en la URL', async () => {
    // La URL completa queda en el log de accesos del servidor: un documento ahí
    // es un archivo de documentos de jinetes. Por eso esta ruta es POST.
    conSesion();
    fetch.mockResolvedValueOnce(okJson([{ id: 123, nombre: 'Juan', apellido: 'Pérez' }]));
    await buscarJinetePago({ documento: '9061104' });
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/pagos/jinetes/buscar`);
    expect(url).not.toContain('9061104');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ documento: '9061104' });
    expect(opts.headers.Authorization).toBe('Bearer acc1');
  });

  test('manda el documento como string y sin espacios', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson([]));
    await buscarJinetePago({ documento: 9061104 });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ documento: '9061104' });
  });
});

describe('mapJinetePago', () => {
  test('nombre y apellido, y nada más: el buscar no devuelve documento', () => {
    expect(mapJinetePago({ id: 123, nombre: 'Juan', apellido: 'Pérez' }))
      .toEqual({ id: 123, nombre: 'Juan', apellido: 'Pérez' });
    expect(mapJinetePago({})).toEqual({ id: null, nombre: null, apellido: null });
  });
});

describe('fetchOpcionesPago / mapOpcionesPago', () => {
  test('pide el jinete por id y normaliza las tres opciones', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({
      jinete: { id: 123, nombre: 'Juan', apellido: 'Pérez' },
      vigente_hasta: '2027-03-01',
      exento: null,
      opciones: [
        { concepto: 'anual', monto: 45000, vigente_hasta: '2027-12-01' },
        { concepto: 'semestral', monto: 25000, vigente_hasta: '2027-06-01' },
        { concepto: 'evento', monto: 15000, eventos: [{ id: 3260, denominacion: 'Exposición', desde: '2026-12-10' }] },
      ],
      pago_pendiente: { id: 812, concepto: 'anual' },
    }));
    const r = mapOpcionesPago(await fetchOpcionesPago(123));
    expect(fetch.mock.calls[0][0]).toBe(`${API_BASE}/pagos/jinetes/123`);
    expect(r.jinete).toEqual({ id: 123, nombre: 'Juan', apellido: 'Pérez' });
    expect(r.vigenteHasta).toBe('2027-03-01');
    expect(r.opciones.map((o) => [o.concepto, o.monto])).toEqual([
      ['anual', 45000], ['semestral', 25000], ['evento', 15000],
    ]);
    expect(r.opciones[2].eventos).toEqual([{ id: 3260, denominacion: 'Exposición', desde: '2026-12-10' }]);
    expect(r.pagoPendiente).toEqual({ id: 812, concepto: 'anual' });
  });

  test('un jinete exento no paga: opciones vacío y el motivo', () => {
    const r = mapOpcionesPago({ jinete: { id: 7 }, exento: 'socio', opciones: [] });
    expect(r.exento).toBe('socio');
    expect(r.opciones).toEqual([]);
  });

  test('sin pendiente ni vigencia no se inventan objetos vacíos', () => {
    const r = mapOpcionesPago({ jinete: { id: 7 } });
    expect(r.pagoPendiente).toBeNull();
    expect(r.vigenteHasta).toBeNull();
    expect(r.exento).toBeNull();
    expect(r.opciones).toEqual([]);
  });
});

describe('crearPago', () => {
  test('anual y semestral van sin evento', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 812 }));
    await crearPago({ jinete: 123, concepto: 'anual' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ jinete: 123, concepto: 'anual' });
  });

  test('evento lleva su id, como entero', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 813 }));
    await crearPago({ jinete: '123', concepto: 'evento', evento: '3260' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ jinete: 123, concepto: 'evento', evento: 3260 });
  });

  test('nunca manda un monto: el precio lo pone el servidor', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 814 }));
    await crearPago({ jinete: 123, concepto: 'anual', monto: 1 });
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.monto).toBeUndefined();
    expect(Object.keys(body).sort()).toEqual(['concepto', 'jinete']);
  });

  test('mapPagoCreado saca el id y el checkout', () => {
    expect(mapPagoCreado({
      id: 812, estado: 'pendiente', concepto: 'anual', monto: 45000,
      vigente_hasta: '2027-12-01', checkout_url: 'https://mp/checkout?pref_id=1',
    })).toEqual({
      id: 812, estado: 'pendiente', concepto: 'anual', monto: 45000,
      vigenteHasta: '2027-12-01', checkoutUrl: 'https://mp/checkout?pref_id=1',
    });
  });
});

describe('mapPago', () => {
  test('un pago por evento trae el evento y no trae vigencia', () => {
    const p = mapPago({
      id: 812, estado: 'acreditado', concepto: 'evento', monto: 15000,
      jinete: { id: 123, nombre: 'Juan', apellido: 'Pérez' },
      evento: { id: 3260, denominacion: 'Exposición' },
      vigente_hasta: null, fecha: '2026-12-01 10:15:00', fecha_acreditacion: '2026-12-01 10:16:30',
    });
    expect(p.estado).toBe('acreditado');
    expect(p.evento).toEqual({ id: 3260, denominacion: 'Exposición' });
    expect(p.vigenteHasta).toBeNull();
    expect(p.fechaAcreditacion).toBe('2026-12-01 10:16:30');
  });

  test('sin evento queda null y no un objeto con nulls', () => {
    expect(mapPago({ id: 1, estado: 'pendiente', evento: null }).evento).toBeNull();
    expect(mapPago({ id: 1, estado: 'pendiente' }).jinete).toBeNull();
  });
});

describe('los errores que traen un dato además del code', () => {
  test('409 jinete_exento conserva el `exento`', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(errJson(409, { code: 'jinete_exento', exento: 'bonificado' }));
    await expect(crearPago({ jinete: 7, concepto: 'anual' })).rejects.toMatchObject({
      code: 'jinete_exento', exento: 'bonificado',
    });
  });

  test('409 pago_no_pendiente conserva el `id` del pago a consultar', async () => {
    // Sin el id la app no puede seguir la instrucción del contrato (consultar
    // GET /pagos/{id}) y el socio queda sin saber si pagó.
    conSesion();
    fetch.mockResolvedValueOnce(errJson(409, { code: 'pago_no_pendiente', id: 812 }));
    await expect(crearPago({ jinete: 7, concepto: 'anual' })).rejects.toMatchObject({
      code: 'pago_no_pendiente', id: 812,
    });
  });
});

describe('esperarAcreditacion', () => {
  const dormir = () => Promise.resolve();

  test('corta en cuanto el pago deja de estar pendiente', async () => {
    conSesion();
    fetch
      .mockResolvedValueOnce(okJson({ id: 812, estado: 'pendiente' }))
      .mockResolvedValueOnce(okJson({ id: 812, estado: 'pendiente' }))
      .mockResolvedValueOnce(okJson({ id: 812, estado: 'acreditado', monto: 45000 }));
    const p = await esperarAcreditacion(812, { intentos: 5, dormir });
    expect(p.estado).toBe('acreditado');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test('un pago anulado también corta: no se sigue esperando', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 812, estado: 'anulado' }));
    const p = await esperarAcreditacion(812, { intentos: 4, dormir });
    expect(p.estado).toBe('anulado');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('si se agotan los intentos devuelve el último, pendiente, sin tirar', async () => {
    // Que siga pendiente es un resultado válido: un pago rechazado en MP queda
    // pendiente y se puede reintentar en el checkout.
    conSesion();
    fetch.mockResolvedValue(okJson({ id: 812, estado: 'pendiente' }));
    const p = await esperarAcreditacion(812, { intentos: 3, dormir });
    expect(p.estado).toBe('pendiente');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test('un fallo en el medio no aborta la espera', async () => {
    conSesion();
    fetch
      .mockRejectedValueOnce(new Error('Sin conexión'))
      .mockResolvedValueOnce(okJson({ id: 812, estado: 'acreditado' }));
    const p = await esperarAcreditacion(812, { intentos: 3, dormir });
    expect(p.estado).toBe('acreditado');
  });

  test('si nunca pudo leer, propaga el error', async () => {
    conSesion();
    fetch.mockRejectedValue(new Error('Sin conexión'));
    await expect(esperarAcreditacion(812, { intentos: 2, dormir })).rejects.toThrow('Sin conexión');
  });
});

describe('jinetesNoVigentes', () => {
  test('va por POST y lo buscado no queda en la URL', async () => {
    // Igual que el buscar por documento: la URL completa queda en el log de
    // accesos del servidor.
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] }));
    await jinetesNoVigentes({ apellido: 'gom' });
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/pagos/jinetes/no-vigentes`);
    expect(url).not.toContain('gom');
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer acc1');
  });

  test('sin filtro el body va vacío: un null sería un 400', async () => {
    // El backend valida el tipo de cada clave que llegue, así que «sin filtro»
    // es no mandar la clave, no mandarla en null.
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] }));
    await jinetesNoVigentes({ apellido: '', nombre: '   ', pagina: 1 });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ pagina: 1 });
  });

  test('recorta los blancos y manda la página como entero', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 2, por_pagina: 20, total: 0, jinetes: [] }));
    await jinetesNoVigentes({ apellido: '  gom ', nombre: 'ana', pagina: '2' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ apellido: 'gom', nombre: 'ana', pagina: 2 });
  });

  test('mapJinetesNoVigentes separa la página del total del padrón', async () => {
    const r = mapJinetesNoVigentes({
      pagina: 1, por_pagina: 20, total: 3862,
      jinetes: [
        { id: 123, nombre: 'Juan', apellido: 'Gómez', vigente_hasta: '2025-03-10' },
        { id: 124, nombre: 'Ana', apellido: 'López', vigente_hasta: null },
      ],
    });
    expect(r.total).toBe(3862);
    expect(r.porPagina).toBe(20);
    expect(r.jinetes).toHaveLength(2);
    // El vencimiento ya pasó, o nunca pagó: en esta lista nunca es futuro.
    expect(r.jinetes[0].vigenteHasta).toBe('2025-03-10');
    expect(r.jinetes[1].vigenteHasta).toBeNull();
  });

  test('una página de más allá del final no es un error: lista vacía con su total', () => {
    const r = mapJinetesNoVigentes({ pagina: 900, por_pagina: 20, total: 3862, jinetes: [] });
    expect(r.jinetes).toEqual([]);
    expect(r.total).toBe(3862);
  });

  test('una respuesta sin jinetes no explota', () => {
    expect(mapJinetesNoVigentes({}).jinetes).toEqual([]);
    expect(mapJinetesNoVigentes(null).total).toBe(0);
  });
});

describe('jinetesVigentes', () => {
  test('va por POST a su propia ruta y lo buscado no queda en la URL', async () => {
    // La misma regla que la de no vigentes: la URL completa queda en el log de
    // accesos del servidor.
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] }));
    await jinetesVigentes({ apellido: 'gom' });
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/pagos/jinetes/vigentes`);
    expect(url).not.toContain('gom');
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer acc1');
  });

  test('sin filtro el body va vacío: un null sería un 400', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] }));
    await jinetesVigentes({ apellido: '', nombre: '   ' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({});
  });

  test('recorta los blancos y manda la página como entero', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 2, por_pagina: 20, total: 0, jinetes: [] }));
    await jinetesVigentes({ apellido: '  gom ', nombre: 'ana', pagina: '2' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ apellido: 'gom', nombre: 'ana', pagina: 2 });
  });

  test('mapJinetesVigentes NO inventa un vencimiento: la API no lo da acá', () => {
    // Esta lista trae sólo id, nombre y apellido — la web tampoco muestra la
    // fecha (tiene la columna comentada). Que falte es el contrato, no un bug.
    const r = mapJinetesVigentes({
      pagina: 1, por_pagina: 20, total: 2262,
      jinetes: [{ id: 11250, nombre: 'Emiliano', apellido: 'Fernández' }],
    });
    expect(r.total).toBe(2262);
    expect(r.porPagina).toBe(20);
    expect(r.jinetes[0]).toEqual({ id: 11250, nombre: 'Emiliano', apellido: 'Fernández' });
    expect(r.jinetes[0]).not.toHaveProperty('vigenteHasta');
  });

  test('una respuesta vacía no explota', () => {
    expect(mapJinetesVigentes({})).toEqual({ pagina: 1, porPagina: 0, total: 0, jinetes: [] });
  });
});

describe('fetchPagos', () => {
  test('es un GET y la página viaja como query', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 2, por_pagina: 20, total: 40, pagos: [] }));
    await fetchPagos({ pagina: 2 });
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/pagos?pagina=2`);
    expect(opts.headers.Authorization).toBe('Bearer acc1');
  });

  test('sin página no agrega query: la 1 es el default del servidor', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ pagina: 1, por_pagina: 20, total: 0, pagos: [] }));
    await fetchPagos();
    expect(fetch.mock.calls[0][0]).toBe(`${API_BASE}/pagos`);
  });

  test('mapPagos lee cada fila con el mismo mapper que el detalle', () => {
    // La fila de la lista y `GET /pagos/{id}` tienen el mismo shape, así que la
    // pantalla puede abrir el detalle con lo que ya tiene y refrescarlo después.
    const r = mapPagos({
      pagina: 1, por_pagina: 20, total: 15,
      pagos: [{
        id: 29814, fecha: '2026-12-02 13:29:58', estado: 'acreditado', concepto: 'semestral',
        forma_pago: 'mercado_pago', monto: 10000,
        jinete: { id: 9061104, nombre: 'QA', apellido: 'CDEV' },
        evento: null, vigente_hasta: '2027-06-02', operacion_mp: '191801249657',
      }],
    });
    expect(r.total).toBe(15);
    expect(r.pagos[0].id).toBe(29814);
    expect(r.pagos[0].estado).toBe('acreditado');
    expect(r.pagos[0].monto).toBe(10000);
    expect(r.pagos[0].jinete).toEqual({ id: 9061104, nombre: 'QA', apellido: 'CDEV' });
  });

  test('una respuesta vacía no explota', () => {
    expect(mapPagos({})).toEqual({ pagina: 1, porPagina: 0, total: 0, pagos: [] });
  });
});

describe('mapPago: la forma de pago y la operación', () => {
  test('los trae cuando están', () => {
    const p = mapPago({ id: 1, estado: 'acreditado', forma_pago: 'mercado_pago', operacion_mp: 191801249657 });
    expect(p.formaPago).toBe('mercado_pago');
    // Entero en el JSON, string en la app: es un número de referencia que se
    // muestra y se copia, no uno con el que se hagan cuentas.
    expect(p.operacionMp).toBe('191801249657');
  });

  test('un pago sin acreditar todavía no tiene operación', () => {
    const p = mapPago({ id: 1, estado: 'pendiente', forma_pago: 'mercado_pago', operacion_mp: null });
    expect(p.operacionMp).toBeNull();
  });
});
