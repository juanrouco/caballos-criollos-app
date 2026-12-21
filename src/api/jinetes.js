// Alta de un jinete nuevo desde la app.
// Contrato en docs/README.md §`POST /jinetes/alta`.
//
// Es la misma alta que `expositores_jinetes_add.php` en la web: la misma fila
// en `tblJinetes`, la misma regla de repetidos y los mismos tres mails. Cuatro
// cosas de acá que son contrato y no estilo:
//
//   · **Es el único endpoint del contrato que recibe archivos**, así que va por
//     `multipart/form-data` y no por JSON. El `Content-Type` lo pone el runtime
//     (ver `apiPostForm` en client.js).
//   · **El `documento` es el CUIT/CUIL**, 11 dígitos pelados y con dígito
//     verificador — no el DNI. La app lo valida antes de mandar para no gastar
//     un viaje con las dos fotos encima.
//   · **El 409 `jinete_existente` no es un fracaso**: trae el jinete que ya
//     estaba, y lo que corresponde es ofrecerle pagarle a ése.
//   · **`siguiente` decide qué va después del alta**, y lo decide el servidor
//     con la misma regla que la web. La app no la reimplementa.

import { apiPostFormAuth } from './client';
import { fixCp1252 } from '../format';
import { todayISO } from './utils';

const texto = (s) => (s ? fixCp1252(String(s)) : null);

// Los vínculos del pedido de bonificación (#434 etapa e). La clave es la del
// contrato; el rótulo, el de la web.
export const VINCULOS = [
  { id: 'padre_madre', label: 'Padre / madre' },
  { id: 'conyuge', label: 'Cónyuge' },
  { id: 'hijo', label: 'Hijo / hija' },
  { id: 'empleado', label: 'Empleado' },
];

// Un jinete menor de 18 sólo puede ir como `hijo`. La edad la vuelve a sacar el
// servidor (con la fecha de Buenos Aires) y es el que manda; acá se calcula
// para no ofrecer un vínculo que el servidor va a rechazar con un 422.
export function menorDe18(nacimientoISO, hoyISO = todayISO()) {
  const n = String(nacimientoISO ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n)) return false;
  const [a, m, d] = n.split('-').map(Number);
  // El cumpleaños número 18, como string: comparar fechas ISO evita el huso. El
  // nacido un 29/02 cumple el 01/03 (su «29/02» no existe y queda antes), que
  // es la misma regla que usa el proceso diario del backend.
  const dieciocho = `${String(a + 18).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return hoyISO < dieciocho;
}

// CUIT/CUIL: 11 dígitos y el módulo 11 del dígito verificador, la misma cuenta
// que hace el backend. Se valida acá para avisar en el campo mientras se
// escribe; el servidor la vuelve a hacer y es el que manda.
const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export function cuitValido(valor) {
  const d = String(valor ?? '').replace(/\D/g, '');
  if (d.length !== 11) return false;
  const suma = PESOS.reduce((acc, p, i) => acc + p * Number(d[i]), 0);
  const resto = suma % 11;
  // La regla de la AFIP: resto 0 → 0, resto 1 → 9, el resto → 11 - resto.
  const verificador = resto === 0 ? 0 : resto === 1 ? 9 : 11 - resto;
  return verificador === Number(d[10]);
}

// Una imagen elegida con expo-image-picker: {uri, mimeType?, fileName?}. En RN
// una parte de archivo es ese objeto literal, no un Blob: el runtime lo lee del
// `uri`. Sin `name` y `type` el backend no reconoce el archivo.
export function parteImagen(img, nombre) {
  const uri = img?.uri || '';
  const tipo = img?.mimeType || img?.type || 'image/jpeg';
  // El backend mira el CONTENIDO, no el nombre, pero el nombre igual viaja y
  // conviene que tenga una extensión coherente.
  const ext = tipo.includes('png') ? 'png' : tipo.includes('gif') ? 'gif' : 'jpg';
  return { uri, name: img?.fileName || `${nombre}.${ext}`, type: tipo };
}

// Sólo van los campos que el contrato nombra. `socio` y `bonificado` viajan
// siempre ('0' o '1') porque el default del servidor es 0 y mandarlos explícito
// hace el pedido legible en el log; `observaciones` sólo si hay algo.
//
// `socioId` y `vinculo` son el pedido de bonificación (#434 etapa e): van sólo
// con `bonificado`, y van **los dos o ninguno** — el contrato deja pasar el
// alta sin socio por la app vieja, pero uno solo es un 422. Si falta alguno no
// se manda ninguno: un pedido sin socio lo resuelve la Asociación, y un 422 que
// se come las dos fotos subidas no.
export function altaJinete({
  nombre, apellido, telefono, email, domicilio, documento, fechaNacimiento,
  socio, bonificado, socioId, vinculo, observaciones, dniFrente, dniDorso,
}) {
  const form = new FormData();
  form.append('nombre', String(nombre ?? '').trim());
  form.append('apellido', String(apellido ?? '').trim());
  form.append('telefono', String(telefono ?? '').trim());
  form.append('email', String(email ?? '').trim());
  form.append('domicilio', String(domicilio ?? '').trim());
  form.append('documento', String(documento ?? '').replace(/\D/g, ''));
  form.append('fecha_nacimiento', String(fechaNacimiento ?? '').trim());
  form.append('socio', socio ? '1' : '0');
  form.append('bonificado', bonificado ? '1' : '0');
  if (bonificado && socioId && vinculo) {
    form.append('socio_id', String(socioId));
    form.append('vinculo', String(vinculo));
  }
  const obs = String(observaciones ?? '').trim();
  if (obs) form.append('observaciones', obs);
  form.append('dni_frente', parteImagen(dniFrente, 'dni_frente'));
  form.append('dni_dorso', parteImagen(dniDorso, 'dni_dorso'));
  return apiPostFormAuth('/jinetes/alta', form);
}

export function mapJineteCreado(r) {
  return {
    id: r?.id ?? null,
    nombre: texto(r?.nombre),
    apellido: texto(r?.apellido),
    validado: !!r?.validado,
    // 'pagar' | 'nada' | 'esperar_validacion'. Lo decide el servidor.
    siguiente: r?.siguiente || null,
  };
}
