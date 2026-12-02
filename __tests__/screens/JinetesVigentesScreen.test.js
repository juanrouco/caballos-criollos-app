import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

// Igual que en las otras pantallas con sesión: se mockea sólo la red y se deja
// el mapper de verdad, así el test ejercita el shape real del contrato.
jest.mock('../../src/api', () => {
  const session = jest.requireActual('../../src/api/session');
  const pagos = jest.requireActual('../../src/api/pagos');
  return {
    ...session,
    login: jest.fn(), logout: jest.fn(), cambiarClave: jest.fn(), fetchPerfil: jest.fn(),
    mapPerfil: jest.requireActual('../../src/api/perfil').mapPerfil,
    OLVIDO_CLAVE_URL: 'https://x',
    jinetesVigentes: jest.fn(),
    mapJinetesVigentes: pagos.mapJinetesVigentes,
  };
});

const api = require('../../src/api');
const { ApiError } = require('../../src/api/client');
const SecureStore = require('expo-secure-store');
const JinetesVigentesScreen = require('../../src/screens/JinetesVigentesScreen').default;
const { AuthProvider } = require('../../src/AuthContext');
const { MenuProvider } = require('../../src/MenuContext');
const { T } = require('../helpers');

const SESION = { accessToken: 'acc1', refreshToken: 'ref1', expiresAt: Date.now() + 3600e3, usuarioId: 1234 };

// Paginada como la de no vigentes: `total` es el padrón entero y `jinetes` es
// sólo la página pedida.
const PAGINA1 = {
  pagina: 1,
  por_pagina: 2,
  total: 3,
  jinetes: [
    { id: 11, nombre: 'Ana', apellido: 'Gómez' },
    { id: 12, nombre: 'Juan', apellido: 'López' },
  ],
};

const PAGINA2 = {
  pagina: 2, por_pagina: 2, total: 3,
  jinetes: [{ id: 13, nombre: 'Luis', apellido: 'Pérez' }],
};

const renderPantalla = (props = {}) => render(
  <AuthProvider>
    <MenuProvider>
      <JinetesVigentesScreen t={T} topInset={0} onBack={jest.fn()} {...props} />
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
  api.jinetesVigentes.mockResolvedValue(PAGINA1);
});

describe('la lista', () => {
  test('muestra los jinetes al día, apellido primero como la web', async () => {
    const r = await renderLogueada();
    expect(await r.findByText('Gómez, Ana')).toBeTruthy();
    expect(r.getByText('López, Juan')).toBeTruthy();
  });

  test('dice que es el padrón entero y cuántos son', async () => {
    // El expositor podría leer la lista como «mis jinetes»: no lo es, ni acá ni
    // en la web, y el total lo deja claro.
    const r = await renderLogueada();
    expect(await r.findByText('3 jinetes con la cuota al día')).toBeTruthy();
  });

  test('las filas NO son tocables: acá no se paga nada', async () => {
    // Es la diferencia con la lista de no vigentes, donde cada fila es el
    // botón «Realizar Pago». Un jinete al día no tiene nada que hacer acá.
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    expect(r.queryByText('Realizar Pago')).toBeNull();
    expect(r.queryByLabelText(/Realizar Pago de/)).toBeNull();
  });

  test('no inventa un vencimiento que la API no manda', async () => {
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    expect(r.queryByText(/Venció/)).toBeNull();
    expect(r.queryByText(/Vigente hasta/i)).toBeNull();
  });
});

describe('el filtro', () => {
  test('se manda al tocar Buscar, no a cada letra', async () => {
    // Son miles de jinetes: un POST por tecla sería inaceptable.
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    api.jinetesVigentes.mockClear();

    fireEvent.changeText(r.getByLabelText('Apellido'), 'gom');
    expect(api.jinetesVigentes).not.toHaveBeenCalled();

    fireEvent.press(r.getByText('Buscar'));
    await waitFor(() => expect(api.jinetesVigentes).toHaveBeenCalledWith({ apellido: 'gom', nombre: '', pagina: 1 }));
  });

  test('un filtro sin resultados lo dice distinto que el padrón vacío', async () => {
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    api.jinetesVigentes.mockResolvedValue({ pagina: 1, por_pagina: 20, total: 0, jinetes: [] });
    fireEvent.changeText(r.getByLabelText('Apellido'), 'zzz');
    fireEvent.press(r.getByText('Buscar'));
    expect(await r.findByText('Ningún jinete al día coincide con eso.')).toBeTruthy();
  });

  test('volver a buscar lo mismo recarga igual', async () => {
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    api.jinetesVigentes.mockClear();
    fireEvent.press(r.getByText('Buscar'));
    await waitFor(() => expect(api.jinetesVigentes).toHaveBeenCalledTimes(1));
    fireEvent.press(r.getByText('Buscar'));
    await waitFor(() => expect(api.jinetesVigentes).toHaveBeenCalledTimes(2));
  });
});

describe('las páginas', () => {
  test('la siguiente se suma a lo que ya se vio y no lo reemplaza', async () => {
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    api.jinetesVigentes.mockResolvedValue(PAGINA2);

    fireEvent.press(r.getByLabelText('Ver más jinetes'));
    expect(await r.findByText('Pérez, Luis')).toBeTruthy();
    expect(r.getByText('Gómez, Ana')).toBeTruthy();
    expect(api.jinetesVigentes).toHaveBeenLastCalledWith({ apellido: '', nombre: '', pagina: 2 });
  });

  test('con todo a la vista ya no ofrece más', async () => {
    api.jinetesVigentes.mockResolvedValue({
      pagina: 1, por_pagina: 20, total: 1, jinetes: [{ id: 11, nombre: 'Ana', apellido: 'Gómez' }],
    });
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    expect(r.queryByLabelText('Ver más jinetes')).toBeNull();
  });
});

describe('los bordes', () => {
  test('sin sesión no pide nada y ofrece entrar', async () => {
    const r = renderPantalla();
    expect(await r.findByText('Ingresar')).toBeTruthy();
    expect(api.jinetesVigentes).not.toHaveBeenCalled();
  });

  test('un error deja probar de nuevo', async () => {
    api.jinetesVigentes.mockRejectedValue(new ApiError(503, { code: 'base_no_disponible' }));
    const r = await renderLogueada();
    const reintentar = await r.findByText('Probar de nuevo');
    api.jinetesVigentes.mockResolvedValue(PAGINA1);
    fireEvent.press(reintentar);
    expect(await r.findByText('Gómez, Ana')).toBeTruthy();
  });

  test('un error pidiendo otra página no borra lo que ya se vio', async () => {
    const r = await renderLogueada();
    await r.findByText('Gómez, Ana');
    api.jinetesVigentes.mockRejectedValue(new ApiError(503, { code: 'base_no_disponible' }));
    fireEvent.press(r.getByLabelText('Ver más jinetes'));
    await waitFor(() => expect(api.jinetesVigentes).toHaveBeenCalledTimes(2));
    expect(r.getByText('Gómez, Ana')).toBeTruthy();
  });
});
