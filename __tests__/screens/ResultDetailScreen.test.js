import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

jest.mock('../../src/api', () => ({
  fetchResultadoDetalle: jest.fn(),
}));

import ResultDetailScreen from '../../src/screens/ResultDetailScreen';
import { fetchResultadoDetalle } from '../../src/api';

const { T, navStub, routeStub } = require('../helpers');

const PARAMS = {
  eventoId: 2159,
  prueba: 'fzb',
  pruebaNombre: 'F.Z.B.',
  categoriaTitle: 'Categoría C Inicial · Clasificatoria',
  resultado: {
    puesto: 1,
    total: 45,
    animal: {
      id: 'exis:117453', box: 45, nombre: 'CRUZ DIABLO LA TARDECITA',
      sba: 95832, rp: 294, sexo: 'H', fecha_nacimiento: '2016-11-04',
      pelaje: 'LOBUNO\r', cabania: 'LA BAGUALA',
      jinete: { id: 6182, nombre: 'MARTIN FELIX', apellido: 'CRESPO' },
    },
  },
};

const DETALLE_RESP = {
  prueba: { id: 1, nombre: 'F.Z.B.' },
  total: 45,
  detalle: {
    rubros: {
      morfologia: 0, andares: 6.5, rayada: 6, troya: 7, ocho: 7.5,
      volapie: 4.5, vuelta: 5.5, desmontar: 3, retroceso: 5,
    },
    total: 45,
  },
};

beforeEach(() => {
  fetchResultadoDetalle.mockReset();
  fetchResultadoDetalle.mockResolvedValue(DETALLE_RESP);
});

describe('ResultDetailScreen', () => {
  test('muestra prueba, categoría, puesto, puntaje y la ficha del animal', async () => {
    const { getByText, findByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub(PARAMS)} />,
    );
    expect(getByText('F.Z.B.')).toBeTruthy();
    expect(getByText('Categoría C Inicial · Clasificatoria')).toBeTruthy();
    expect(getByText('1°')).toBeTruthy();
    expect(getByText('1° de la categoría')).toBeTruthy();
    expect(getByText('PUNTOS')).toBeTruthy();
    expect(getByText('CRUZ DIABLO LA TARDECITA')).toBeTruthy();
    expect(getByText('S.B.A. 95832 · R.P. 294')).toBeTruthy();
    expect(getByText('H · Nac. 04/11/2016 · LOBUNO')).toBeTruthy();
    // Datos de la corrida
    await findByText('Cabaña');
    expect(getByText('LA BAGUALA')).toBeTruthy();
    expect(getByText('Jinete')).toBeTruthy();
    expect(getByText('MARTIN FELIX CRESPO')).toBeTruthy();
  });

  test('pide el desagregado y muestra la planilla con los 9 rubros y el total', async () => {
    const { findByText, getByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub(PARAMS)} />,
    );
    expect(await findByText('Planilla')).toBeTruthy();
    expect(fetchResultadoDetalle).toHaveBeenCalledWith(2159, 'fzb', 'exis:117453');
    expect(getByText('Morfología')).toBeTruthy();
    expect(getByText('Andares')).toBeTruthy();
    expect(getByText('6.5')).toBeTruthy();
    expect(getByText('Volapié')).toBeTruthy();
    expect(getByText('4.5')).toBeTruthy();
    expect(getByText('Vuelta s/patas')).toBeTruthy();
    expect(getByText('Desmontar y montar')).toBeTruthy();
    expect(getByText('Retroceso')).toBeTruthy();
    expect(getByText('Total')).toBeTruthy();
  });

  test('si el desagregado falla, la pantalla sigue mostrando el resto', async () => {
    fetchResultadoDetalle.mockRejectedValueOnce(new Error('500'));
    const { findByText, queryByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub(PARAMS)} />,
    );
    await findByText('Cabaña');
    expect(queryByText('Planilla')).toBeNull();
  });

  test('tocar la ficha del animal abre HorseDetail (pedigree)', async () => {
    const nav = navStub();
    const { getByText, findByText } = render(
      <ResultDetailScreen t={T} navigation={nav} route={routeStub(PARAMS)} />,
    );
    await findByText('Planilla');
    fireEvent.press(getByText('Ver pedigree'));
    expect(nav.navigate).toHaveBeenCalledWith('HorseDetail', { id: 'exis:117453' });
  });

  test('corral de aparte (Final): planilla por días con las 3 vacas, morfología y totales', async () => {
    fetchResultadoDetalle.mockResolvedValueOnce({
      prueba: { id: 3, nombre: 'Corral de aparte' },
      clasificacion: 'Final',
      total: 36.5,
      detalle: {
        rondas: [
          {
            ronda: 1,
            apartes: [
              { aparte: 8, apretadas: [1, 2], subtotal: 11 },
              { aparte: 6.5, apretadas: [0, 2], subtotal: 8.5 },
              { aparte: 0, apretadas: [0, 0], subtotal: 0 },
            ],
            morfologia: 0, total: 19.5, puesto: null,
          },
          {
            ronda: 2,
            apartes: [{ aparte: 6, apretadas: [3, 1], subtotal: 10 }],
            morfologia: null, total: 17, puesto: null,
          },
          {
            // Ronda sin nada corrido → no se muestra.
            ronda: 3,
            apartes: [{ aparte: null, apretadas: [null, null], subtotal: null }],
            morfologia: null, total: 0, puesto: null,
          },
        ],
        total: 36.5,
      },
    });
    const { findByText, getByText, queryByText, getAllByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub({ ...PARAMS, prueba: 'corral_aparte' })} />,
    );
    expect(await findByText('Planilla')).toBeTruthy();
    expect(fetchResultadoDetalle).toHaveBeenCalledWith(2159, 'corral_aparte', 'exis:117453');
    // Nomenclatura de la planilla del admin: Día N y N° Vaca.
    expect(getByText('Día 1')).toBeTruthy();
    expect(getByText('19.5')).toBeTruthy();            // total del día 1
    expect(getAllByText('1° Vaca').length).toBe(2);    // una por día corrido
    expect(getByText('Aparte y mant. 8 · Apretar 1 · Apretar 2')).toBeTruthy();
    expect(getByText('11')).toBeTruthy();              // total de la vaca
    expect(getByText('Morfología')).toBeTruthy();
    expect(getByText('Día 2')).toBeTruthy();
    expect(queryByText('Día 3')).toBeNull();           // sin corrida, filtrado
    expect(getByText('Total final')).toBeTruthy();
    expect(getByText('36.5')).toBeTruthy();
  });

  test('corral clasificatoria: oculta la 3° vaca y la morfología', async () => {
    fetchResultadoDetalle.mockResolvedValueOnce({
      prueba: { id: 3, nombre: 'Corral de aparte' },
      clasificacion: 'Clasificatoria',
      total: 19.5,
      detalle: {
        rondas: [{
          ronda: 1,
          apartes: [
            { aparte: 8, apretadas: [1, 2], subtotal: 11 },
            { aparte: 6.5, apretadas: [0, 2], subtotal: 8.5 },
            { aparte: 0, apretadas: [0, 0], subtotal: 0 },
          ],
          morfologia: 0, total: 19.5, puesto: null,
        }],
        total: 19.5,
      },
    });
    const { findByText, getByText, queryByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub({ ...PARAMS, prueba: 'corral_aparte' })} />,
    );
    expect(await findByText('Planilla')).toBeTruthy();
    expect(getByText('1° Vaca')).toBeTruthy();
    expect(getByText('2° Vaca')).toBeTruthy();
    expect(queryByText('3° Vaca')).toBeNull();
    expect(queryByText('Morfología')).toBeNull();
  });

  test('copa incentivo: planilla con las medias por sección y el total', async () => {
    fetchResultadoDetalle.mockResolvedValueOnce({
      prueba: { id: 5, nombre: 'Freno de Oro' },
      categoria: { id: 35, nombre: 'Copa Incentivo de Oro – Jinetes amateur' },
      clasificacion: 'Clasificatoria',
      total: 10.55,
      detalle: {
        bloques: {
          morfologia: { v1: 8, v2: null, total: 8 },
          andares: { tranco: { v1: 7, v2: null, total: 2.8 }, total: 10.35 },
          figura: { v1: 8, v2: null, total: 12 },
          esb: { vsp: { v1: 7, v2: null, total: 3.5 }, total: 9.75 },
          escaramuza: { v1: 8.5, v2: null, total: 12.75 },
          bayard: { v1: 7.5, v2: null, total: 11.25 },
          campo: { paleteada1: { v1: 6, v2: null, total: 4.5 }, total: 9.8 },
        },
        parciales: { total1: 10.117 },
        total: 10.55,
      },
    });
    const { findByText, getByText, queryByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub({ ...PARAMS, prueba: 'copa_incentivo' })} />,
    );
    expect(await findByText('Planilla')).toBeTruthy();
    expect(fetchResultadoDetalle).toHaveBeenCalledWith(2159, 'copa_incentivo', 'exis:117453');
    // Sólo las medias por sección + Total; los rubros/vueltas no se muestran.
    expect(getByText('Media Morfología')).toBeTruthy();
    expect(getByText('8')).toBeTruthy();
    expect(getByText('Media Andares')).toBeTruthy();
    expect(getByText('10.35')).toBeTruthy();
    expect(getByText('Media esb / vsp')).toBeTruthy();
    expect(getByText('9.75')).toBeTruthy();
    expect(getByText('Media Campo')).toBeTruthy();
    expect(getByText('9.8')).toBeTruthy();
    expect(getByText('Total')).toBeTruthy();
    expect(getByText('10.55')).toBeTruthy();
    expect(queryByText('Figura')).toBeNull();
    expect(queryByText('Escaramuza')).toBeNull();
    expect(queryByText('12.75')).toBeNull();
  });

  const YUNTA = {
    puesto: { general: 2, handicap: null, c: null },
    totales: { dia1: 50.5, dia2: 46 },
    handicaps: { morfologia_1: 6, morfologia_2: 8.5 },
    vacas: {
      dia1: [0, 15, 10, null, null, null, null, null, null, null, null, null],
      dia2: [8, 13, null, null, null, null, null, null, null, null, null, null],
      extras: { vaca25: 12, vaca26: null, vaca27: null },
    },
    equipo: { id: 223, nombre: 'Los Potros' },
    animales: [
      { id: 'pdre:1', nombre: 'Rodeo Uno', sba: 111, rp: 5, jinete: { nombre: 'Juan', apellido: 'Pérez' } },
      { id: 'pdre:2', nombre: 'Rodeo Dos', jinete: { nombre: 'Ana', apellido: 'García' } },
    ],
  };
  const RODEO_PARAMS = {
    eventoId: 2101,
    prueba: 'rodeos',
    pruebaNombre: 'Rodeos',
    categoriaTitle: 'Categ. 19 - Final Adulta · Final',
    clasificacion: 'Final',
    yunta: YUNTA,
  };

  test('rodeos: planilla vaca por vaca desde la yunta, sin fetch', () => {
    const nav = navStub();
    const { getByText, getAllByText, queryByText } = render(
      <ResultDetailScreen t={T} navigation={nav} route={routeStub(RODEO_PARAMS)} />,
    );
    expect(fetchResultadoDetalle).not.toHaveBeenCalled();
    // Header: puesto de la yunta + total dia1+dia2 (aparece en el header y
    // como Total final de la planilla).
    expect(getByText('2°')).toBeTruthy();
    expect(getAllByText('96.5').length).toBe(2);
    // Los dos animales con su jinete y link al pedigree.
    expect(getByText('Rodeo Uno')).toBeTruthy();
    expect(getByText('Rodeo Dos')).toBeTruthy();
    expect(getByText('Jinete: Juan Pérez')).toBeTruthy();
    // Esta categoría no corre con handicap: no se muestra ni como 0.
    expect(queryByText('Handicap total')).toBeNull();
    expect(getAllByText('Ver pedigree').length).toBe(2);
    fireEvent.press(getByText('Rodeo Uno'));
    expect(nav.navigate).toHaveBeenCalledWith('HorseDetail', { id: 'pdre:1' });
    // Planilla: vacas por día (día 2 arranca en Vaca 13), desempate y morfología.
    expect(getByText('Día 1')).toBeTruthy();
    expect(getByText('Vaca 2')).toBeTruthy();
    expect(getByText('Vaca 3')).toBeTruthy();
    expect(queryByText('Vaca 4')).toBeNull();       // null = no procesada
    expect(getByText('Día 2')).toBeTruthy();
    expect(getByText('Vaca 13')).toBeTruthy();
    expect(getByText('Vaca 14')).toBeTruthy();
    expect(getByText('Desempate (Vaca 25)')).toBeTruthy();
    expect(getByText('Morfología 1')).toBeTruthy();
    expect(getByText('Morfología 2')).toBeTruthy();
    expect(getByText('Total final')).toBeTruthy();
    // Datos: el equipo de la yunta.
    expect(getByText('Equipo')).toBeTruthy();
    expect(getByText('Los Potros')).toBeTruthy();
  });

  test('rodeos clasificatoria: sin morfología ni totales, y las vacas del día 2 van del 1 al 12', () => {
    const { getByText, getAllByText, queryByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub({
        ...RODEO_PARAMS,
        categoriaTitle: 'Categ. 1 · Clasificatoria',
        clasificacion: 'Clasificatoria',
      })} />,
    );
    expect(getByText('Día 1')).toBeTruthy();
    expect(queryByText('Morfología 1')).toBeNull();
    expect(queryByText('Morfología 2')).toBeNull();
    // Sin card de puesto ni totales (las yuntas van por orden de salida).
    expect(queryByText('Puesto')).toBeNull();
    expect(queryByText('2°')).toBeNull();
    expect(queryByText('96.5')).toBeNull();
    expect(queryByText('Total final')).toBeNull();
    expect(queryByText('PUNTOS')).toBeNull();
    // Día 2 numera las vacas del 1 al 12 (los labels se repiten entre días).
    expect(getByText('Día 2')).toBeTruthy();
    expect(getAllByText('Vaca 1').length).toBe(2);
    expect(getAllByText('Vaca 2').length).toBe(2);
    expect(queryByText('Vaca 13')).toBeNull();
  });

  // El detalle no recibe la categoría: quién corre con handicap se lo dice
  // EventDetail por params (`conHandicap`).
  test('rodeos con handicap: el de cada jinete en su ficha y la suma en Datos', () => {
    const { getByText, getAllByText, queryByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub({
        ...RODEO_PARAMS,
        categoriaTitle: 'Handicap · Final',
        conHandicap: true,
        yunta: {
          ...YUNTA,
          totales: { dia1: 50.5, dia2: 46, handicap: { dia1: 15, dia2: 15 } },
          animales: [
            { id: 'pdre:1', nombre: 'SOÑADA PAYUCANO (-5)', handicap: { dia1: 5, dia2: 5 }, jinete: { nombre: 'Juan', apellido: 'Pérez' } },
            { id: 'pdre:2', nombre: 'LACAMPANA HUINCA (-10)', handicap: { dia1: 10, dia2: 10 }, jinete: { nombre: 'Ana', apellido: 'García' } },
          ],
        },
      })} />,
    );
    // El sufijo que hoy pega el backend no se muestra: el handicap va aparte.
    expect(getByText('SOÑADA PAYUCANO')).toBeTruthy();
    expect(queryByText('SOÑADA PAYUCANO (-5)')).toBeNull();
    expect(getByText('Jinete: Juan Pérez')).toBeTruthy();
    expect(getByText('Handicap 5')).toBeTruthy();
    expect(getByText('Jinete: Ana García')).toBeTruthy();
    expect(getByText('Handicap 10')).toBeTruthy();
    expect(getByText('Handicap total')).toBeTruthy();
    // 5 + 10. El otro «15» de la pantalla es la Vaca 2 del día 1.
    expect(getAllByText('15').length).toBe(2);
  });

  test('resultado sin puesto ni total no rompe (sin corrida)', async () => {
    fetchResultadoDetalle.mockResolvedValueOnce({ detalle: null });
    const { getByText, queryByText, findByText } = render(
      <ResultDetailScreen t={T} navigation={navStub()} route={routeStub({
        ...PARAMS,
        resultado: { puesto: null, total: null, animal: { id: 'exis:1', nombre: 'SinCorrida' } },
      })} />,
    );
    expect(getByText('Sin puesto')).toBeTruthy();
    expect(await findByText('SinCorrida')).toBeTruthy();
    await waitFor(() => expect(queryByText('Planilla')).toBeNull());
    expect(queryByText('PUNTOS')).toBeNull();
  });
});
