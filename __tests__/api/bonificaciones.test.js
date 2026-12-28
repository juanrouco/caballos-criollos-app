import { fetchBonificaciones, mapBonificaciones } from '../../src/api/bonificaciones';
import { API_BASE } from '../../src/api/client';
import { setSession, clearSession } from '../../src/api/session';

const okJson = (body) => ({ ok: true, json: async () => body });
const conSesion = () => setSession({ accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3 });

// Shape de GET /perfil/bonificaciones (docs/README.md §`GET /perfil/bonificaciones`).
const RESPUESTA = {
  socios: [{
    id: 12, numero: '1234', nombre: 'PEREZ JUAN', categoria: 'ACTIVO',
    cupo: { mayores_usados: 1, mayores_total: 2, menores: 'sin_limite' },
    jinetes: [{
      id: 345, apellido: 'PEREZ', nombre: 'TOMAS', vinculo: 'hijo',
      vinculo_texto: 'Hijo / hija', edad: 15, desde: '2026-12-20',
    }],
  }],
  pedidos: [{
    jinete: { id: 678, apellido: 'GOMEZ', nombre: 'LUIS' },
    socio: { id: 12, numero: '1234', nombre: 'PEREZ JUAN' },
    vinculo: 'empleado', fecha_alta: '2026-12-21', estado: 'rechazado',
    motivo: 'cupo lleno', fecha_resolucion: '2026-12-22', vigente: null,
  }],
};

beforeEach(() => { global.fetch = jest.fn(); clearSession(); });
afterEach(() => { delete global.fetch; clearSession(); });

describe('fetchBonificaciones', () => {
  test('es un GET protegido y sin parámetros: la identidad sale del token', async () => {
    conSesion();
    fetch.mockResolvedValueOnce(okJson(RESPUESTA));
    await fetchBonificaciones();
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/perfil/bonificaciones`);
    expect(url).not.toContain('?');
    expect(opts.headers.Authorization).toBe('Bearer acc1');
  });
});

describe('mapBonificaciones', () => {
  test('arma el socio con su cupo y sus jinetes', () => {
    const b = mapBonificaciones(RESPUESTA);
    expect(b.socios[0]).toMatchObject({ id: 12, numero: '1234', nombre: 'PEREZ JUAN', categoria: 'ACTIVO' });
    expect(b.socios[0].cupo).toEqual({ mayoresUsados: 1, mayoresTotal: 2, menores: 'sin_limite' });
    expect(b.socios[0].jinetes[0]).toEqual({
      id: 345, apellido: 'PEREZ', nombre: 'TOMAS', vinculo: 'hijo',
      vinculoTexto: 'Hijo / hija', edad: 15, desde: '2026-12-20',
    });
  });

  test('`menores` no es un número: es sin límite o no admite', () => {
    const b = mapBonificaciones({
      socios: [{ id: 1, cupo: { mayores_usados: 0, mayores_total: 0, menores: 'no_admite' } }],
    });
    expect(b.socios[0].cupo).toEqual({ mayoresUsados: 0, mayoresTotal: 0, menores: 'no_admite' });
    // Lo que no es `sin_limite` es `no_admite`: no se inventa un tercer caso.
    expect(mapBonificaciones({ socios: [{ id: 1 }] }).socios[0].cupo.menores).toBe('no_admite');
  });

  test('el pedido conserva estado, motivo y vigencia tal como vienen', () => {
    const p = mapBonificaciones(RESPUESTA).pedidos[0];
    expect(p).toMatchObject({
      vinculo: 'empleado', vinculoTexto: 'Empleado', fechaAlta: '2026-12-21',
      estado: 'rechazado', motivo: 'cupo lleno', fechaResolucion: '2026-12-22',
    });
    expect(p.socio).toEqual({ id: 12, numero: '1234', nombre: 'PEREZ JUAN' });
    // `vigente` sólo viene en `bonificado`; en el resto no es `false`, es nada.
    expect(p.vigente).toBeNull();
  });

  test('bonificado y dado de baja no es un rechazo: son dos datos distintos', () => {
    const p = mapBonificaciones({
      pedidos: [{ jinete: { id: 1 }, estado: 'bonificado', vigente: false }],
    }).pedidos[0];
    expect(p.estado).toBe('bonificado');
    expect(p.vigente).toBe(false);
    expect(p.motivo).toBeNull();
  });

  test('un pedido sin socio es de la app vieja, no un error', () => {
    const p = mapBonificaciones({ pedidos: [{ jinete: { id: 1 }, socio: null, estado: 'pendiente' }] }).pedidos[0];
    expect(p.socio).toBeNull();
  });

  test('una respuesta vacía no explota', () => {
    expect(mapBonificaciones(null)).toEqual({ socios: [], pedidos: [] });
    expect(mapBonificaciones({ socios: 'nada', pedidos: null })).toEqual({ socios: [], pedidos: [] });
  });
});
