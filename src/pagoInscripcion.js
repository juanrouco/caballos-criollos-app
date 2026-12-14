// El costo de una inscripción y su estado de pago.
//
// La API lo manda en `pago` (plan del backend `docs/plan-pago-en-alta.md`,
// piezas B-1/B-2/B-3): el importe de ESA inscripción, el estado contable, el
// vencimiento y —en el 201 del alta y en el detalle— los textos de pago.
// `pago` en null es «no hay nada que mostrar»: sin costo, un reemplazo, o una
// inscripción anulada o rechazada (R-2 del plan). Un importe 0 no llega como
// pago con total 0: llega como `pago: null`, así que «no hay que pagar nada a
// la ACCC» es justamente la ausencia.
//
// El estado de evento entero va aparte, en `a_abonar` del grupo de `abiertas`:
// lo que el socio debe por el evento sumando sólo las inscripciones que cargó
// él. Sirve cuando hay más de una inscripción o un pago parcial; con una sola
// repetiría el importe de la fila, así que se muestra sólo si es mayor (D-2).

// Los tres estados con los que la ACCC espera plata: son los que llevan los
// textos de pago (mensaje + datos bancarios). El backend decide lo mismo con
// `mostrar_textos`, pero en el listado los textos vienen una vez por evento y
// no por inscripción, así que la pantalla igual tiene que saber qué filas los
// necesitan.
export const ESTADOS_IMPAGOS = ['pendiente', 'vencida', 'pago_menor', 'fuera_de_control'];

// `fuera_de_control` es una impaga sin control de plazo: para el socio es una
// pendiente sin fecha (D-4), y el backend no le pone nombre (el `switch` de
// `PagoInscripcion::EstadoNombre` no lo cubre y devuelve ''). El resto de los
// nombres los pone el servidor —es la redacción oficial, con los montos y la
// fecha ya formateados— y esta tabla es sólo el respaldo si llega vacío.
const NOMBRES = {
  pendiente: 'Pendiente de pago',
  vencida: 'Pago vencido',
  pagada: 'Pago',
  pago_menor: 'Pago parcial',
  bonificada: 'Bonificado',
  a_confirmar: 'Importe a confirmar por la ACCC',
  fuera_de_control: 'Pendiente de pago',
};

export function nombreEstadoPago(pago) {
  if (!pago) return null;
  return pago.estadoNombre || NOMBRES[pago.estado] || null;
}

// Para pintar: rojo lo vencido, acento lo que se espera cobrar, verde lo
// cobrado, apagado lo que no depende del socio.
export function tonoEstadoPago(pago) {
  switch (pago?.estado) {
    case 'vencida': return 'alerta';
    case 'pagada': case 'bonificada': return 'ok';
    case 'a_confirmar': return 'mute';
    default: return 'accent';
  }
}

export function hayQuePagar(pago) {
  return !!pago && ESTADOS_IMPAGOS.includes(pago.estado);
}

// Centavos a la vista: '$ 1.255,50', como los arma la web (`number_format($c /
// 100, 2, ',', '.')` en `ContabilidadInscripciones::Pesos`). Siempre con los
// dos decimales, así el importe que pinta la app y el que viene dentro de
// `estado_nombre` («Parcial (abonado $ 1.000,00 de $ 1.255,50)») se leen igual.
//
// No se reusa el `formatMonto` de los pagos de jinete: ése trunca a pesos
// enteros a propósito (Mercado Pago cobra importes redondos) y acá los
// centavos son parte del importe.
export function formatPesos(n) {
  if (!Number.isFinite(n)) return '';
  const neg = n < 0;
  const centavos = Math.round(Math.abs(n) * 100);
  const entero = String(Math.trunc(centavos / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const resto = String(centavos % 100).padStart(2, '0');
  return `${neg ? '-' : ''}$ ${entero},${resto}`;
}

// El total pendiente del evento, sólo si dice algo más que los importes ya
// listados (D-2). `importes` son los de las inscripciones que se están
// mostrando: con una sola fila de $1.000 y un saldo de $1.000 el total
// repetiría el importe; con dos filas, o con un pago parcial, no.
export function saldoDelEvento(aAbonar, importes = []) {
  if (!aAbonar?.mostrar?.saldo) return null;
  const saldo = aAbonar.saldo;
  if (!Number.isFinite(saldo) || saldo <= 0) return null;
  const mayor = importes.filter((x) => Number.isFinite(x)).reduce((a, b) => Math.max(a, b), 0);
  return saldo > mayor ? saldo : null;
}

// «1 prueba en lista de espera» con su monto, cuando el servidor dice que hay
// que avisarlo. Las pruebas en espera no suman al total: si corren, el importe
// cambia. `enEspera` en null es el caso de las inscripciones viejas, de antes
// de la sobretasa: se sabe que hay, no cuánto.
export function textoEspera(aAbonar) {
  if (!aAbonar?.mostrar?.espera) return null;
  const n = aAbonar.pruebasEnEspera;
  if (!Number.isFinite(n) || n <= 0) return null;
  const cuantas = n === 1 ? '1 prueba' : `${n} pruebas`;
  const monto = Number.isFinite(aAbonar.enEspera) && aAbonar.enEspera > 0
    ? ` por ${formatPesos(aAbonar.enEspera)}`
    : '';
  return `${cuantas} en lista de espera${monto}: no se suman al total hasta que la organización confirme el lugar.`;
}
