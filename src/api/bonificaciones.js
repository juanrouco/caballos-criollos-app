// «Mis bonificaciones»: lo que la cuenta ve de las bonificaciones del canon de
// jinete. Contrato en docs/README.md §`GET /perfil/bonificaciones`.
//
// Tres cosas de acá que son contrato y no estilo:
//
//   · **No recibe parámetros.** Todo sale del token: un `?id=` se ignora. Así
//     que no hay forma de pedir las bonificaciones de otro.
//   · **La categoría es sólo de los socios de la cuenta.** El socio de un
//     pedido no la trae (puede ser el socio de otra persona) y la app no la
//     infiere ni la muestra.
//   · **`estado` y `vigente` son dos cosas distintas.** `bonificado` dice que
//     la Asociación aceptó el pedido; `vigente: false` dice que después se dio
//     de baja. Un pedido bonificado y no vigente no es un rechazo.

import { apiGetAuth } from './client';
import { fixCp1252 } from '../format';
import { mapSocio } from './socios';

export function fetchBonificaciones() {
  return apiGetAuth('/perfil/bonificaciones');
}

// Igual que en `socios.js`: lo que no vino es null y no el cero de `Number()`.
const entero = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const texto = (s) => (s ? fixCp1252(String(s)) : null);

export const VINCULOS_TEXTO = {
  padre_madre: 'Padre / madre',
  conyuge: 'Cónyuge',
  hijo: 'Hijo / hija',
  empleado: 'Empleado',
};

const mapJineteBonificado = (j) => ({
  id: entero(j?.id),
  apellido: texto(j?.apellido),
  nombre: texto(j?.nombre),
  vinculo: j?.vinculo || null,
  // El texto lo manda el servidor; el mapa de acá es el respaldo para un
  // vínculo viejo que llegue sin él.
  vinculoTexto: texto(j?.vinculo_texto) || VINCULOS_TEXTO[j?.vinculo] || null,
  edad: entero(j?.edad),
  desde: j?.desde || null,
});

// `menores` es `sin_limite` o `no_admite`, no un número: la categoría que no
// admite menores viene además con `mayores_total` en 0.
const mapCupo = (c) => ({
  mayoresUsados: entero(c?.mayores_usados) ?? 0,
  mayoresTotal: entero(c?.mayores_total) ?? 0,
  menores: c?.menores === 'sin_limite' ? 'sin_limite' : 'no_admite',
});

const mapSocioBonificaciones = (s) => ({
  ...mapSocio(s),
  categoria: texto(s?.categoria),
  cupo: mapCupo(s?.cupo),
  jinetes: (Array.isArray(s?.jinetes) ? s.jinetes : []).map(mapJineteBonificado),
});

const mapPedido = (p) => ({
  jinete: {
    id: entero(p?.jinete?.id),
    apellido: texto(p?.jinete?.apellido),
    nombre: texto(p?.jinete?.nombre),
  },
  // `null` cuando el pedido se cargó sin socio (la app vieja): es un dato, no
  // un error, y la pantalla lo dice.
  socio: p?.socio ? mapSocio(p.socio) : null,
  vinculo: p?.vinculo || null,
  vinculoTexto: VINCULOS_TEXTO[p?.vinculo] || null,
  fechaAlta: p?.fecha_alta || null,
  // 'pendiente' | 'bonificado' | 'rechazado' | 'resuelto'
  estado: p?.estado || null,
  // Texto libre de la administración; sólo viene en `rechazado`.
  motivo: texto(p?.motivo),
  fechaResolucion: p?.fecha_resolucion || null,
  // Sólo en `bonificado`: `false` si la bonificación se dio de baja después.
  vigente: typeof p?.vigente === 'boolean' ? p.vigente : null,
});

export function mapBonificaciones(r) {
  return {
    socios: (Array.isArray(r?.socios) ? r.socios : []).map(mapSocioBonificaciones),
    pedidos: (Array.isArray(r?.pedidos) ? r.pedidos : []).map(mapPedido),
  };
}
