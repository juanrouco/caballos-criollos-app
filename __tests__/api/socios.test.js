import { buscarSocios, mapBusquedaSocios, valeBuscar, MAX_TEXTO } from '../../src/api/socios';
import { API_BASE } from '../../src/api/client';
import { setSession, clearSession } from '../../src/api/session';

const okJson = (body) => ({ ok: true, json: async () => body });
const conSesion = () => setSession({ accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3 });

// Shape de POST /socios/buscar (docs/README.md §`POST /socios/buscar`).
const RESPUESTA = {
  sugeridos: [{ id: 1234, numero: '4321', nombre: 'PEREZ JUAN' }],
  elegido: 1234,
  resultados: [
    { id: 1234, numero: '4321', nombre: 'PEREZ JUAN' },
    { id: 1290, numero: '5011', nombre: 'PEREZ MARIA' },
  ],
};

beforeEach(() => { global.fetch = jest.fn(); clearSession(); });
afterEach(() => { delete global.fetch; clearSession(); });

describe('buscarSocios', () => {
  test('es un POST protegido con el texto en el cuerpo', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson(RESPUESTA));
    await buscarSocios('perez');
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/socios/buscar`);
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer acc1');
    expect(JSON.parse(opts.body)).toEqual({ texto: 'perez' });
  });

  test('el texto se corta en el tope del contrato: más largo es un 400', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson(RESPUESTA));
    await buscarSocios('a'.repeat(200));
    expect(JSON.parse(fetch.mock.calls[0][1].body).texto).toHaveLength(MAX_TEXTO);
  });

  test('el texto vacío igual sale: es el llamado que trae los sugeridos', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson(RESPUESTA));
    await buscarSocios('');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ texto: '' });
  });
});

describe('valeBuscar', () => {
  // Cada llamado gasta cupo de la cuenta (60 cada 10 minutos, compartidas con
  // la web), así que el que el servidor no va a responder no se manda.
  test('con menos de 3 letras el servidor no busca, así que no se sale', () => {
    expect(valeBuscar('pe')).toBe(false);
    expect(valeBuscar('a')).toBe(false);
    expect(valeBuscar('per')).toBe(true);
    expect(valeBuscar('  per  ')).toBe(true);
  });

  test('los dígitos solos son un número de socio: valen desde el primero', () => {
    expect(valeBuscar('4')).toBe(true);
    expect(valeBuscar('43')).toBe(true);
    expect(valeBuscar('4321')).toBe(true);
  });

  test('el vacío vale: es el de los sugeridos', () => {
    expect(valeBuscar('')).toBe(true);
    expect(valeBuscar(null)).toBe(true);
  });
});

describe('mapBusquedaSocios', () => {
  test('deja sugeridos, elegido y resultados como los consume la pantalla', () => {
    const b = mapBusquedaSocios(RESPUESTA);
    expect(b.sugeridos).toEqual([{ id: 1234, numero: '4321', nombre: 'PEREZ JUAN' }]);
    expect(b.elegido).toBe(1234);
    expect(b.resultados).toHaveLength(2);
  });

  test('sin elegido queda null: con ninguno o con varios elige el usuario', () => {
    expect(mapBusquedaSocios({ ...RESPUESTA, elegido: null }).elegido).toBeNull();
    expect(mapBusquedaSocios({}).elegido).toBeNull();
  });

  test('una respuesta vacía o rara no explota', () => {
    expect(mapBusquedaSocios(null)).toEqual({ sugeridos: [], elegido: null, resultados: [] });
    expect(mapBusquedaSocios({ resultados: 'nada' }).resultados).toEqual([]);
  });

  test('el número viaja como string: lo que se manda al alta es el id', () => {
    // Un número de socio puede estar repetido en el padrón, el id no.
    const b = mapBusquedaSocios({ resultados: [{ id: 7, numero: 4321, nombre: 'X' }] });
    expect(b.resultados[0]).toEqual({ id: 7, numero: '4321', nombre: 'X' });
  });
});
