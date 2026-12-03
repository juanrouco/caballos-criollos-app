// El handicap de Rodeos: en la categoría de handicap cada jinete descuenta sus
// puntos del total de la yunta, y lo que corre es la suma de los dos.
//
// De dónde sale el número — hoy NO es lo mismo en los dos endpoints:
//
//   · RESULTADOS lo informan bien: la categoría viene marcada
//     (`categoria.handicap`) y cada animal trae `handicap: { dia1, dia2 }`.
//   · El CATÁLOGO no lo informa. Lo único que llega es el nombre del animal
//     con el sufijo « (-5)» que le pega el backend para que la app lo muestre
//     tal cual. Es provisorio: cuando el catálogo exponga el campo, lo único
//     que cambia acá es de dónde se lee.
//
// Por eso el nombre se parte SIEMPRE: con el handicap mostrado aparte, dejar
// el sufijo sería decir dos veces lo mismo.

// La categoría de handicap es la 2 de la prueba Rodeos (la 2), en todos los
// eventos. Es la misma constante del backend (RodeosHandicapApi::CATEGORIA), y
// es lo único que hay para reconocerla en el catálogo, que no manda el flag.
export const PRUEBA_RODEOS = 2;
export const CATEGORIA_HANDICAP = 2;

export function esCategoriaHandicap(categoria, pruebaId) {
  if (!categoria) return false;
  // El flag gana cuando está: es la API diciéndolo, no nosotros deduciéndolo.
  if (categoria.handicap === true) return true;
  return Number(pruebaId) === PRUEBA_RODEOS && Number(categoria.id) === CATEGORIA_HANDICAP;
}

// El sufijo del backend (RodeosHandicapApi::sufijo): « (-5)» es handicap 5 y
// « (+5)» es -5. El signo sale al revés porque lo que imprime es cuánto se
// RESTA. Sin handicap (0, null, vacío) no hay sufijo.
const SUFIJO = /\s*\(([-+])(\d+)\)\s*$/;

export function separarHandicap(nombre) {
  const s = typeof nombre === 'string' ? nombre : '';
  const m = s.match(SUFIJO);
  if (!m) return { nombre: s, handicap: null };
  return {
    nombre: s.slice(0, m.index).trimEnd(),
    handicap: Number(m[2]) * (m[1] === '-' ? 1 : -1),
  };
}

// Lo que hay que mostrar de un animal de una yunta: el nombre sin el sufijo y
// el handicap de su jinete. El campo de resultados le gana al sufijo; se usa
// `dia1`, que es el mismo día del que sale el sufijo (y en los datos reales el
// handicap no cambia entre los dos días del evento).
//
// `handicap` queda en null cuando nadie lo informó. Quién decide si eso se
// muestra como «0» es la pantalla, que es la que sabe si la categoría corre
// con handicap: en una que no, un «0» sería inventar un dato.
export function animalConHandicap(animal) {
  const { nombre, handicap: delNombre } = separarHandicap(animal?.nombre);
  const delCampo = animal?.handicap ? animal.handicap.dia1 : null;
  return { nombre, handicap: delCampo != null ? Number(delCampo) : delNombre };
}

// El total de la yunta: la suma de lo que se muestra, para que las partes y el
// total no puedan discrepar. Da lo mismo que el `totales.handicap.dia1` de la
// API — verificado contra las 26 yuntas del evento 2411.
export function handicapDeYunta(animales) {
  return (animales || []).reduce((suma, a) => suma + (animalConHandicap(a).handicap || 0), 0);
}
