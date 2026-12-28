// Buscador de socios del padrón, para el pedido de bonificación del alta de
// jinete. Contrato en docs/README.md §`POST /socios/buscar`.
//
// Cuatro cosas de acá que son contrato y no estilo:
//
//   · **Cada llamado gasta cupo.** La cuenta tiene 60 búsquedas cada 10 minutos
//     y 200 cada 24 horas, contadas junto con las de la web, y el llamado de
//     `texto` vacío también cuenta. Por eso la pantalla busca con pausa y
//     nunca en cada tecla, y por eso `valeBuscar` filtra antes de salir.
//   · **Con menos de 3 letras el servidor no busca** (devuelve `resultados`
//     vacío): gastar el viaje sería gastar cupo al pedo. Los dígitos solos son
//     otra cosa — un número de socio o de propietario de SRA, que se busca
//     exacto — así que ésos sí valen desde el primero.
//   · **Lo que se manda después en el alta es el `id`**, nunca el número: un
//     número de socio puede estar repetido en el padrón (dos socios distintos),
//     y el `id` no es ambiguo.
//   · **Los sugeridos vienen siempre**, haya o no texto: el socio de la cuenta
//     y los de sus propietarios empadronados. `elegido` sólo viene cuando hay
//     exactamente uno, y es el que la pantalla preselecciona.

import { apiPostAuth } from './client';
import { fixCp1252 } from '../format';

// Tope del contrato para `texto`; más largo es un 400.
export const MAX_TEXTO = 64;

export function buscarSocios(texto) {
  return apiPostAuth('/socios/buscar', { texto: String(texto ?? '').slice(0, MAX_TEXTO) });
}

// ¿Este texto puede traer algo? Un pedido que el servidor no va a responder
// igual gasta cupo, así que se mira acá antes de salir. Vacío = sí, porque ése
// es el llamado que trae los sugeridos al abrir el campo.
export function valeBuscar(texto) {
  const s = String(texto ?? '').trim();
  if (!s) return true;
  if (/^\d+$/.test(s)) return true;
  return s.length >= 3;
}

// `null`, `undefined` y `''` son «no vino», no el cero que devuelve `Number()`:
// `elegido: null` (ninguno, o varios) no puede quedar como el socio 0.
const entero = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

// Los nombres del padrón son legacy y pueden traer bytes de cp1252, como en el
// resto de la app.
export function mapSocio(s) {
  if (!s) return null;
  return {
    id: entero(s.id),
    numero: s.numero != null ? String(s.numero) : null,
    nombre: s.nombre ? fixCp1252(String(s.nombre)) : null,
  };
}

export function mapBusquedaSocios(r) {
  const lista = (v) => (Array.isArray(v) ? v : []).map(mapSocio).filter((s) => s && s.id);
  return {
    sugeridos: lista(r?.sugeridos),
    // `null` cuando no hay ninguno o hay varios: ahí elige el usuario.
    elegido: entero(r?.elegido),
    resultados: lista(r?.resultados),
  };
}
