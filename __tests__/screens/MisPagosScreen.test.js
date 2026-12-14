import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

jest.mock('../../src/api', () => {
  const session = jest.requireActual('../../src/api/session');
  const pagos = jest.requireActual('../../src/api/pagos');
  return {
    ...session,
    login: jest.fn(), logout: jest.fn(), cambiarClave: jest.fn(), fetchPerfil: jest.fn(),
    mapPerfil: jest.requireActual('../../src/api/perfil').mapPerfil,
    OLVIDO_CLAVE_URL: 'https://x',
    fetchPagos: jest.fn(),
    fetchPago: jest.fn(),
    mapPagos: pagos.mapPagos,
    mapPago: pagos.mapPago,
  };
});

const api = require('../../src/api');
const { ApiError } = require('../../src/api/client');
const SecureStore = require('expo-secure-store');
const MisPagosScreen = require('../../src/screens/MisPagosScreen').default;
const { fechaHora } = require('../../src/screens/MisPagosScreen');
const { AuthProvider } = require('../../src/AuthContext');
const { MenuProvider } = require('../../src/MenuContext');
const { T } = require('../helpers');

const SESION = { accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3, usuarioId: 1234 };

const ACREDITADO = {
  id: 29814, fecha: '2026-12-02 13:29:58', estado: 'acreditado', concepto: 'semestral',
  forma_pago: 'mercado_pago', monto: 10000,
  jinete: { id: 9061104, nombre: 'QA', apellido: 'Deuda Pago' },
  evento: null, vigente_hasta: '2027-06-02', fecha_acreditacion: '2026-12-02 13:47:00',
  operacion_mp: '191801249657',
};

const PENDIENTE = {
  id: 29813, fecha: '2026-12-02 13:27:56', estado: 'pendiente', concepto: 'evento',
  forma_pago: 'mercado_pago', monto: 55000,
  jinete: { id: 11250, nombre: 'Emiliano', apellido: 'Fernández' },
  evento: { id: 2130, denominacion: 'EXPO FICCC 2023' },
  vigente_hasta: null, fecha_acreditacion: null, operacion_mp: null,
};

const LISTA = { pagina: 1, por_pagina: 2, total: 3, pagos: [ACREDITADO, PENDIENTE] };

const renderPantalla = (props = {}) => render(
  <AuthProvider>
    <MenuProvider>
      <MisPagosScreen t={T} topInset={0} onBack={jest.fn()} {...props} />
    </MenuProvider>
  </AuthProvider>,
);

async function renderLogueada(props = {}) {
  await SecureStore.setItemAsync('auth.sesion', JSON.stringify(SESION));
  return renderPantalla(props);
}

beforeEach(() => {
  jest.clearAllMocks();
  SecureStore.deleteItemAsync('auth.sesion');
  api.fetchPagos.mockResolvedValue(LISTA);
  api.fetchPago.mockResolvedValue(ACREDITADO);
});

describe('fechaHora', () => {
  test('la fecha de la API viene con hora y se muestra con hora', () => {
    // `formatDate` sólo entiende la fecha sola y devolvería el string crudo.
    expect(fechaHora('2026-12-02 13:29:58')).toBe('02/12/2026 13:29');
    expect(fechaHora('2026-12-02T13:29:58')).toBe('02/12/2026 13:29');
  });

  test('una fecha sin hora no se rompe, y lo vacío no dice nada', () => {
    expect(fechaHora('2026-12-02')).toBe('02/12/2026');
    expect(fechaHora(null)).toBe('');
  });
});

describe('la lista', () => {
  test('muestra cada pago con su jinete, concepto, monto y estado', async () => {
    const r = await renderLogueada();
    expect(await r.findByText('Deuda Pago, QA')).toBeTruthy();
    expect(r.getByText('Fernández, Emiliano')).toBeTruthy();
    expect(r.getByText('$ 10.000')).toBeTruthy();
    expect(r.getByText('$ 55.000')).toBeTruthy();
    expect(r.getByText('Acreditado')).toBeTruthy();
    expect(r.getByText('Pendiente')).toBeTruthy();
    expect(r.getByText(/Cuota semestral · 02\/12\/2026 13:29/)).toBeTruthy();
  });

  test('aclara que son los pagos de la cuenta, no los de un jinete', async () => {
    const r = await renderLogueada();
    expect(await r.findByText(/pagaste con esta cuenta/)).toBeTruthy();
  });

  test('sin pagos lo dice en vez de quedar en blanco', async () => {
    api.fetchPagos.mockResolvedValue({ pagina: 1, por_pagina: 20, total: 0, pagos: [] });
    const r = await renderLogueada();
    expect(await r.findByText('Todavía no hiciste ningún pago con esta cuenta.')).toBeTruthy();
  });

  test('la página siguiente se suma a lo que ya se vio', async () => {
    const r = await renderLogueada();
    await r.findByText('Deuda Pago, QA');
    api.fetchPagos.mockResolvedValue({
      pagina: 2, por_pagina: 2, total: 3,
      pagos: [{ ...ACREDITADO, id: 29810, monto: 20000, jinete: { id: 10685, nombre: 'Víctor', apellido: 'Urrutia' } }],
    });
    fireEvent.press(r.getByLabelText('Ver más pagos'));
    expect(await r.findByText('Urrutia, Víctor')).toBeTruthy();
    expect(r.getByText('$ 55.000')).toBeTruthy();
    expect(api.fetchPagos).toHaveBeenLastCalledWith({ pagina: 2 });
  });
});

describe('el detalle', () => {
  test('abre con lo de la lista y lo refresca con GET /pagos/{id}', async () => {
    // Entre que se cargó la lista y se tocó la fila, el webhook puede haber
    // acreditado: el detalle es la lectura fresca.
    api.fetchPago.mockResolvedValue({ ...PENDIENTE, estado: 'acreditado', fecha_acreditacion: '2026-12-02 13:40:00', operacion_mp: '999' });
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Ver el pago de Fernández, Emiliano'));
    await waitFor(() => expect(api.fetchPago).toHaveBeenCalledWith(29813));
    expect(await r.findByText('Acreditado')).toBeTruthy();
  });

  test('muestra la operación de Mercado Pago, que es lo que se reclama', async () => {
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Ver el pago de Deuda Pago, QA'));
    expect(await r.findByText('191801249657')).toBeTruthy();
    expect(r.getByText('Mercado Pago')).toBeTruthy();
    expect(r.getByText('Acreditado el')).toBeTruthy();
  });

  test('un pago por evento muestra el evento y no una cuota paga hasta', async () => {
    api.fetchPago.mockResolvedValue(PENDIENTE);
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Ver el pago de Fernández, Emiliano'));
    expect(await r.findByText('EXPO FICCC 2023')).toBeTruthy();
    expect(r.queryByText('Cuota paga hasta')).toBeNull();
  });

  test('pendiente se explica y no se pinta como un fracaso', async () => {
    // Acredita el webhook, no la vuelta del navegador, y un rechazado también
    // queda pendiente porque en el checkout se puede reintentar.
    api.fetchPago.mockResolvedValue(PENDIENTE);
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Ver el pago de Fernández, Emiliano'));
    expect(await r.findByText(/hasta que Mercado Pago avisa que se acreditó/)).toBeTruthy();
    expect(r.queryByText(/falló|fallido|rechazado/i)).toBeNull();
  });

  test('si el refresco falla se queda con lo que ya sabía y lo dice', async () => {
    api.fetchPago.mockRejectedValue(new ApiError(503, { code: 'base_no_disponible' }));
    const r = await renderLogueada();
    fireEvent.press(await r.findByLabelText('Ver el pago de Deuda Pago, QA'));
    expect(await r.findByText(/esto es lo último que se sabía/)).toBeTruthy();
    expect(r.getByText('Acreditado')).toBeTruthy();
  });

  test('volver desde el detalle vuelve a la lista, no cierra la sección', async () => {
    const onBack = jest.fn();
    const r = await renderLogueada({ onBack });
    fireEvent.press(await r.findByLabelText('Ver el pago de Deuda Pago, QA'));
    await r.findByText('191801249657');
    fireEvent.press(r.getByLabelText('Volver'));
    expect(onBack).not.toHaveBeenCalled();
    expect(await r.findByText('3 pagos')).toBeTruthy();
  });
});

describe('los bordes', () => {
  test('sin sesión no pide nada y ofrece entrar', async () => {
    const r = renderPantalla();
    expect(await r.findByText('Ingresar')).toBeTruthy();
    expect(api.fetchPagos).not.toHaveBeenCalled();
  });

  test('un error deja probar de nuevo', async () => {
    api.fetchPagos.mockRejectedValue(new ApiError(503, { code: 'base_no_disponible' }));
    const r = await renderLogueada();
    const reintentar = await r.findByText('Probar de nuevo');
    api.fetchPagos.mockResolvedValue(LISTA);
    fireEvent.press(reintentar);
    expect(await r.findByText('Deuda Pago, QA')).toBeTruthy();
  });
});
