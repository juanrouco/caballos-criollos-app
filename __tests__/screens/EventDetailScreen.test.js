import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

jest.mock('../../src/api', () => {
  const actual = jest.requireActual('../../src/api/eventos');
  return {
    fetchEvento:           jest.fn(),
    fetchEventoCatalogo:   jest.fn(),
    fetchEventoResultados: jest.fn(),
    isEmptyCatalog:        actual.isEmptyCatalog,
    isEmptyResults:        actual.isEmptyResults,
    categoriaEntries:      actual.categoriaEntries,
    contarCatalogo:        actual.contarCatalogo,
    mapEvent:              actual.mapEvent,
    imgUrl:                jest.requireActual('../../src/api/images').imgUrl,
  };
});
const {
  fetchEvento, fetchEventoCatalogo, fetchEventoResultados,
} = require('../../src/api');
const EventDetailScreen = require('../../src/screens/EventDetailScreen').default;
const { filasAutoridades } = require('../../src/screens/EventDetailScreen');
const { T, navStub, routeStub } = require('../helpers');

beforeEach(() => {
  fetchEvento.mockReset();
  fetchEventoCatalogo.mockReset();
  fetchEventoResultados.mockReset();
});

const evento = (overrides = {}) => ({
  id: Math.floor(Math.random() * 100000),
  titulo: 'Expo Nacional',
  fecha: '2026-04-10',
  fecha_hasta: '2026-04-15',
  suspendido: false,
  provincia: { id: 5, nombre: 'Buenos Aires' },
  localidad: 'Palermo',
  direccion: 'Av. Sarmiento 2704',
  categorias: [{ id: 7, nombre: 'Exposición Nacional' }],
  vivo_actual: null,
  ...overrides,
});

describe('EventDetailScreen', () => {
  test('sin id muestra error', async () => {
    const { findByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({})} />,
    );
    expect(await findByText(/Falta el id del evento/)).toBeTruthy();
  });

  test('renderea hero + categorías como chips + tab Info por default', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 1 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({ morfologia: null, tipo_aptitud: null });
    const { findByText, getAllByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 1 })} />,
    );
    expect(await findByText('Expo Nacional')).toBeTruthy();
    // "Exposición Nacional" aparece dos veces (chip + fila "Categorías" en Info).
    expect(getAllByText('Exposición Nacional').length).toBeGreaterThanOrEqual(1);
    // Fila "Fecha" del InfoTab con el formato largo unificado.
    expect(await findByText('10 de abril 2026')).toBeTruthy();
  });

  test('no muestra las tabs hasta que catálogo y resultados settlean (sin flash de reorden)', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 77 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockReturnValueOnce(new Promise(() => {})); // queda in-flight
    const { findByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 77 })} />,
    );
    await findByText('Expo Nacional'); // hero/título ya cargaron
    // Con resultados todavía cargando, las tabs no aparecen (spinner en su lugar).
    expect(queryByText('Catálogo')).toBeNull();
    expect(queryByText('Info')).toBeNull();
  });

  test('Info: fecha, hasta e inscripciones usan el mismo formato largo (D de mes YYYY)', async () => {
    fetchEvento.mockResolvedValueOnce(evento({
      id: 50,
      fecha: '2026-04-10',
      fecha_hasta: '2026-04-15',
      fecha_inscripcion_desde: '2026-03-01',
      fecha_inscripcion_hasta: '2026-04-05',
    }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 50 })} />,
    );
    await findByText('Fecha');
    expect(getByText('10 de abril 2026')).toBeTruthy();
    expect(getByText('15 de abril 2026')).toBeTruthy();
    expect(getByText('1 de marzo 2026')).toBeTruthy();
    expect(getByText('5 de abril 2026')).toBeTruthy();
  });

  test('Info: los jurados salen en su propia fila', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 56, jurados: [
      { id: 54, nombre: 'Führig, Tomás', rol: 'jurado' },
      { id: 55, nombre: 'Pérez, Ana', rol: 'jurado' },
    ] }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 56 })} />,
    );
    await findByText('Jurados');
    expect(getByText('Führig, Tomás, Pérez, Ana')).toBeTruthy();
  });

  test('Info: sin jurados cargados no aparece la fila', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 57, jurados: [] }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 57 })} />,
    );
    await findByText('Fecha');
    expect(queryByText('Jurados')).toBeNull();
  });

  test('Info: cuenta los animales y los expositores del catálogo', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 54 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{ categorias: [{ animales: [
        { id: 'pdre:1', propietario: { numero: '10', nombre: 'UNO' } },
        { id: 'pdre:2', propietario: { numero: '11', nombre: 'DOS' } },
      ] }] }],
      // El mismo pdre:1 otra vez (cuenta una sola) y uno nuevo del mismo dueño.
      morfologicas: [{ animales: [
        { id: 'pdre:1', propietario: { numero: '10', nombre: 'UNO' } },
        { id: 'pdre:3', propietario: { numero: '11', nombre: 'DOS' } },
      ] }],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 54 })} />,
    );
    // Con catálogo cargado la pantalla arranca en esa pestaña, no en Info.
    fireEvent.press(await findByText('Info'));
    await findByText('Animales inscriptos');
    expect(getByText('3')).toBeTruthy();      // tres animales distintos
    expect(getByText('Expositores')).toBeTruthy();
    expect(getByText('2')).toBeTruthy();      // dos propietarios distintos
  });

  test('Info: sin catálogo no aparecen las filas de animales ni expositores', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 55 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 55 })} />,
    );
    await findByText('Fecha');
    expect(queryByText('Animales inscriptos')).toBeNull();
    expect(queryByText('Expositores')).toBeNull();
  });

  test('Info: el cronograma cargado en «Información adicional» se muestra', async () => {
    fetchEvento.mockResolvedValueOnce(evento({
      id: 51,
      informacion_adicional: '<h3>Cronograma</h3><table><tr><td>09:00</td><td>Morfología</td></tr></table>',
    }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getAllByLabelText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 51 })} />,
    );
    expect(await findByText('Información adicional')).toBeTruthy();
    // El HTML lo pinta el WebView de HtmlBody (stubeado): alcanza con que esté.
    expect(getAllByLabelText('WebView').length).toBe(1);
  });

  test('Info: los tres textos salen cada uno con su título, y el vacío no abre sección', async () => {
    fetchEvento.mockResolvedValueOnce(evento({
      id: 52,
      informacion_adicional: '<p>Cronograma por día</p>',
      descripcion_tarifas: '<p>&nbsp;</p>',          // cáscara del editor viejo
      observaciones: '<p>Traer certificado sanitario</p>',
    }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, queryByText, getAllByLabelText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 52 })} />,
    );
    await findByText('Información adicional');
    expect(getByText('Observaciones')).toBeTruthy();
    expect(queryByText('Tarifas')).toBeNull();
    expect(getAllByLabelText('WebView').length).toBe(2);
  });

  test('Info: un evento sin textos libres no muestra ninguna sección', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 53 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, queryByText, queryAllByLabelText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 53 })} />,
    );
    await findByText('Fecha');
    expect(queryByText('Información adicional')).toBeNull();
    expect(queryByText('Observaciones')).toBeNull();
    expect(queryAllByLabelText('WebView').length).toBe(0);
  });

  test('cap a 3 chips + chip "+N" cuando hay más categorías', async () => {
    fetchEvento.mockResolvedValueOnce(evento({
      categorias: [
        { id: 1, nombre: 'A' }, { id: 2, nombre: 'B' }, { id: 3, nombre: 'C' },
        { id: 4, nombre: 'D' }, { id: 5, nombre: 'E' },
      ],
    }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 2 })} />,
    );
    await findByText('A');
    expect(queryByText('B')).toBeTruthy();
    expect(queryByText('C')).toBeTruthy();
    expect(queryByText('D')).toBeNull();
    expect(queryByText('+2')).toBeTruthy();
  });

  test('error al cargar el evento muestra mensaje + Volver', async () => {
    fetchEvento.mockRejectedValueOnce(new Error('500'));
    fetchEventoCatalogo.mockResolvedValueOnce({});
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 3 })} />,
    );
    expect(await findByText('Volver')).toBeTruthy();
  });

  test('switch a la tab Catálogo muestra el empty state cuando viene vacío', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 4 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 4 })} />,
    );
    await findByText('Expo Nacional');
    fireEvent.press(getByText('Catálogo'));
    await waitFor(() => expect(getByText('Sin catálogo')).toBeTruthy());
  });

  test('vivo con link_pagina (sin link_youtube) muestra botón que abre en el browser', async () => {
    const { Linking } = require('react-native');
    const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    fetchEvento.mockResolvedValueOnce(evento({
      id: 99,
      vivo_actual: {
        id: 1, titulo: 'Aparte vacuno',
        link_pagina: 'https://transmision.example.com/expo',
        link_youtube: '',
        estado: 'en_vivo',
      },
    }));
    fetchEventoCatalogo.mockResolvedValueOnce({});
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, queryByLabelText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 99 })} />,
    );
    const btn = await findByText('Ver transmisión en vivo');
    // No debe renderearse el player de YouTube en este caso.
    expect(queryByLabelText('YoutubePlayer')).toBeNull();
    fireEvent.press(btn);
    expect(openSpy).toHaveBeenCalledWith('https://transmision.example.com/expo');
    openSpy.mockRestore();
  });

  test('vivo con link_youtube rendera el player y NO el botón de página', async () => {
    fetchEvento.mockResolvedValueOnce(evento({
      id: 100,
      vivo_actual: {
        id: 1, titulo: 'X',
        link_youtube: 'https://youtube.com/watch?v=abc123',
        link_pagina: 'https://example.com/page',
        estado: 'en_vivo',
      },
    }));
    fetchEventoCatalogo.mockResolvedValueOnce({});
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByLabelText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 100 })} />,
    );
    expect(await findByLabelText('YoutubePlayer')).toBeTruthy();
    expect(queryByText('Ver transmisión en vivo')).toBeNull();
  });

  test('auto-pick: con catálogo cargado se abre directo en Catálogo', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 200 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 1, nombre: 'X',
        categorias: [{ id: 2, nombre: 'Cat X', animales: [{ id: 'pdre:1', nombre: 'A' }] }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 200 })} />,
    );
    // Sin tappear, ya tiene que mostrar el contenido del catálogo.
    expect(await findByText('Cat X')).toBeTruthy();
  });

  test('auto-pick: catálogo vacío + resultados con datos abre en Resultados', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 201 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 5, nombre: 'CategMorfo',
          premios: [{ animal: { id: 'pdre:1', nombre: 'Ganador' }, premio: { nombre: '1er' } }],
        }],
      },
    });
    const { findByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 201 })} />,
    );
    // Sin tappear, ya está en Resultados (se ve el accordeón).
    expect(await findByText(/CategMorfo/)).toBeTruthy();
  });

  test('auto-pick: ni catálogo ni resultados → arranca en Info', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 202 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getAllByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 202 })} />,
    );
    // En Info aparece la fila "Fecha" del cuadrito.
    expect(await findByText('Fecha')).toBeTruthy();
    // Y los empty states de Catálogo / Resultados no están visibles (estarían si tappearas).
    expect(getAllByText('Catálogo').length).toBe(1);
  });

  test('cache corto: re-entrar dentro del TTL usa cache; vencido re-fetchea', async () => {
    let now = 1_700_000_000_000;
    const dateSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
    fetchEvento.mockResolvedValue(evento({ id: 400, titulo: 'EvTTL' }));
    fetchEventoCatalogo.mockResolvedValue({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValue({ morfologia: null, tipo_aptitud: null });

    const r1 = render(<EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 400 })} />);
    expect(await r1.findByText('EvTTL')).toBeTruthy();
    expect(fetchEvento).toHaveBeenCalledTimes(1);
    r1.unmount();

    // Re-entrar dentro del TTL → usa cache, no vuelve a pedir.
    const r2 = render(<EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 400 })} />);
    expect(await r2.findByText('EvTTL')).toBeTruthy();
    expect(fetchEvento).toHaveBeenCalledTimes(1);
    r2.unmount();

    // Pasado el TTL (60s) → re-fetchea.
    now += 61_000;
    const r3 = render(<EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 400 })} />);
    expect(await r3.findByText('EvTTL')).toBeTruthy();
    expect(fetchEvento).toHaveBeenCalledTimes(2);
    dateSpy.mockRestore();
  });

  test('resultados con rodeos: abre el acordeón y muestra la yunta', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 300 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 312, nombre: 'Categ. 19 - Final Adulta' },
          clasificacion: 'Final',
          yuntas: [{
            puesto: { general: 1 },
            totales: { dia1: 88, dia2: 86 },
            animales: [
              { id: 'pdre:1', nombre: 'Animal Uno', jinete: { nombre: 'Juan', apellido: 'Pérez' } },
              { id: 'pdre:2', nombre: 'Animal Dos', jinete: { nombre: 'Ana', apellido: 'García' } },
            ],
          }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 300 })} />,
    );
    // Auto-pick a Resultados → única sub-tab (Rodeos) → acordeón colapsado.
    expect(await findByText('Categ. 19 - Final Adulta · Final')).toBeTruthy();
    expect(queryByText('Animal Uno')).toBeNull();
    fireEvent.press(getByText('Categ. 19 - Final Adulta · Final'));
    await waitFor(() => expect(getByText('Animal Uno')).toBeTruthy());
    expect(getByText('Animal Dos')).toBeTruthy();
    expect(getByText('174')).toBeTruthy();       // total con formato TyA: valor…
    expect(getByText('PUNTOS')).toBeTruthy();    // …+ unidad "PUNTOS" debajo
    expect(getByText('Jinete: Juan Pérez')).toBeTruthy();
  });

  test('resultados con corral de aparte: sub-tab propia, acordeón y filas individuales', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 345 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 312, nombre: 'Categ. 19 - Final Adulta' },
          clasificacion: 'Final',
          yuntas: [{ puesto: { general: 1 }, totales: { dia1: 88, dia2: 86 }, animales: [{ id: 'pdre:9', nombre: 'Rodeo Animal' }] }],
        }],
      },
      corral_aparte: {
        pruebas: [{
          prueba: { id: 3, nombre: 'Corral de aparte' },
          categoria: { id: 9, nombre: 'A' },
          clasificacion: 'Clasificatoria',
          cantidad_clasificatoria: 0,
          resultados: [
            { puesto: 1, total: 36.5, animal: { id: 'exis:1', nombre: 'Corral Uno', sba: 81726, rp: 1327, jinete: { nombre: 'Fausto', apellido: 'Aguero' } } },
            { puesto: 2, total: 33, animal: { id: 'exis:2', nombre: 'Corral Dos', jinete: { nombre: 'Ana', apellido: 'García' } } },
          ],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 345 })} />,
    );
    // Sub-tab "Corral de Aparte" junto a Rodeos; al entrar, card acordeón
    // "Categoría A · Clasificatoria" (a las categorías cortas se les antepone
    // "Categoría") colapsado.
    fireEvent.press(await findByText('Corral de Aparte'));
    expect(await findByText('Categoría A · Clasificatoria')).toBeTruthy();
    expect(getByText('2 animales')).toBeTruthy();
    expect(queryByText('Corral Uno')).toBeNull();
    fireEvent.press(getByText('Categoría A · Clasificatoria'));
    await waitFor(() => expect(getByText('Corral Uno')).toBeTruthy());
    // Fila individual: puesto, S.B.A./R.P., jinete y total con la unidad PUNTOS.
    expect(getByText('1°')).toBeTruthy();
    expect(getByText('2°')).toBeTruthy();
    expect(getByText('S.B.A. 81726 · R.P. 1327')).toBeTruthy();
    expect(getByText('Jinete: Fausto Aguero')).toBeTruthy();
    expect(getByText('36.5')).toBeTruthy();
    expect(getByText('33')).toBeTruthy();
  });

  test('resultados con fzb: sub-tab F.Z.B. con el mismo render que corral', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 349 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      corral_aparte: {
        pruebas: [{
          prueba: { id: 3, nombre: 'Corral de aparte' },
          categoria: { id: 9, nombre: 'A' },
          clasificacion: 'Clasificatoria',
          resultados: [{ puesto: 1, total: 30, animal: { id: 'exis:9', nombre: 'Corral Animal' } }],
        }],
      },
      fzb: {
        pruebas: [{
          prueba: { id: 1, nombre: 'F.Z.B.' },
          categoria: { id: 41, nombre: 'C Inicial' },
          clasificacion: 'Clasificatoria',
          resultados: [
            { puesto: 1, total: 45, animal: { id: 'exis:1', nombre: 'Fzb Uno', sba: 95832, rp: 294, jinete: { nombre: 'Martin', apellido: 'Crespo' } } },
          ],
        }],
      },
      freno_oro: {
        pruebas: [{
          prueba: { id: 5, nombre: 'Freno de Oro' },
          categoria: { id: 23, nombre: 'Hembras' },
          clasificacion: 'Clasificatoria',
          resultados: [
            { puesto: 1, total: 18.841, animal: { id: 'exis:5', nombre: 'Freno Una', jinete: { nombre: 'Luis', apellido: 'Dure' } } },
          ],
        }],
      },
    });
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 349 })} />,
    );
    // Sub-tab propia junto a Corral de Aparte; mismo render individual.
    fireEvent.press(await findByText('F.Z.B.'));
    fireEvent.press(await findByText('Categoría C Inicial · Clasificatoria'));
    await waitFor(() => expect(getByText('Fzb Uno')).toBeTruthy());
    expect(getByText('1°')).toBeTruthy();
    expect(getByText('S.B.A. 95832 · R.P. 294')).toBeTruthy();
    expect(getByText('Jinete: Martin Crespo')).toBeTruthy();
    expect(getByText('45')).toBeTruthy();
    // Freno de Oro: misma familia, sub-tab propia.
    fireEvent.press(getByText('Freno de Oro'));
    fireEvent.press(await findByText('Categoría Hembras · Clasificatoria'));
    await waitFor(() => expect(getByText('Freno Una')).toBeTruthy());
    expect(getByText('Jinete: Luis Dure')).toBeTruthy();
    expect(getByText('18.841')).toBeTruthy(); // freno puntúa con 3 decimales
  });

  test('fzb y corral: tocar la fila abre el detalle del resultado; freno sigue al pedigree', async () => {
    const nav = navStub();
    fetchEvento.mockResolvedValueOnce(evento({ id: 350 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      corral_aparte: {
        pruebas: [{
          prueba: { id: 3, nombre: 'Corral de aparte' },
          categoria: { id: 9, nombre: 'A' },
          clasificacion: 'Clasificatoria',
          resultados: [{ puesto: 1, total: 30, animal: { id: 'exis:9', nombre: 'Corral Animal' } }],
        }],
      },
      fzb: {
        pruebas: [{
          prueba: { id: 1, nombre: 'F.Z.B.' },
          categoria: { id: 6, nombre: 'A' },
          clasificacion: 'Clasificatoria',
          resultados: [{ puesto: 2, total: 40, animal: { id: 'exis:2', nombre: 'Fzb Animal' } }],
        }],
      },
      freno_oro: {
        pruebas: [{
          prueba: { id: 5, nombre: 'Freno de Oro' },
          categoria: { id: 23, nombre: 'Hembras' },
          clasificacion: 'Clasificatoria',
          resultados: [{ puesto: 1, total: 18.841, animal: { id: 'exis:5', nombre: 'Freno Animal' } }],
        }],
      },
    });
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={nav} route={routeStub({ id: 350 })} />,
    );
    // Corral (sub-tab default): la fila abre el detalle del resultado.
    fireEvent.press(await findByText('Categoría A · Clasificatoria'));
    fireEvent.press(await findByText('Corral Animal'));
    expect(nav.navigate).toHaveBeenCalledWith('ResultDetail', {
      eventoId: 350,
      prueba: 'corral_aparte',
      pruebaNombre: 'Corral de aparte',
      categoriaTitle: 'Categoría A · Clasificatoria',
      clasificacion: 'Clasificatoria',
      resultado: { puesto: 1, total: 30, animal: { id: 'exis:9', nombre: 'Corral Animal' } },
    });
    // F.Z.B.: ídem con su prueba.
    fireEvent.press(getByText('F.Z.B.'));
    fireEvent.press(await findByText('Categoría A · Clasificatoria'));
    fireEvent.press(await findByText('Fzb Animal'));
    expect(nav.navigate).toHaveBeenCalledWith('ResultDetail', expect.objectContaining({
      eventoId: 350,
      prueba: 'fzb',
      pruebaNombre: 'F.Z.B.',
    }));
    // Freno de Oro: sin desagregado en la API → sigue al pedigree.
    fireEvent.press(getByText('Freno de Oro'));
    fireEvent.press(await findByText('Categoría Hembras · Clasificatoria'));
    fireEvent.press(await findByText('Freno Animal'));
    expect(nav.navigate).toHaveBeenCalledWith('HorseDetail', { id: 'exis:5' });
  });

  test('copa incentivo: la card recorta el prefijo "Copa Incentivo de Oro –"', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 353 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      copa_incentivo: {
        pruebas: [{
          prueba: { id: 5, nombre: 'Freno de Oro' },
          // El backend manda el guion como  (cp1252); fixCp1252 lo limpia.
          categoria: { id: 34, nombre: 'Copa Incentivo de Oro \u0096 Jinetes menores' },
          clasificacion: 'Clasificatoria',
          resultados: [{ puesto: 1, total: 8.493, animal: { id: 'exis:1', nombre: 'Cio Animal' } }],
        }],
      },
    });
    const { findByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 353 })} />,
    );
    // Solo la subcategoría, sin el nombre de la copa ni el prefijo "Categoría".
    expect(await findByText('Jinetes menores · Clasificatoria')).toBeTruthy();
    expect(queryByText(/Copa Incentivo de Oro/)).toBeNull();
    expect(queryByText(/Categoría Jinetes/)).toBeNull();
  });

  test('rodeos: tocar un animal de la yunta abre el detalle del resultado', async () => {
    const nav = navStub();
    fetchEvento.mockResolvedValueOnce(evento({ id: 351 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    const yunta = {
      puesto: { general: 1 },
      totales: { dia1: 88, dia2: 86 },
      animales: [{ id: 'pdre:1', nombre: 'Yunta Animal', jinete: { nombre: 'Juan', apellido: 'Pérez' } }],
    };
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 312, nombre: 'Categ. 19 - Final Adulta' },
          clasificacion: 'Final',
          yuntas: [yunta],
        }],
      },
    });
    const { findByText } = render(
      <EventDetailScreen t={T} navigation={nav} route={routeStub({ id: 351 })} />,
    );
    fireEvent.press(await findByText('Categ. 19 - Final Adulta · Final'));
    fireEvent.press(await findByText('Yunta Animal'));
    expect(nav.navigate).toHaveBeenCalledWith('ResultDetail', {
      eventoId: 351,
      prueba: 'rodeos',
      pruebaNombre: 'Rodeos',
      categoriaTitle: 'Categ. 19 - Final Adulta · Final',
      clasificacion: 'Final',
      // Esta categoría no corre con handicap, y el detalle necesita saberlo:
      // el campo `handicap` de los animales viene en toda categoría de rodeos.
      conHandicap: false,
      yunta,
    });
  });

  test('rodeos clasificatoria: la yunta no muestra el total (sí los parciales por día)', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 352 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 310, nombre: 'Categ. 5 - Adulta' },
          clasificacion: 'Clasificatoria',
          yuntas: [{
            puesto: { general: 3 },
            totales: { dia1: 88, dia2: 86 },
            animales: [{ id: 'pdre:1', nombre: 'Clasif Animal' }],
          }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 352 })} />,
    );
    fireEvent.press(await findByText('Categ. 5 - Adulta · Clasificatoria'));
    await waitFor(() => expect(getByText('Clasif Animal')).toBeTruthy());
    // Header por orden de salida ("Yunta 1"), no por puesto ("3°").
    expect(getByText('Yunta 1')).toBeTruthy();
    expect(queryByText('3°')).toBeNull();
    // Total (174) oculto; los parciales de Día 1 / Día 2 siguen visibles.
    expect(queryByText('174')).toBeNull();
    expect(queryByText('PUNTOS')).toBeNull();
    expect(getByText('Día 1')).toBeTruthy();
    expect(getByText('88')).toBeTruthy();
    expect(getByText('Día 2')).toBeTruthy();
    expect(getByText('86')).toBeTruthy();
  });

  test('resultados con aparte campero: acordeón por categoría y equipos con rondas', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 347 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      aparte_campero: {
        pruebas: [{
          prueba: { id: 6, nombre: 'Aparte Campero' },
          categoria: { id: 15, nombre: 'A' },
          clasificacion: 'Clasificatoria',
          cantidad_clasificatoria: null,
          equipos: [
            {
              puesto: 1,
              equipo: { id: 3232, nombre: 'El Charco' },
              tiempo: 80,
              rondas: [{ tiempo: 52, encerradas: 6 }, { tiempo: 28, encerradas: 4 }],
              animales: [
                { id: 'pdre:1', nombre: 'Aparte Uno', sba: 59229, rp: 379, jinete: { nombre: 'Isabel', apellido: 'Alais' } },
                { id: 'pdre:2', nombre: 'Aparte Dos', jinete: { nombre: 'Mora', apellido: 'Alais' } },
              ],
            },
            {
              // No corrió: tiempo 0/null → puesto null, se muestra "—".
              puesto: null,
              tiempo: null,
              rondas: [{ tiempo: null, encerradas: null }, { tiempo: null, encerradas: null }],
              animales: [{ id: 'pdre:3', nombre: 'Aparte Tres' }],
            },
          ],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 347 })} />,
    );
    // Aun con una única sección se muestra la sub-tab (hace de título).
    expect(await findByText('Aparte Campero')).toBeTruthy();
    expect(await findByText('Categoría A · Clasificatoria')).toBeTruthy();
    expect(getByText('2 equipos')).toBeTruthy();
    expect(queryByText('Aparte Uno')).toBeNull();
    fireEvent.press(getByText('Categoría A · Clasificatoria'));
    await waitFor(() => expect(getByText('Aparte Uno')).toBeTruthy());
    // Equipo: puesto + tiempo en min:seg (son segundos), animales con
    // S.B.A./R.P. y jinete, y un renglón por día (tiempo · vacas) + Total.
    expect(getByText('1°')).toBeTruthy();
    expect(getByText('Equipo El Charco')).toBeTruthy();
    expect(getByText('1:20')).toBeTruthy();
    expect(getByText('TIEMPO')).toBeTruthy();
    expect(getByText('S.B.A. 59229 · R.P. 379')).toBeTruthy();
    expect(getByText('Jinete: Isabel Alais')).toBeTruthy();
    expect(getByText('Aparte Dos')).toBeTruthy();
    expect(getByText('Día 1')).toBeTruthy();
    expect(getByText('0:52 · 6 vacas')).toBeTruthy();
    expect(getByText('Día 2')).toBeTruthy();
    expect(getByText('0:28 · 4 vacas')).toBeTruthy();
    expect(getByText('Total')).toBeTruthy();
    expect(getByText('1:20 · 10 vacas')).toBeTruthy();
    // El equipo que no corrió sale sin puesto ("—") y sin líneas de días/vacas.
    expect(getByText('Aparte Tres')).toBeTruthy();
    expect(getByText('—')).toBeTruthy();
  });

  test('rodeo: totales con decimales (morfología) se muestran prolijos', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 305 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 9, nombre: 'Categ. Dec' },
          clasificacion: 'Final',
          yuntas: [{
            puesto: { general: 1 },
            totales: { dia1: 88.5, dia2: 86.25 },
            animales: [{ id: 'pdre:1', nombre: 'AnimalD' }],
          }],
        }],
      },
    });
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 305 })} />,
    );
    fireEvent.press(await findByText('Categ. Dec · Final'));
    await waitFor(() => expect(getByText('AnimalD')).toBeTruthy());
    expect(getByText('174.75')).toBeTruthy();      // total (88.5 + 86.25) sin ruido flotante
    expect(getByText('PUNTOS')).toBeTruthy();      // unidad con formato TyA
    expect(getByText('88.5')).toBeTruthy();        // Día 1
    expect(getByText('86.25')).toBeTruthy();       // Día 2
  });

  test('rodeo CopaEspecial: usa dia1 como total y no muestra fila Día 1 / Día 2', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 301 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 50, nombre: 'Copa Solanet' },
          clasificacion: 'CopaEspecial',
          yuntas: [{
            puesto: { general: null },
            totales: { dia1: 92, dia2: null },
            animales: [{ id: 'pdre:1', nombre: 'Ganador Copa', jinete: { nombre: 'Luis', apellido: 'M.' } }],
          }],
        }],
      },
    });
    const { findByText, queryByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 301 })} />,
    );
    // Título "Copa Especial" sin el nombre de categoría.
    expect(await findByText('Copa Especial')).toBeTruthy();
    expect(queryByText('Copa Solanet')).toBeNull();
    fireEvent.press(getByText('Copa Especial'));
    await waitFor(() => expect(getByText('Ganador Copa')).toBeTruthy());
    expect(getByText('92')).toBeTruthy();        // total con formato TyA
    expect(getByText('PUNTOS')).toBeTruthy();
    expect(queryByText('Día 1')).toBeNull();
    expect(queryByText('Día 2')).toBeNull();
  });

  test('rodeo: muestra "Última vaca" con día 1 y día 2 cuando hay datos', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 302 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 312, nombre: 'Categ. 19' },
          clasificacion: 'Final',
          yuntas: [{
            puesto: { general: 1 },
            totales: { dia1: 88, dia2: 86 },
            vacas: { ultima_dia1: 12, ultima_dia2: 4 },
            animales: [{ id: 'pdre:1', nombre: 'AnimalU' }],
          }],
        }],
      },
    });
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 302 })} />,
    );
    fireEvent.press(await findByText('Categ. 19 · Final'));
    await waitFor(() => expect(getByText('AnimalU')).toBeTruthy());
    expect(getByText('Vaca corrida N°')).toBeTruthy();
    // Última vaca día 1 = 12, día 2 = 4.
    expect(getByText('12')).toBeTruthy();
    expect(getByText('4')).toBeTruthy();
  });

  test('rodeo: "Última vaca" sólo de día 1 cuando día 2 no arrancó', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 303 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 312, nombre: 'Categ. 19' },
          clasificacion: 'Final',
          yuntas: [{
            puesto: { general: 1 },
            totales: { dia1: 88, dia2: null },
            vacas: { ultima_dia1: 7, ultima_dia2: null },
            animales: [{ id: 'pdre:1', nombre: 'EnCurso' }],
          }],
        }],
      },
    });
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 303 })} />,
    );
    fireEvent.press(await findByText('Categ. 19 · Final'));
    await waitFor(() => expect(getByText('EnCurso')).toBeTruthy());
    expect(getByText('Vaca corrida N°')).toBeTruthy();
    expect(getByText('7')).toBeTruthy();
  });

  test('rodeo CopaEspecial: muestra "Última vaca" con el número del único día', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 304 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 50, nombre: 'Copa Solanet' },
          clasificacion: 'CopaEspecial',
          yuntas: [{
            puesto: { general: null },
            totales: { dia1: 92, dia2: null },
            vacas: { ultima_dia1: 11, ultima_dia2: null },
            animales: [{ id: 'pdre:1', nombre: 'GanadorCopa' }],
          }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 304 })} />,
    );
    fireEvent.press(await findByText('Copa Especial'));
    await waitFor(() => expect(getByText('GanadorCopa')).toBeTruthy());
    expect(getByText('Vaca corrida N°')).toBeTruthy();
    expect(getByText('11')).toBeTruthy();
    // En CopaEspecial no debe aparecer la etiqueta "Día 1" (es implícito).
    expect(queryByText('Día 1')).toBeNull();
    expect(queryByText('Día 2')).toBeNull();
  });

  test('morfología: Campeonato + Premios + Menciones van en un solo bloque sin sub-header', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 312 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Categ. 17',
          premios: [
            { animal: { id: 'pdre:c', nombre: 'CampeonMacho', box: 'A-15' }, premio: { nombre: 'Campeón Macho', tipo_id: 2, tipo_nombre: 'Campeonato' }, puntaje: 87.5 },
            { animal: { id: 'pdre:r', nombre: 'Reservado' },     premio: { nombre: 'Reservado Campeón', tipo_id: 2, tipo_nombre: 'Campeonato' } },
            { animal: { id: 'pdre:1', nombre: 'PrimerPremio' },  premio: { nombre: '1er Premio',       tipo_id: 3, tipo_nombre: 'Premios' } },
            { animal: { id: 'pdre:m', nombre: 'Mencionado' },    premio: { nombre: 'Mención',          tipo_id: 4, tipo_nombre: 'Menciones' } },
          ],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 312 })} />,
    );
    // Acordeón colapsado: el contenido está oculto hasta abrir. El header
    // cuenta "N animales" (no "puestos").
    expect(await findByText('Categ. 17')).toBeTruthy();
    expect(getByText('4 animales')).toBeTruthy();
    expect(queryByText('CampeonMacho')).toBeNull();
    fireEvent.press(getByText('Categ. 17'));
    await waitFor(() => expect(getByText('CampeonMacho')).toBeTruthy());
    // El gutter muestra el box del animal (no el puesto "1°").
    const boxCell = getByText('A-15');
    expect(boxCell).toBeTruthy();
    // El box nunca se parte en dos líneas ni escala con la fuente del sistema
    // (en devices con fuente agrandada, un box de 4 dígitos se cortaba en 2 renglones).
    expect(boxCell.props.numberOfLines).toBe(1);
    expect(boxCell.props.allowFontScaling).toBe(false);
    expect(queryByText('1°')).toBeNull();
    // El puntaje va con la etiqueta PES debajo.
    expect(getByText('87.5')).toBeTruthy();
    expect(getByText('PES')).toBeTruthy();
    expect(getByText('PrimerPremio')).toBeTruthy();
    expect(getByText('Reservado')).toBeTruthy();
    expect(getByText('Mencionado')).toBeTruthy();
    // No tiene que aparecer ningún sub-header para Campeonato / Premios / Menciones.
    expect(queryByText('Campeonato')).toBeNull();
    expect(queryByText('Premios')).toBeNull();
    expect(queryByText('Menciones')).toBeNull();
  });

  test('morfología: muestra las medidas de la inspección (talla · tórax · caña), omitiendo las null', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 319 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Categ. Medidas',
          premios: [
            // Animal con las tres medidas cargadas.
            { animal: { id: 'pdre:1', nombre: 'ConMedidas', box: 'A-1', medidas: { talla: 1.52, torax: 1.8, cania: 0.19 } }, premio: { nombre: '1er Premio', tipo_id: 3, tipo_nombre: 'Premios' }, puntaje: 80 },
            // Animal con torax null → sólo talla y caña.
            { animal: { id: 'pdre:2', nombre: 'MedidasParciales', box: 'A-2', medidas: { talla: 1.45, torax: null, cania: 0.18 } }, premio: { nombre: '2do Premio', tipo_id: 3, tipo_nombre: 'Premios' }, puntaje: 78 },
            // Animal sin inspección → no muestra línea de medidas.
            { animal: { id: 'pdre:3', nombre: 'SinMedidas', box: 'A-3', medidas: { talla: null, torax: null, cania: null } }, premio: { nombre: '3er Premio', tipo_id: 3, tipo_nombre: 'Premios' }, puntaje: 76 },
          ],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 319 })} />,
    );
    fireEvent.press(await findByText('Categ. Medidas'));
    await waitFor(() => expect(getByText('ConMedidas')).toBeTruthy());
    // Tres medidas → línea completa con unidad "m" y 2 decimales.
    const medidasLine = getByText('Talla 1.52 · Tórax 1.80 · Caña 0.19 m');
    expect(medidasLine).toBeTruthy();
    // Va en una sola línea, pero se auto-encoge para no truncar: en pantallas
    // angostas (Android) la caña se cortaba ("Caña 0.…"). adjustsFontSizeToFit
    // reduce la fuente lo justo en vez de recortar el texto.
    expect(medidasLine.props.numberOfLines).toBe(1);
    expect(medidasLine.props.adjustsFontSizeToFit).toBe(true);
    // Con tórax null se omite ese campo, el resto se mantiene.
    expect(getByText('Talla 1.45 · Caña 0.18 m')).toBeTruthy();
    // Sin ninguna medida no se renderiza línea alguna.
    expect(queryByText('Talla 0.00 · Tórax 0.00 · Caña 0.00 m')).toBeNull();
  });

  test('tipo y aptitud: la unidad del puntaje dice "puntos" (no "PES")', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 343 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      tipo_aptitud: {
        categorias: [{
          id: 1, nombre: 'Cat. TyA', tipo_aptitud: true,
          subcategorias: [{ numero: 1, premios: [
            { animal: { id: 'pdre:1', nombre: 'AnimalTyA', box: 'A-1' }, premio: { nombre: '1er Premio', tipo_nombre: 'Premios' }, puntaje: 60.5, categoria_morfologica: { id: 1, nombre: 'Cat. TyA', tipo_aptitud: true } },
          ] }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 343 })} />,
    );
    fireEvent.press(await findByText('Cat. TyA'));
    await waitFor(() => expect(getByText('AnimalTyA')).toBeTruthy());
    expect(getByText('60.5')).toBeTruthy();
    expect(getByText('PUNTOS')).toBeTruthy();   // TyA → "PUNTOS"
    expect(queryByText('PES')).toBeNull();
  });

  test('morfología: "Sin Premio" sí sale en un sub-grupo aparte con su sub-header', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 313 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Categ. 18',
          premios: [
            { animal: { id: 'pdre:c', nombre: 'CampeonHembra' }, premio: { nombre: 'Campeón Hembra', tipo_id: 2, tipo_nombre: 'Campeonato' } },
            { animal: { id: 'pdre:s1', nombre: 'SinPremio1' },   premio: { nombre: 'Sin Premio',      tipo_id: 5, tipo_nombre: 'Sin Premio' } },
            { animal: { id: 'pdre:s2', nombre: 'SinPremio2' },   premio: { nombre: 'Sin Premio',      tipo_id: 5, tipo_nombre: 'Sin Premio' } },
          ],
        }],
      },
    });
    const { findByText, getByText, queryByText, getAllByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 313 })} />,
    );
    expect(await findByText('Categ. 18')).toBeTruthy();
    expect(queryByText('CampeonHembra')).toBeNull();
    fireEvent.press(getByText('Categ. 18'));
    await waitFor(() => expect(getByText('CampeonHembra')).toBeTruthy());
    expect(getByText('SinPremio1')).toBeTruthy();
    expect(getByText('SinPremio2')).toBeTruthy();
    // "Sin Premio" aparece como sub-header + como premio.nombre de cada entry → 3 nodos.
    expect(getAllByText('Sin Premio').length).toBe(3);
  });

  test('el acordeón de la categoría abre y cierra mostrando/ocultando los puestos', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 310 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Cat. A',
          premios: [
            { animal: { id: 'pdre:1', nombre: 'Primero' }, premio: { nombre: '1°' } },
            { animal: { id: 'pdre:2', nombre: 'Segundo' }, premio: { nombre: '2°' } },
            { animal: { id: 'pdre:3', nombre: 'Tercero' }, premio: { nombre: '3°' } },
          ],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 310 })} />,
    );
    // Colapsado: todos los puestos ocultos hasta tocar el header.
    expect(await findByText('Cat. A')).toBeTruthy();
    expect(queryByText('Primero')).toBeNull();
    expect(queryByText('Segundo')).toBeNull();
    fireEvent.press(getByText('Cat. A'));
    await waitFor(() => expect(getByText('Primero')).toBeTruthy());
    expect(getByText('Segundo')).toBeTruthy();
    expect(getByText('Tercero')).toBeTruthy();
    // Cerrar: se ocultan de nuevo.
    fireEvent.press(getByText('Cat. A'));
    await waitFor(() => expect(queryByText('Primero')).toBeNull());
  });

  test('subcategorías: una sola no rotula "Subcategoría 1" (se abre directo)', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 315 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Cat. Solo',
          subcategorias: [{ numero: 1, premios: [
            { animal: { id: 'pdre:1', nombre: 'Uno', box: 'A-1' }, premio: { nombre: '1°' } },
          ] }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 315 })} />,
    );
    expect(await findByText('Cat. Solo')).toBeTruthy();
    expect(queryByText('Subcategoría 1')).toBeNull(); // no se rotula
    fireEvent.press(getByText('Cat. Solo'));           // el acordeón es la categoría misma
    await waitFor(() => expect(getByText('Uno')).toBeTruthy());
  });

  test('subcategorías: más de una arma un acordeón por subcategoría', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 316 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Cat. Grande',
          subcategorias: [
            { numero: 1, premios: [{ animal: { id: 'pdre:1', nombre: 'UnoA', box: 'A-1' }, premio: { nombre: '1°' } }] },
            { numero: 2, premios: [{ animal: { id: 'pdre:7', nombre: 'UnoB', box: 'A-7' }, premio: { nombre: '1°' } }] },
          ],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 316 })} />,
    );
    // La categoría es una card acordeón; las subcategorías están adentro (ocultas).
    expect(await findByText('Cat. Grande')).toBeTruthy();
    expect(queryByText('Subcategoría 1')).toBeNull();
    expect(queryByText('Subcategoría 2')).toBeNull();
    // Abrir la categoría → aparecen los 2 acordeones de subcategoría (cerrados).
    fireEvent.press(getByText('Cat. Grande'));
    await waitFor(() => expect(getByText('Subcategoría 1')).toBeTruthy());
    expect(getByText('Subcategoría 2')).toBeTruthy();
    expect(queryByText('UnoA')).toBeNull(); // puestos ocultos
    // Abrir una subcategoría → aparecen sus puestos; la otra sigue cerrada.
    fireEvent.press(getByText('Subcategoría 2'));
    await waitFor(() => expect(getByText('UnoB')).toBeTruthy());
    expect(queryByText('UnoA')).toBeNull();
  });

  test('subcategoría: un animal con premio null se muestra "Sin premio" (no "N° puesto")', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 318 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Cat. Mixta',
          subcategorias: [{ numero: 1, premios: [
            { animal: { id: 'pdre:1', nombre: 'Premiado', box: 'A-1' }, premio: { nombre: '1er Premio', tipo_nombre: 'Premios' }, puntaje: 80 },
            { animal: { id: 'pdre:9', nombre: 'AsistioSinPremio', box: 'A-9' }, premio: null, puntaje: null },
          ] }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 318 })} />,
    );
    fireEvent.press(await findByText('Cat. Mixta')); // abre la categoría
    await waitFor(() => expect(getByText('AsistioSinPremio')).toBeTruthy());
    expect(getByText('Sin premio')).toBeTruthy();       // el sin-premio va rotulado así
    expect(queryByText(/puesto/)).toBeNull();           // no inventa "N° puesto"
    expect(getByText('1er Premio')).toBeTruthy();        // el premiado conserva su premio
  });

  test('categoría: muestra Ausentes y Rechazados debajo de las subcategorías', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 340 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Cat. Con Ausencias',
          subcategorias: [{ numero: 1, premios: [
            { animal: { id: 'pdre:1', nombre: 'Premiado', box: 'A-1' }, premio: { nombre: '1er Premio', tipo_nombre: 'Premios' }, puntaje: 80 },
          ] }],
          ausentes: [{ animal: { id: 'pdre:2', nombre: 'FaltoUno', box: 'A-2' } }],
          rechazados: [{ animal: { id: 'pdre:3', nombre: 'RechazadoUno', box: 'A-3' }, rechazo: { observaciones: 'Cojera' } }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 340 })} />,
    );
    expect(queryByText('Ausentes')).toBeNull(); // colapsado
    fireEvent.press(await findByText('Cat. Con Ausencias'));
    await waitFor(() => expect(getByText('Premiado')).toBeTruthy());
    // Secciones debajo de la subcategoría
    expect(getByText('Ausentes')).toBeTruthy();
    expect(getByText('FaltoUno')).toBeTruthy();
    expect(getByText('Rechazados')).toBeTruthy();
    expect(getByText('RechazadoUno')).toBeTruthy();
    expect(getByText(/Cojera/)).toBeTruthy(); // motivo del rechazo
  });

  test('gran campeonato: ordena por jerarquía de premio (Gran, Reservado, Tercer, Cuarto)', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 342 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        gran_campeonato: [{
          sexo: 'M',
          resultados: [ // desordenados a propósito (como los manda la API)
            { animal: { id: 'pdre:3', nombre: 'Tercero' }, premio: { id: 3, nombre: 'Tercer Mejor', tipo_id: 1 }, puntaje: 24 },
            { animal: { id: 'pdre:2', nombre: 'Reservado' }, premio: { id: 2, nombre: 'Reservado Gran Campeón', tipo_id: 1 }, puntaje: 26 },
            { animal: { id: 'pdre:1', nombre: 'Campeon' }, premio: { id: 1, nombre: 'Gran Campeón', tipo_id: 1 }, puntaje: 28 },
            { animal: { id: 'pdre:4', nombre: 'Cuarto' }, premio: { id: 4, nombre: 'Cuarto Mejor', tipo_id: 1 }, puntaje: 23 },
          ],
        }],
      },
    });
    const { findByText, getByText, UNSAFE_getAllByType } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 342 })} />,
    );
    fireEvent.press(await findByText('Machos')); // abre el gran campeonato
    await waitFor(() => expect(getByText('Gran Campeón')).toBeTruthy());
    // Orden por premio.id: los nombres de premio deben salir en jerarquía
    const Text = require('react-native').Text;
    const labels = UNSAFE_getAllByType(Text)
      .map((n) => (typeof n.props.children === 'string' ? n.props.children : ''))
      .filter((s) => ['Gran Campeón', 'Reservado Gran Campeón', 'Tercer Mejor', 'Cuarto Mejor'].includes(s));
    expect(labels).toEqual(['Gran Campeón', 'Reservado Gran Campeón', 'Tercer Mejor', 'Cuarto Mejor']);
  });

  test('campeonato de morfología: títulos por categoría unificada (no por sexo)', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 317 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        campeonato: [
          { categoria: 'Categ. Potrillo - Mayor', resultados: [{ animal: { id: 'pdre:1', nombre: 'CampU' }, premio: { nombre: 'Campeón' } }] },
          { categoria: 'Categ. Padrillo - 3 años', resultados: [{ animal: { id: 'pdre:2', nombre: 'CampD' }, premio: { nombre: 'Campeón' } }] },
        ],
      },
    });
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 317 })} />,
    );
    // Cada campeonato muestra su categoría (antes salían sin título por g.sexo undefined)
    expect(await findByText('Categ. Potrillo - Mayor')).toBeTruthy();
    expect(getByText('Categ. Padrillo - 3 años')).toBeTruthy();
  });

  test('campeonato de morfología en eventos B/C/D: por sexo y sin Gran Campeonato', async () => {
    // En eventos de categoría B/C/D (y Pasaporte) no hay gran campeonato y el
    // campeonato viene con el shape de gran_campeonato: [{ sexo, resultados }].
    // Los prepotrillos/prepotrancas van en su propio grupo, con sexo =
    // "Prepotrillo" / "Prepotranca" (no se mezclan con los campeones del sexo).
    fetchEvento.mockResolvedValueOnce(evento({ id: 344 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        gran_campeonato: [],
        campeonato: [
          { sexo: 'M', resultados: [{ animal: { id: 'pdre:1', nombre: 'CampMacho' }, premio: { nombre: 'Campeón Macho' } }] },
          { sexo: 'H', resultados: [{ animal: { id: 'pdre:2', nombre: 'CampHembra' }, premio: { nombre: 'Campeón Hembra' } }] },
          { sexo: 'Prepotrillo', resultados: [{ animal: { id: 'pdre:3', nombre: 'CampPrepotrillo' }, premio: { nombre: 'Campeón' } }] },
          { sexo: 'Prepotranca', resultados: [{ animal: { id: 'pdre:4', nombre: 'CampPrepotranca' }, premio: { nombre: 'Campeón' } }] },
        ],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 344 })} />,
    );
    // Cards del campeonato tituladas por sexo, con los prepo en plural
    expect(await findByText('Machos')).toBeTruthy();
    expect(getByText('Hembras')).toBeTruthy();
    expect(getByText('Prepotrillos')).toBeTruthy();
    expect(getByText('Prepotrancas')).toBeTruthy();
    expect(getByText('Campeonato')).toBeTruthy();
    // Sin gran campeonato: el grupo no se renderiza
    expect(queryByText('Gran Campeonato')).toBeNull();
  });

  test('botón Refrescar re-pide /resultados y actualiza el contenido', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 320 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Cat. única',
          premios: [{ animal: { id: 'pdre:1', nombre: 'Ganador Viejo' }, premio: { nombre: '1°' } }],
        }],
      },
    });
    // Segunda respuesta — la que vuelve al apretar el botón.
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Cat. única',
          premios: [{ animal: { id: 'pdre:2', nombre: 'Ganador Nuevo' }, premio: { nombre: '1°' } }],
        }],
      },
    });
    const { findByText, getByText, getByLabelText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 320 })} />,
    );
    // Abrimos el acordeón para ver el contenido y poder comparar tras refrescar.
    expect(await findByText('Cat. única')).toBeTruthy();
    fireEvent.press(getByText('Cat. única'));
    await waitFor(() => expect(getByText('Ganador Viejo')).toBeTruthy());
    expect(fetchEventoResultados).toHaveBeenCalledTimes(1);
    fireEvent.press(getByLabelText('Actualizar resultados'));
    expect(fetchEventoResultados).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(getByText('Ganador Nuevo')).toBeTruthy());
    expect(queryByText('Ganador Viejo')).toBeNull();
  });

  test('sub-tabs: cambiar de Morfología a Rodeos cambia el contenido', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 311 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      morfologia: {
        categorias: [{
          id: 1, nombre: 'CatMorfo',
          premios: [{ animal: { id: 'pdre:1', nombre: 'GanadorMorfo' }, premio: { nombre: '1°' } }],
        }],
      },
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 8, nombre: 'CatRodeo' },
          clasificacion: 'Final',
          yuntas: [{
            puesto: { general: 1 },
            totales: { dia1: 50, dia2: 40 },
            animales: [{ id: 'pdre:9', nombre: 'GanadorRodeo' }],
          }],
        }],
      },
    });
    const { findByText, queryByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 311 })} />,
    );
    // Auto-pick: arranca en Morfología → acordeón de la categoría visible, rodeo escondido.
    expect(await findByText('CatMorfo')).toBeTruthy();
    expect(queryByText('CatRodeo · Final')).toBeNull();
    fireEvent.press(getByText('Rodeos'));
    // Cambió la sub-tab: ahora se ve el acordeón de rodeo y no el de morfología.
    await waitFor(() => expect(getByText('CatRodeo · Final')).toBeTruthy());
    expect(queryByText('CatMorfo')).toBeNull();
  });

  test('catálogo: sub-tabs Morfología → Tipo y Aptitud → <funcionales>, auto-pick a la primera con datos', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 6 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 2, nombre: 'Rodeos',
        categorias: [{ id: 1, nombre: 'CatFuncional', animales: [{ id: 'pdre:a', nombre: 'F' }] }],
      }],
      morfologicas: [
        { id: 10, nombre: 'CatMorfo',  tipo_aptitud: false, animales: [{ id: 'pdre:b', nombre: 'M' }] },
        { id: 11, nombre: 'CatTipoAp', tipo_aptitud: true,  animales: [{ id: 'pdre:c', nombre: 'T' }] },
      ],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, getAllByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 6 })} />,
    );
    // Auto-pick va a Morfología → solo se ve su categoría.
    await findByText('CatMorfo');
    expect(queryByText('CatTipoAp')).toBeNull();
    expect(queryByText('CatFuncional')).toBeNull();
    // Las 3 sub-tabs (chips) existen en el orden esperado.
    const subtabs = getAllByText(/^(Morfología|Tipo y Aptitud|Rodeos)$/);
    expect(subtabs.map((n) => n.props.children)).toEqual([
      'Morfología', 'Tipo y Aptitud', 'Rodeos',
    ]);
    // Tap a Tipo y Aptitud cambia el contenido visible.
    fireEvent.press(getByText('Tipo y Aptitud'));
    await waitFor(() => expect(getByText('CatTipoAp')).toBeTruthy());
    expect(queryByText('CatMorfo')).toBeNull();
    expect(queryByText('CatFuncional')).toBeNull();
    // Tap a Rodeos.
    fireEvent.press(getByText('Rodeos'));
    await waitFor(() => expect(getByText('CatFuncional')).toBeTruthy());
  });

  test('catálogo morfo: muestra sexo, nac, pelaje, R.P. y S.B.A. del animal', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 30 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [],
      morfologicas: [{
        id: 1, nombre: 'CatMorfo', tipo_aptitud: false,
        animales: [{
          id: 'pdre:1', box: 'A-1', nombre: 'CaballoMorfo',
          sexo: 'M', fecha_nacimiento: '2018-08-10', pelaje: 'Tordillo',
          rp: '12345', sba: '67890',
        }],
      }],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 30 })} />,
    );
    fireEvent.press(await findByText('CatMorfo'));
    await waitFor(() => expect(getByText('CaballoMorfo')).toBeTruthy());
    expect(getByText('M · Nac. 10/08/2018 · Tordillo')).toBeTruthy();
    expect(getByText('S.B.A. 67890 · R.P. 12345')).toBeTruthy();
  });

  test('catálogo de corral de aparte: muestra el jinete (y morfo no)', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 346 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 3, nombre: 'Corral de aparte',
        categorias: [{
          id: 9, nombre: 'A',
          animales: [{
            id: 'exis:1', box: 4, nombre: 'CorralCatalogo',
            sba: 81726, rp: 1327, sexo: 'H',
            jinete: { id: 3190, nombre: 'Fausto', apellido: 'Aguero' },
          }],
        }],
      }, {
        id: 1, nombre: 'F.Z.B.',
        categorias: [{
          id: 6, nombre: 'FzbCat',
          animales: [{ id: 'exis:7', box: 45, nombre: 'FzbCatalogo', jinete: { id: 6182, nombre: 'Martin', apellido: 'Crespo' } }],
        }],
      }, {
        id: 5, nombre: 'Freno de Oro',
        categorias: [{
          id: 23, nombre: 'FrenoCat',
          animales: [{ id: 'exis:8', box: 17, nombre: 'FrenoCatalogo', jinete: { id: 6371, nombre: 'Lucas', apellido: 'Lopes' } }],
        }],
      }],
      morfologicas: [{
        id: 1, nombre: 'CatMorfoConJinete', tipo_aptitud: false,
        animales: [{
          id: 'pdre:1', box: 'A-1', nombre: 'CaballoMorfo',
          jinete: { id: 99, nombre: 'Carlos', apellido: 'Gomez' },
        }],
      }],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 346 })} />,
    );
    // Morfología (sub-tab default): el jinete NO se muestra en el catálogo.
    fireEvent.press(await findByText('CatMorfoConJinete'));
    await waitFor(() => expect(getByText('CaballoMorfo')).toBeTruthy());
    expect(queryByText('Jinete: Carlos Gomez')).toBeNull();
    // Corral de aparte: el jinete sí es parte del dato.
    fireEvent.press(getByText('Corral de aparte'));
    fireEvent.press(await findByText('A'));
    await waitFor(() => expect(getByText('CorralCatalogo')).toBeTruthy());
    expect(getByText('Jinete: Fausto Aguero')).toBeTruthy();
    expect(getByText('S.B.A. 81726 · R.P. 1327')).toBeTruthy();
    // F.Z.B. y Freno de Oro: también muestran el jinete.
    fireEvent.press(getByText('F.Z.B.'));
    fireEvent.press(await findByText('FzbCat'));
    await waitFor(() => expect(getByText('Jinete: Martin Crespo')).toBeTruthy());
    fireEvent.press(getByText('Freno de Oro'));
    fireEvent.press(await findByText('FrenoCat'));
    await waitFor(() => expect(getByText('Jinete: Lucas Lopes')).toBeTruthy());
  });

  test('catálogo de aparte campero: equipos con nombre y sus animales con jinete', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 348 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 6, nombre: 'Aparte Campero',
        categorias: [{
          id: 15, nombre: 'A',
          equipos: [{
            equipo: { id: 4194, nombre: 'El Charco' },
            animales: [
              { id: 'exis:1', box: 28, nombre: 'AparteCat Uno', sba: 109229, rp: 3725, jinete: { nombre: 'Paulino', apellido: 'Castaño' } },
              { id: 'pdre:2', box: 7, nombre: 'AparteCat Dos', jinete: { nombre: 'German', apellido: 'Lopez' } },
            ],
          }],
        }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 348 })} />,
    );
    // Card de la categoría con conteo de equipos, colapsado.
    expect(await findByText('A')).toBeTruthy();
    expect(getByText('1 equipo')).toBeTruthy();
    expect(queryByText('AparteCat Uno')).toBeNull();
    fireEvent.press(getByText('A'));
    await waitFor(() => expect(getByText('AparteCat Uno')).toBeTruthy());
    // Header del equipo + animales con datos y jinete.
    expect(getByText('Equipo El Charco')).toBeTruthy();
    expect(getByText('S.B.A. 109229 · R.P. 3725')).toBeTruthy();
    expect(getByText('Jinete: Paulino Castaño')).toBeTruthy();
    expect(getByText('AparteCat Dos')).toBeTruthy();
    expect(getByText('Jinete: German Lopez')).toBeTruthy();
  });

  test('catálogo: Freno de Oro y Copa Incentivo comparten id de prueba pero son sub-tabs distintas', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 354 }));
    // La API parte la prueba 5 en dos entradas con el MISMO id; se distinguen
    // por nombre. Elegir la segunda tiene que mostrar SUS categorías.
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 5, nombre: 'Freno de Oro',
        categorias: [{ id: 23, nombre: 'Hembras', animales: [{ id: 'exis:1', nombre: 'Freno Animal' }] }],
      }, {
        id: 5, nombre: 'Copa Incentivo de Oro',
        categorias: [{ id: 34, nombre: 'Copa Incentivo de Oro \u0096 Jinetes menores', animales: [{ id: 'exis:2', nombre: 'Cio Animal', jinete: { nombre: 'Pilar', apellido: 'Campagna' } }] }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 354 })} />,
    );
    // Sub-tab default: Freno de Oro con sus categorías.
    expect(await findByText('Hembras')).toBeTruthy();
    // Cambiar a Copa Incentivo muestra las suyas (con el prefijo recortado y
    // el guion cp1252 limpio) y el jinete al abrir.
    fireEvent.press(getByText('Copa Incentivo de Oro'));
    expect(await findByText('Jinetes menores')).toBeTruthy();
    expect(queryByText('Hembras')).toBeNull();
    fireEvent.press(getByText('Jinetes menores'));
    await waitFor(() => expect(getByText('Cio Animal')).toBeTruthy());
    expect(getByText('Jinete: Pilar Campagna')).toBeTruthy();
  });

  test('resultados con paleteada: sub-tab propia con el shape de rodeos', async () => {
    const nav = navStub();
    fetchEvento.mockResolvedValueOnce(evento({ id: 355 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    const yunta = {
      puesto: { general: 1 },
      totales: { dia1: 90, dia2: 85 },
      animales: [{ id: 'pdre:1', nombre: 'Pale Animal', jinete: { nombre: 'Juan', apellido: 'Pérez' } }],
    };
    fetchEventoResultados.mockResolvedValueOnce({
      paleteada: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Paleteada' },
          categoria: { id: 400, nombre: 'Paleteada Campera' },
          clasificacion: 'Final',
          yuntas: [yunta],
        }],
      },
    });
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={nav} route={routeStub({ id: 355 })} />,
    );
    expect(await findByText('Paleteada')).toBeTruthy(); // sub-tab
    fireEvent.press(await findByText('Paleteada Campera · Final'));
    fireEvent.press(await findByText('Pale Animal'));
    expect(nav.navigate).toHaveBeenCalledWith('ResultDetail', expect.objectContaining({
      eventoId: 355,
      prueba: 'rodeos',
      pruebaNombre: 'Paleteada',
      yunta,
    }));
  });

  test('catálogo de rodeo: lista las yuntas con sus animales y jinetes', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 7 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 2, nombre: 'Rodeos',
        categorias: [{
          id: 312, nombre: 'Categ. 19 - Final Adulta',
          yuntas: [{
            orden: 1,
            animales: [
              { id: 'pdre:1', box: 'A-15', nombre: 'Animal Uno', jinete: { nombre: 'Juan',  apellido: 'Pérez' } },
              { id: 'pdre:2', box: 'A-22', nombre: 'Animal Dos', jinete: { nombre: 'Ana',   apellido: 'García' } },
            ],
          }, {
            orden: 2,
            animales: [
              { id: 'pdre:3', box: 'B-3',  nombre: 'Animal Tres', jinete: { nombre: 'Luis', apellido: 'M.' } },
              { id: 'pdre:4', box: 'B-4',  nombre: 'Animal Cuatro' },
            ],
          }],
        }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 7 })} />,
    );
    // Auto-pick selecciona Catálogo. Header muestra "N yuntas" en lugar de animales.
    const accordion = await findByText('Categ. 19 - Final Adulta');
    expect(getByText('2 yuntas')).toBeTruthy();
    // Yuntas no se ven hasta abrir el acordeón.
    expect(queryByText('Animal Uno')).toBeNull();
    fireEvent.press(accordion);
    await waitFor(() => expect(getByText('Animal Uno')).toBeTruthy());
    expect(getByText('Yunta 1')).toBeTruthy();
    expect(getByText('Yunta 2')).toBeTruthy();
    expect(getByText('Animal Dos')).toBeTruthy();
    expect(getByText('Jinete: Juan Pérez')).toBeTruthy();
    expect(getByText('Jinete: Ana García')).toBeTruthy();
    expect(getByText('Animal Cuatro')).toBeTruthy();
  });

  test('catálogo rodeo: cada animal de la yunta muestra sexo, nac, pelaje, R.P., S.B.A. y jinete', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 31 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 2, nombre: 'Rodeos',
        categorias: [{
          id: 312, nombre: 'Categ. 19 - Final Adulta',
          yuntas: [{
            orden: 1,
            animales: [{
              id: 'pdre:1', box: 'A-15', nombre: 'AnimalRod',
              sexo: 'M', fecha_nacimiento: '2018-08-10', pelaje: 'Tordillo',
              rp: '111', sba: '222',
              jinete: { nombre: 'Juan', apellido: 'Pérez' },
            }],
          }],
        }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 31 })} />,
    );
    fireEvent.press(await findByText('Categ. 19 - Final Adulta'));
    await waitFor(() => expect(getByText('AnimalRod')).toBeTruthy());
    expect(getByText('M · Nac. 10/08/2018 · Tordillo')).toBeTruthy();
    expect(getByText('S.B.A. 222 · R.P. 111')).toBeTruthy();
    expect(getByText('Jinete: Juan Pérez')).toBeTruthy();
  });

  test('catálogo: categoría con clasificacion CopaEspecial muestra "Copa Especial" en vez del nombre', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 8 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 2, nombre: 'Rodeos',
        categorias: [{
          id: 50, nombre: 'Categ. Solanet 2026', clasificacion: 'CopaEspecial',
          yuntas: [{ orden: 1, animales: [{ id: 'pdre:1', nombre: 'Ganador' }] }],
        }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 8 })} />,
    );
    expect(await findByText('Copa Especial')).toBeTruthy();
    expect(queryByText('Categ. Solanet 2026')).toBeNull();
  });

  test('catálogo con animales renderea acordeón + nombre de la categoría', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 5 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 12, nombre: 'Aparte',
        categorias: [{
          id: 95, nombre: 'Cat. 17',
          animales: [{ id: 'pdre:1', nombre: 'X', box: 'A-1' }],
        }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 5 })} />,
    );
    await findByText('Expo Nacional');
    fireEvent.press(getByText('Catálogo'));
    await waitFor(() => expect(getByText('Cat. 17')).toBeTruthy());
  });

  // --- handicap de rodeos -------------------------------------------------
  // Hoy el catálogo no manda el handicap como campo: sólo viene pegado al
  // nombre del animal. Se reconoce la categoría por id (la 2 de la prueba 2).
  test('catálogo de handicap: cada jinete muestra el suyo y la yunta el total', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 901 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 2, nombre: 'Rodeos',
        categorias: [{
          id: 2, nombre: 'Handicap',
          yuntas: [{
            orden: 1,
            animales: [
              { id: 'pdre:1', box: 'A-1', nombre: 'SOÑADA PAYUCANO (-5)', jinete: { nombre: 'Juan', apellido: 'Pérez' } },
              { id: 'pdre:2', box: 'A-2', nombre: 'LACAMPANA HUINCA (-10)', jinete: { nombre: 'Ana', apellido: 'García' } },
            ],
          }],
        }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 901 })} />,
    );
    fireEvent.press(await findByText('Handicap'));
    // El sufijo del nombre se va: el handicap se muestra aparte.
    await waitFor(() => expect(getByText('SOÑADA PAYUCANO')).toBeTruthy());
    expect(queryByText('SOÑADA PAYUCANO (-5)')).toBeNull();
    expect(getByText('Jinete: Juan Pérez')).toBeTruthy();
    expect(getByText('Handicap 5')).toBeTruthy();
    expect(getByText('Jinete: Ana García')).toBeTruthy();
    expect(getByText('Handicap 10')).toBeTruthy();
    expect(getByText('Handicap total')).toBeTruthy();
    expect(getByText('15')).toBeTruthy();
  });

  test('catálogo: una categoría de rodeos que no es la de handicap no lo muestra', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 902 }));
    fetchEventoCatalogo.mockResolvedValueOnce({
      pruebas_funcionales: [{
        id: 2, nombre: 'Rodeos',
        categorias: [{
          id: 312, nombre: 'Categ. 19 - Final Adulta',
          yuntas: [{
            orden: 1,
            animales: [{ id: 'pdre:1', box: 'A-1', nombre: 'VIROLERO RENEGADA', jinete: { nombre: 'Luis', apellido: 'M.' } }],
          }],
        }],
      }],
      morfologicas: [],
    });
    fetchEventoResultados.mockResolvedValueOnce({});
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 902 })} />,
    );
    fireEvent.press(await findByText('Categ. 19 - Final Adulta'));
    await waitFor(() => expect(getByText('VIROLERO RENEGADA')).toBeTruthy());
    // Sin handicap informado un «0» sería un dato inventado.
    expect(getByText('Jinete: Luis M.')).toBeTruthy();
    expect(queryByText('Handicap total')).toBeNull();
  });

  // En resultados el handicap sí viene como campo, y la categoría viene marcada.
  test('resultados de handicap: el campo manda y el total es la suma de los dos', async () => {
    fetchEvento.mockResolvedValueOnce(evento({ id: 903 }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce({
      rodeos: {
        pruebas: [{
          prueba: { id: 2, nombre: 'Rodeos' },
          categoria: { id: 2, nombre: 'Handicap', handicap: true },
          clasificacion: 'Final',
          yuntas: [{
            puesto: { general: 1 },
            totales: { dia1: 88, dia2: 86, handicap: { dia1: 15, dia2: 15 } },
            animales: [
              { id: 'pdre:1', nombre: 'SOÑADA PAYUCANO (-5)', handicap: { dia1: 5, dia2: 5 }, jinete: { nombre: 'Juan', apellido: 'Pérez' } },
              { id: 'pdre:2', nombre: 'LACAMPANA HUINCA (-10)', handicap: { dia1: 10, dia2: 10 }, jinete: { nombre: 'Ana', apellido: 'García' } },
            ],
          }],
        }],
      },
    });
    const { findByText, getByText, queryByText } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 903 })} />,
    );
    fireEvent.press(await findByText('Handicap · Final'));
    await waitFor(() => expect(getByText('SOÑADA PAYUCANO')).toBeTruthy());
    expect(queryByText('SOÑADA PAYUCANO (-5)')).toBeNull();
    expect(getByText('Jinete: Juan Pérez')).toBeTruthy();
    expect(getByText('Handicap 5')).toBeTruthy();
    expect(getByText('Jinete: Ana García')).toBeTruthy();
    expect(getByText('Handicap 10')).toBeTruthy();
    expect(getByText('Handicap total')).toBeTruthy();
    expect(getByText('15')).toBeTruthy();
  });
});

describe('filasAutoridades', () => {
  test('sin autoridades, o sin la clave, no hay filas', () => {
    expect(filasAutoridades(undefined)).toEqual([]);   // la API la omite si se cae la base
    expect(filasAutoridades([])).toEqual([]);
    expect(filasAutoridades([{ id: 1, nombre: '   ', rol: 'jurado' }])).toEqual([]);
  });

  test('agrupa por rol y arma una fila por cada uno', () => {
    expect(filasAutoridades([
      { id: 1, nombre: 'Pérez, Juan', rol: 'jurado' },
      { id: 2, nombre: 'Gómez, Ana', rol: 'secretario' },
      { id: 3, nombre: 'Díaz, Luis', rol: 'jurado' },
    ])).toEqual([
      ['Jurados', 'Pérez, Juan, Díaz, Luis'],
      ['Secretarios', 'Gómez, Ana'],
    ]);
  });

  test('un rol que todavía no conocemos se rotula con su propio nombre', () => {
    expect(filasAutoridades([{ id: 1, nombre: 'Soto, Eva', rol: 'veedor' }]))
      .toEqual([['Veedor', 'Soto, Eva']]);
  });
});

// ── Cucardas ───────────────────────────────────────────────────────
// Las escarapelas del premio, al lado del resultado. El mapeo en sí vive en
// __tests__/cucardas.test.js; acá se chequea que lleguen a la pantalla y que
// los casos sin premio no dibujen ninguna.
describe('EventDetailScreen · cucardas', () => {
  const soloResultados = (id, resultados) => {
    fetchEvento.mockResolvedValueOnce(evento({ id }));
    fetchEventoCatalogo.mockResolvedValueOnce({ pruebas_funcionales: [], morfologicas: [] });
    fetchEventoResultados.mockResolvedValueOnce(resultados);
  };

  test('morfología: cada premio lleva su cucarda y el «Sin Premio» no', async () => {
    soloResultados(7101, {
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Categ. 17',
          subcategorias: [{ numero: 1, premios: [
            { animal: { id: 'pdre:1', nombre: 'Primero', box: 'A-1' }, premio: { id: 9, nombre: 'Primer Premio', tipo_id: 3, tipo_nombre: 'Premios' } },
            { animal: { id: 'pdre:2', nombre: 'Mencion', box: 'A-2' }, premio: { id: 13, nombre: 'Primer Mención', tipo_id: 4, tipo_nombre: 'Menciones' } },
            { animal: { id: 'pdre:3', nombre: 'NoPremio', box: 'A-3' }, premio: { id: 17, nombre: 'Sin Premio', tipo_id: 5, tipo_nombre: 'Sin Premio' } },
          ] }],
        }],
      },
    });
    const { findByText, getByText, getByTestId, queryAllByTestId } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 7101 })} />,
    );
    fireEvent.press(await findByText('Categ. 17'));
    await waitFor(() => expect(getByText('Primero')).toBeTruthy());
    expect(getByTestId('cucarda-premio-1')).toBeTruthy();
    expect(getByTestId('cucarda-mencion-1')).toBeTruthy();
    // Tres animales, dos cucardas: el «Sin Premio» no premió.
    expect(queryAllByTestId(/^cucarda-/)).toHaveLength(2);
  });

  test('gran campeonato: la cucarda la elige el id, no el nombre repetido', async () => {
    soloResultados(7102, {
      morfologia: {
        gran_campeonato: [{ sexo: 'M', resultados: [
          { animal: { id: 'pdre:1', nombre: 'GranCampeon', box: 'A-1' }, premio: { id: 1, nombre: 'Gran Campeón', tipo_id: 1 } },
          { animal: { id: 'pdre:3', nombre: 'TercerMejorExpo', box: 'A-3' }, premio: { id: 3, nombre: 'Tercer Mejor', tipo_id: 1 } },
        ] }],
      },
    });
    const { findByText, getByText, getByTestId, queryByTestId } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 7102 })} />,
    );
    fireEvent.press(await findByText('Machos'));
    await waitFor(() => expect(getByText('GranCampeon')).toBeTruthy());
    expect(getByTestId('cucarda-gran-campeon')).toBeTruthy();
    expect(getByTestId('cucarda-gran-tercer-mejor')).toBeTruthy();
    expect(queryByTestId('cucarda-tercer-mejor')).toBeNull();   // ésa es la del campeonato
  });

  test('ausentes y rechazados no llevan cucarda', async () => {
    soloResultados(7103, {
      morfologia: {
        categorias: [{
          id: 1, nombre: 'Categ. 17',
          subcategorias: [{ numero: 1, premios: [
            { animal: { id: 'pdre:1', nombre: 'NoPremio', box: 'A-1' }, premio: { id: 17, nombre: 'Sin Premio', tipo_id: 5, tipo_nombre: 'Sin Premio' } },
          ] }],
          ausentes: [{ animal: { id: 'pdre:a', nombre: 'Faltó', box: 'A-9' } }],
          rechazados: [{ animal: { id: 'pdre:r', nombre: 'Rechazado', box: 'A-8' }, rechazo: { observaciones: 'Cojera' } }],
        }],
      },
    });
    const { findByText, getByText, queryAllByTestId } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 7103 })} />,
    );
    fireEvent.press(await findByText('Categ. 17'));
    await waitFor(() => expect(getByText('Faltó')).toBeTruthy());
    expect(queryAllByTestId(/^cucarda-/)).toHaveLength(0);
  });

  test('funcionales: la final lleva cucarda, la clasificatoria no', async () => {
    soloResultados(7104, {
      rodeos: {
        pruebas: [
          {
            prueba: { id: 2, nombre: 'Rodeos' }, categoria: { id: 1, nombre: 'Categ. 19' },
            clasificacion: 'Final',
            yuntas: [{ puesto: { general: 1 }, totales: { dia1: 88, dia2: 86 }, animales: [{ id: 'pdre:1', nombre: 'YuntaFinal' }] }],
          },
          {
            prueba: { id: 2, nombre: 'Rodeos' }, categoria: { id: 2, nombre: 'Categ. 20' },
            clasificacion: 'Clasificatoria',
            yuntas: [{ orden: 1, totales: { dia1: 40 }, animales: [{ id: 'pdre:2', nombre: 'YuntaClasi' }] }],
          },
        ],
      },
    });
    const { findByText, getByText, getByTestId, queryAllByTestId } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 7104 })} />,
    );
    fireEvent.press(await findByText('Categ. 19 · Final'));
    await waitFor(() => expect(getByText('YuntaFinal')).toBeTruthy());
    expect(getByTestId('cucarda-func-campeon')).toBeTruthy();
    fireEvent.press(getByText('Categ. 20 · Clasificatoria'));
    await waitFor(() => expect(getByText('YuntaClasi')).toBeTruthy());
    expect(queryAllByTestId(/^cucarda-/)).toHaveLength(1);   // sigue siendo sólo la de la final
  });

  test('la cucarda de cuarto funcional es sólo del Freno de Oro', async () => {
    soloResultados(7105, {
      freno_oro: {
        pruebas: [{
          prueba: { id: 4, nombre: 'Freno de Oro' }, categoria: { id: 1, nombre: 'A' },
          clasificacion: 'Final',
          resultados: [
            { puesto: 1, total: 20, animal: { id: 'exis:1', nombre: 'FrenoUno' } },
            { puesto: 4, total: 17, animal: { id: 'exis:4', nombre: 'FrenoCuatro' } },
          ],
        }],
      },
      fzb: {
        pruebas: [{
          prueba: { id: 5, nombre: 'F.Z.B.' }, categoria: { id: 2, nombre: 'B' },
          clasificacion: 'Final',
          resultados: [{ puesto: 4, total: 10, animal: { id: 'exis:9', nombre: 'FzbCuatro' } }],
        }],
      },
    });
    const { findByText, getByText, getByTestId, queryByTestId } = render(
      <EventDetailScreen t={T} navigation={navStub()} route={routeStub({ id: 7105 })} />,
    );
    // La sub-tab que abre sola es F.Z.B. (va antes en la lista de pruebas).
    fireEvent.press(await findByText('Freno de Oro'));
    fireEvent.press(await findByText('Categoría A · Final'));
    await waitFor(() => expect(getByText('FrenoUno')).toBeTruthy());
    expect(getByTestId('cucarda-func-campeon')).toBeTruthy();
    expect(getByTestId('cucarda-func-cuarto')).toBeTruthy();
    // La misma cuarta posición en F.Z.B. no lleva ninguna.
    fireEvent.press(getByText('F.Z.B.'));
    fireEvent.press(await findByText('Categoría B · Final'));
    await waitFor(() => expect(getByText('FzbCuatro')).toBeTruthy());
    expect(queryByTestId('cucarda-func-cuarto')).toBeNull();
  });
});
