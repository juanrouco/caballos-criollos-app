import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

jest.mock('../../src/api', () => {
  const session = jest.requireActual('../../src/api/session');
  const bonif = jest.requireActual('../../src/api/bonificaciones');
  return {
    ...session,
    login: jest.fn(), logout: jest.fn(), cambiarClave: jest.fn(), fetchPerfil: jest.fn(),
    mapPerfil: jest.requireActual('../../src/api/perfil').mapPerfil,
    OLVIDO_CLAVE_URL: 'https://x',
    fetchBonificaciones: jest.fn(),
    mapBonificaciones: bonif.mapBonificaciones,
  };
});

const api = require('../../src/api');
const { ApiError } = require('../../src/api/client');
const SecureStore = require('expo-secure-store');
const session = require('../../src/api/session');
const MisBonificacionesScreen = require('../../src/screens/MisBonificacionesScreen').default;
const { textoCupo } = require('../../src/screens/MisBonificacionesScreen');
const { AuthProvider } = require('../../src/AuthContext');
const { MenuProvider } = require('../../src/MenuContext');
const { T } = require('../helpers');

const SESION = { accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3, usuarioId: 1234 };

// Shape de GET /perfil/bonificaciones (docs/README.md).
const DATOS = {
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

const renderPantalla = () => render(
  <AuthProvider>
    <MenuProvider>
      <MisBonificacionesScreen t={T} topInset={0} onBack={jest.fn()} />
    </MenuProvider>
  </AuthProvider>,
);

async function renderLogueada() {
  await SecureStore.setItemAsync('auth.sesion', JSON.stringify(SESION));
  return renderPantalla();
}

beforeEach(() => {
  session.clearSession();
  SecureStore.__reset();
  api.fetchBonificaciones.mockReset();
  api.fetchBonificaciones.mockResolvedValue(DATOS);
});

describe('textoCupo', () => {
  test('los menores no son un número: es sin límite o no admite', () => {
    expect(textoCupo({ mayoresUsados: 1, mayoresTotal: 2, menores: 'sin_limite' }))
      .toBe('Mayores: 1 de 2 · menores de 18: sin límite');
    expect(textoCupo({ mayoresUsados: 0, mayoresTotal: 0, menores: 'no_admite' }))
      .toBe('Mayores: 0 de 0 · no admite menores');
  });
});

describe('MisBonificacionesScreen', () => {
  test('sin sesión no consulta: las bonificaciones son las de la cuenta', async () => {
    const r = renderPantalla();
    await r.findByText(/hay que entrar para verlas/i);
    expect(api.fetchBonificaciones).not.toHaveBeenCalled();
  });

  test('muestra el socio con su categoría, su cupo y a quién bonifica', async () => {
    const r = await renderLogueada();
    await r.findByText('PEREZ JUAN');
    expect(r.getByText('Socio N° 1234 · ACTIVO')).toBeTruthy();
    expect(r.getByText('Mayores: 1 de 2 · menores de 18: sin límite')).toBeTruthy();
    expect(r.getByText('PEREZ, TOMAS')).toBeTruthy();
    expect(r.getByText('Hijo / hija · 15 años · desde el 20/12/2026')).toBeTruthy();
  });

  test('el pedido rechazado muestra el motivo que escribió la ACCC', async () => {
    const r = await renderLogueada();
    await r.findByText('GOMEZ, LUIS');
    expect(r.getByText('Rechazado')).toBeTruthy();
    expect(r.getByText('Motivo: cupo lleno')).toBeTruthy();
    expect(r.getByText('Resuelto el 22/12/2026')).toBeTruthy();
  });

  test('bonificado y dado de baja no se muestra como un rechazo', async () => {
    api.fetchBonificaciones.mockResolvedValueOnce({
      socios: [],
      pedidos: [{
        jinete: { id: 1, apellido: 'GOMEZ', nombre: 'LUIS' }, socio: null,
        vinculo: 'hijo', estado: 'bonificado', vigente: false, fecha_alta: '2026-12-01',
      }],
    });
    const r = await renderLogueada();
    await r.findByText('Bonificado');
    expect(r.getByText('La bonificación se dio de baja.')).toBeTruthy();
    expect(r.queryByText('Rechazado')).toBeNull();
  });

  test('un pedido sin socio lo dice: lo elige la ACCC, no es un error', async () => {
    api.fetchBonificaciones.mockResolvedValueOnce({
      socios: [],
      pedidos: [{ jinete: { id: 1, apellido: 'GOMEZ', nombre: 'LUIS' }, socio: null, estado: 'pendiente' }],
    });
    const r = await renderLogueada();
    await r.findByText(/Sin socio: lo elige la ACCC/);
  });

  test('sin socios en el padrón lo dice en lugar de quedar vacía', async () => {
    api.fetchBonificaciones.mockResolvedValueOnce({ socios: [], pedidos: [] });
    const r = await renderLogueada();
    await r.findByText(/no está vinculada a un socio del padrón/i);
    expect(r.getByText(/Todavía no cargaste ningún pedido/i)).toBeTruthy();
  });

  test('si el servicio no responde lo dice y deja reintentar', async () => {
    api.fetchBonificaciones.mockRejectedValueOnce(new ApiError({
      path: '/perfil/bonificaciones', status: 503, code: 'base_no_disponible',
    }));
    const r = await renderLogueada();
    await r.findByText(/No pudimos traer tus bonificaciones/i);
    expect(r.getByText('Probar de nuevo')).toBeTruthy();
  });

  test('la cuenta no habilitada ve el motivo y no un reintento', async () => {
    api.fetchBonificaciones.mockRejectedValueOnce(new ApiError({
      path: '/perfil/bonificaciones', status: 403, code: 'usuario_no_habilitado',
    }));
    const r = await renderLogueada();
    await r.findByText(/no está habilitada/i);
    await waitFor(() => expect(r.queryByText('Probar de nuevo')).toBeNull());
  });
});
