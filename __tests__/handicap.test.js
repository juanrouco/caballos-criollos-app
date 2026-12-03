import {
  esCategoriaHandicap,
  separarHandicap,
  animalConHandicap,
  handicapDeYunta,
} from '../src/handicap';

// El handicap de Rodeos llega de dos formas distintas: en resultados como
// campo, y en el catálogo sólo pegado al nombre del animal. Estos tests fijan
// las dos lecturas y la suma, que es lo que las pantallas muestran.
describe('handicap de rodeos', () => {
  describe('reconocer la categoría', () => {
    test('el flag de resultados alcanza', () => {
      expect(esCategoriaHandicap({ id: 2, nombre: 'Handicap', handicap: true }, 2)).toBe(true);
    });

    test('sin flag, vale la categoría 2 de la prueba Rodeos', () => {
      // Es lo único que hay en el catálogo, que no manda el flag.
      expect(esCategoriaHandicap({ id: 2, nombre: 'Handicap' }, 2)).toBe(true);
    });

    test('la categoría 2 de otra prueba no es handicap', () => {
      expect(esCategoriaHandicap({ id: 2, nombre: 'B' }, 3)).toBe(false);
    });

    test('otra categoría de Rodeos tampoco: Paleteada comparte la prueba', () => {
      expect(esCategoriaHandicap({ id: 31, nombre: 'Paleteada Campera' }, 2)).toBe(false);
    });

    test('sin categoría, no', () => {
      expect(esCategoriaHandicap(null, 2)).toBe(false);
      expect(esCategoriaHandicap(undefined, undefined)).toBe(false);
    });
  });

  describe('el sufijo del nombre', () => {
    test('«(-5)» es handicap 5, y el nombre queda limpio', () => {
      expect(separarHandicap('MAYACO LA MILONGA (-5)')).toEqual({ nombre: 'MAYACO LA MILONGA', handicap: 5 });
    });

    test('«(+5)» es -5: el signo del sufijo es el de la resta, no el del handicap', () => {
      expect(separarHandicap('UN ANIMAL (+5)')).toEqual({ nombre: 'UN ANIMAL', handicap: -5 });
    });

    test('de dos dígitos también', () => {
      expect(separarHandicap('CONTRAFUEGO ACACIA (-15)')).toEqual({ nombre: 'CONTRAFUEGO ACACIA', handicap: 15 });
    });

    test('sin sufijo, el nombre entero y sin handicap', () => {
      expect(separarHandicap('VIROLERO RENEGADA')).toEqual({ nombre: 'VIROLERO RENEGADA', handicap: null });
    });

    test('un paréntesis que no es el sufijo se queda donde está', () => {
      expect(separarHandicap('ALGO (A) MAS')).toEqual({ nombre: 'ALGO (A) MAS', handicap: null });
      expect(separarHandicap('ALGO (5)')).toEqual({ nombre: 'ALGO (5)', handicap: null });
    });

    test('sin nombre no se rompe', () => {
      expect(separarHandicap(null)).toEqual({ nombre: '', handicap: null });
      expect(separarHandicap(undefined)).toEqual({ nombre: '', handicap: null });
    });
  });

  describe('el handicap de un animal', () => {
    test('en resultados gana el campo, y el nombre igual se limpia', () => {
      // El backend manda las dos cosas; el campo es el dato, el sufijo es el
      // parche que la app ya no necesita mostrar.
      expect(animalConHandicap({ nombre: 'SOÑADA PAYUCANO (-5)', handicap: { dia1: 5, dia2: 5 } }))
        .toEqual({ nombre: 'SOÑADA PAYUCANO', handicap: 5 });
    });

    test('en el catálogo, donde no hay campo, sale del nombre', () => {
      expect(animalConHandicap({ nombre: 'MAYACO LA MILONGA (-5)' }))
        .toEqual({ nombre: 'MAYACO LA MILONGA', handicap: 5 });
    });

    test('un cero del campo es un cero, no un «no informado»', () => {
      expect(animalConHandicap({ nombre: 'SIN HANDICAP', handicap: { dia1: 0, dia2: 0 } }))
        .toEqual({ nombre: 'SIN HANDICAP', handicap: 0 });
    });

    test('con el campo en null cae al nombre', () => {
      // CopaEspecial manda `handicap: null`, y ahí tampoco hay sufijo.
      expect(animalConHandicap({ nombre: 'UNA YEGUA', handicap: null }))
        .toEqual({ nombre: 'UNA YEGUA', handicap: null });
    });
  });

  describe('el total de la yunta', () => {
    test('suma el de los dos jinetes', () => {
      // La yunta 1 del evento 2411: 5 + 10 = 15, igual que el
      // `totales.handicap.dia1` que manda la API.
      expect(handicapDeYunta([
        { nombre: 'SOÑADA PAYUCANO (-5)', handicap: { dia1: 5, dia2: 5 } },
        { nombre: 'LACAMPANA HUINCA (-10)', handicap: { dia1: 10, dia2: 10 } },
      ])).toBe(15);
    });

    test('un jinete sin handicap suma cero, no rompe la suma', () => {
      // Pasa de verdad: en el catálogo del 2411 hay yuntas con un solo sufijo.
      expect(handicapDeYunta([
        { nombre: 'CARA CARA AÑA SAL GRUESA (-5)' },
        { nombre: 'VIROLERO RENEGADA' },
      ])).toBe(5);
    });

    test('un handicap negativo resta', () => {
      expect(handicapDeYunta([{ nombre: 'A (+5)' }, { nombre: 'B (-10)' }])).toBe(5);
    });

    test('sin animales da cero', () => {
      expect(handicapDeYunta([])).toBe(0);
      expect(handicapDeYunta(null)).toBe(0);
    });
  });
});
