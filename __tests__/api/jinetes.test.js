import {
  altaJinete, mapJineteCreado, cuitValido, parteImagen, menorDe18, VINCULOS,
} from '../../src/api/jinetes';
import { API_BASE } from '../../src/api/client';
import { setSession, clearSession } from '../../src/api/session';

const okJson = (body) => ({ ok: true, json: async () => body });
const errJson = (status, body) => ({ ok: false, status, json: async () => body });
const conSesion = () => setSession({ accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3 });

const DATOS = {
  nombre: 'Juan', apellido: 'Pérez', telefono: '1155667788', email: 'juan@ejemplo.com',
  domicilio: 'Calle 1, Pergamino', documento: '20-27234437-0', fechaNacimiento: '1980-05-12',
  dniFrente: { uri: 'file:///f.jpg', mimeType: 'image/jpeg' },
  dniDorso: { uri: 'file:///d.png', mimeType: 'image/png' },
};

// FormData en jsdom tiene get/getAll, que es con lo que se afirma acá.
const partes = () => fetch.mock.calls[0][1].body;

beforeEach(() => { global.fetch = jest.fn(); clearSession(); });
afterEach(() => { delete global.fetch; clearSession(); });

describe('cuitValido', () => {
  test('acepta CUIT reales, con o sin guiones', () => {
    expect(cuitValido('20272344370')).toBe(true);
    expect(cuitValido('20-27234437-0')).toBe(true);
    expect(cuitValido('27123456780')).toBe(true);
    expect(cuitValido('30712345671')).toBe(true);
  });

  test('rechaza el verificador cambiado', () => {
    // Un dígito verificador mal es el error más común del formulario, y es lo
    // único que distingue un CUIT de once dígitos cualquiera.
    expect(cuitValido('20272344379')).toBe(false);
    expect(cuitValido('27123456784')).toBe(false);
  });

  test('rechaza lo que no son once dígitos', () => {
    expect(cuitValido('')).toBe(false);
    expect(cuitValido('27234437')).toBe(false);      // el DNI pelado
    expect(cuitValido('202723443700')).toBe(false);
    expect(cuitValido(null)).toBe(false);
  });
});

describe('altaJinete', () => {
  test('va por multipart y sin Content-Type a mano', async () => {
    // El boundary lo pone el runtime: escribir el header deja uno vacío y el
    // servidor no encuentra ninguna parte.
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete(DATOS);
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/jinetes/alta`);
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer acc1');
    expect(opts.headers['Content-Type']).toBeUndefined();
    expect(opts.body).toBeInstanceOf(FormData);
  });

  test('el documento viaja pelado, sin guiones', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete(DATOS);
    expect(partes().get('documento')).toBe('20272344370');
  });

  test('manda los nombres de campo del contrato', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete(DATOS);
    const f = partes();
    expect(f.get('nombre')).toBe('Juan');
    expect(f.get('apellido')).toBe('Pérez');
    expect(f.get('telefono')).toBe('1155667788');
    expect(f.get('email')).toBe('juan@ejemplo.com');
    expect(f.get('domicilio')).toBe('Calle 1, Pergamino');
    // `fecha_nacimiento`, no `fecha`: el contrato lo nombra así.
    expect(f.get('fecha_nacimiento')).toBe('1980-05-12');
  });

  test('socio y bonificado van siempre, como 0 o 1', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete({ ...DATOS, socio: true });
    const f = partes();
    expect(f.get('socio')).toBe('1');
    expect(f.get('bonificado')).toBe('0');
  });

  // ── El pedido de bonificación (#434 etapa e) ────────────────────
  //
  // El contrato deja pasar el alta sin socio (la app vieja sigue en los
  // celulares), pero con uno solo de los dos campos es un 422 — y un 422 llega
  // con las dos fotos ya subidas. Así que van los dos o ninguno.
  test('con bonificado van el socio y el vínculo', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete({ ...DATOS, bonificado: true, socioId: 1234, vinculo: 'hijo' });
    const f = partes();
    expect(f.get('bonificado')).toBe('1');
    expect(f.get('socio_id')).toBe('1234');
    expect(f.get('vinculo')).toBe('hijo');
  });

  test('con uno solo de los dos no va ninguno: eso sería un 422 seguro', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete({ ...DATOS, bonificado: true, socioId: 1234 });
    expect(partes().get('socio_id')).toBeNull();
    expect(partes().get('vinculo')).toBeNull();
  });

  test('sin bonificado no viajan, aunque estén: el servidor los ignora', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete({ ...DATOS, bonificado: false, socioId: 1234, vinculo: 'conyuge' });
    expect(partes().get('socio_id')).toBeNull();
    expect(partes().get('vinculo')).toBeNull();
  });

  test('las observaciones vacías no se mandan', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete({ ...DATOS, observaciones: '   ' });
    expect(partes().get('observaciones')).toBeNull();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete({ ...DATOS, observaciones: ' zurdo ' });
    expect(fetch.mock.calls[1][1].body.get('observaciones')).toBe('zurdo');
  });

  test('las dos fotos van en el pedido', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson({ id: 1 }));
    await altaJinete(DATOS);
    const f = partes();
    expect(f.get('dni_frente')).toBeTruthy();
    expect(f.get('dni_dorso')).toBeTruthy();
  });

  test('cada foto viaja con nombre y tipo, que es lo que la hace un archivo', () => {
    // En React Native una parte de archivo es {uri, name, type}: sin `name` y
    // `type` el backend no la reconoce como archivo. (El FormData de jsdom
    // serializa el objeto, así que esto se mira en la parte, no en el form.)
    expect(parteImagen({ uri: 'file:///f.jpg', mimeType: 'image/jpeg' }, 'dni_frente'))
      .toEqual({ uri: 'file:///f.jpg', name: 'dni_frente.jpg', type: 'image/jpeg' });
    expect(parteImagen({ uri: 'file:///d.png', mimeType: 'image/png' }, 'dni_dorso'))
      .toEqual({ uri: 'file:///d.png', name: 'dni_dorso.png', type: 'image/png' });
    // Sin tipo, jpeg: es lo que devuelve el picker en iOS cuando no lo informa.
    expect(parteImagen({ uri: 'file:///x' }, 'dni_frente').type).toBe('image/jpeg');
    // Un nombre propio del picker gana sobre el nuestro.
    expect(parteImagen({ uri: 'file:///x', fileName: 'IMG_1.heic', mimeType: 'image/jpeg' }, 'dni_frente').name)
      .toBe('IMG_1.heic');
  });
});

describe('mapJineteCreado', () => {
  test('lo que decide qué sigue es `siguiente`, no la app', () => {
    expect(mapJineteCreado({ id: 45021, nombre: 'Juan', apellido: 'Pérez', validado: true, siguiente: 'pagar' }))
      .toEqual({ id: 45021, nombre: 'Juan', apellido: 'Pérez', validado: true, siguiente: 'pagar' });
    expect(mapJineteCreado({ id: 2, validado: false, siguiente: 'esperar_validacion' }).siguiente).toBe('esperar_validacion');
    expect(mapJineteCreado({ id: 3, validado: true, siguiente: 'nada' }).siguiente).toBe('nada');
  });

  test('una respuesta incompleta no explota', () => {
    expect(mapJineteCreado({})).toEqual({ id: null, nombre: null, apellido: null, validado: false, siguiente: null });
  });
});

describe('los errores del alta', () => {
  test('el 400 conserva TODOS los campos que fallaron', async () => {
    // Con las dos fotos encima, corregir de a un campo por vuelta sería caro:
    // el contrato los manda juntos y el cliente los tiene que conservar.
    conSesion();
    fetch.mockResolvedValueOnce(errJson(400, { code: 'entrada_invalida', campos: ['documento', 'email'] }));
    await expect(altaJinete(DATOS)).rejects.toMatchObject({
      code: 'entrada_invalida', campos: ['documento', 'email'],
    });
  });

  test('el 409 conserva el jinete que ya estaba, que es a dónde hay que ir', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(errJson(409, {
      code: 'jinete_existente', jinete: { id: 777, nombre: 'Juan', apellido: 'Pérez' },
    }));
    await expect(altaJinete(DATOS)).rejects.toMatchObject({
      code: 'jinete_existente', jinete: { id: 777, nombre: 'Juan', apellido: 'Pérez' },
    });
  });

  test('el 413 de la foto grande llega con su code', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(errJson(413, { code: 'imagen_muy_grande' }));
    await expect(altaJinete(DATOS)).rejects.toMatchObject({ code: 'imagen_muy_grande', status: 413 });
  });
});

describe('menorDe18', () => {
  // La edad la vuelve a sacar el servidor y es el que manda; acá se calcula
  // para no ofrecer un vínculo que el servidor va a rechazar con un 422.
  test('el día del cumpleaños número 18 ya no es menor', () => {
    expect(menorDe18('2008-12-21', '2026-12-20')).toBe(true);
    expect(menorDe18('2008-12-21', '2026-12-21')).toBe(false);
    expect(menorDe18('2008-12-21', '2026-12-22')).toBe(false);
  });

  test('el nacido un 29/02 cumple el 01/03, como el proceso diario', () => {
    expect(menorDe18('2008-02-29', '2026-02-28')).toBe(true);
    expect(menorDe18('2008-02-29', '2026-03-01')).toBe(false);
  });

  test('sin fecha, o con una fecha rara, no es menor: no se inventa una edad', () => {
    expect(menorDe18(null, '2026-12-21')).toBe(false);
    expect(menorDe18('', '2026-12-21')).toBe(false);
    expect(menorDe18('21/12/2008', '2026-12-21')).toBe(false);
  });
});

describe('VINCULOS', () => {
  test('son los cuatro del contrato, con las claves que espera el servidor', () => {
    expect(VINCULOS.map((v) => v.id)).toEqual(['padre_madre', 'conyuge', 'hijo', 'empleado']);
    expect(VINCULOS.every((v) => v.label)).toBe(true);
  });
});
