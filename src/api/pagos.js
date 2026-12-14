// Pagos de jinetes con Mercado Pago Checkout Pro.
// Contrato en docs/README.md §Pagos de jinetes.
//
// Es **el mismo pago que la web** (`expositores_jinetes_pagar_do.php`): la
// misma fila en `tblJinetesPagos`, los mismos precios de adminexpo, la misma
// cuenta de MP y el mismo webhook. Eso tiene dos consecuencias que mandan sobre
// el diseño de la app:
//
//   · **Acredita el webhook, no la vuelta del navegador.** Volver de MP no
//     quiere decir que esté pago: un pago aprobado tarda unos segundos en
//     verse. Por eso el final del flujo es consultar `GET /pagos/{id}` hasta
//     que diga `acreditado`, y no leer nada de la página de vuelta (que no
//     trae datos).
//   · **La app nunca manda un monto.** Lo pone el servidor; un `monto` en el
//     body se ignora. Los montos que la app muestra son los que devuelve
//     `GET /pagos/jinetes/{id}`, nunca una cuenta hecha acá.
//
// Y una regla de privacidad que no es estilo: lo único que se expone del jinete
// es nombre, apellido y hasta cuándo tiene la cuota paga. **El documento viaja
// sólo en el body del buscar, nunca en una URL** (la URL completa queda en el
// log de accesos del servidor), y nunca se guarda ni se registra en `POST /uso`.

import { apiGetAuth, apiPostAuth } from './client';
import { fixCp1252 } from '../format';

const texto = (s) => (s ? fixCp1252(String(s)) : null);

const entero = (v) => {
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
};

// ── Buscar al jinete por documento ──────────────────────────────────
//
// Sólo para pagar FUERA de una inscripción: dentro del alta la app ya tiene el
// `id` del jinete de `POST /jinetes`, y ahí no hace falta pedir un documento de
// nuevo.
//
// La coincidencia es EXACTA (no es una búsqueda por prefijo como la del alta):
// con el documento incompleto no devuelve nada en vez de devolver parecidos.
export function buscarJinetePago({ documento }) {
  return apiPostAuth('/pagos/jinetes/buscar', { documento: String(documento ?? '').trim() });
}

export function mapJinetePago(j) {
  return {
    id: j?.id ?? null,
    nombre: texto(j?.nombre),
    apellido: texto(j?.apellido),
    // El buscar NO devuelve documento: el que lo tecleó ya lo sabe, y la API no
    // lo repite de vuelta.
  };
}

// ── Qué se puede pagar hoy ──────────────────────────────────────────

export function fetchOpcionesPago(jinete) {
  return apiGetAuth(`/pagos/jinetes/${encodeURIComponent(jinete)}`);
}

// `opciones` llega vacío cuando el jinete es exento (`exento` dice si es por
// socio o bonificado). Las tres opciones posibles son `anual`, `semestral` y
// `evento`; la de evento sólo aparece si queda algún evento con la inscripción
// abierta que el jinete no tenga pago.
export function mapOpcionesPago(r) {
  const j = r?.jinete || {};
  const opciones = (Array.isArray(r?.opciones) ? r.opciones : []).map((o) => ({
    concepto: o?.concepto || null,
    // Entero en pesos. Lo decide el servidor: la app lo muestra y lo manda de
    // vuelta nunca.
    monto: entero(o?.monto),
    // Hasta cuándo queda la cuota si se paga HOY. En un pago por evento no hay.
    vigenteHasta: o?.vigente_hasta || null,
    eventos: (Array.isArray(o?.eventos) ? o.eventos : []).map((e) => ({
      id: e?.id ?? null,
      denominacion: texto(e?.denominacion),
      desde: e?.desde || null,
    })),
  }));
  return {
    jinete: {
      id: j.id ?? null,
      nombre: texto(j.nombre),
      apellido: texto(j.apellido),
    },
    // Hasta cuándo tiene la cuota paga hoy, o null si nunca pagó / venció.
    vigenteHasta: r?.vigente_hasta || null,
    // null | 'socio' | 'bonificado'. Un jinete exento no paga.
    exento: r?.exento || null,
    opciones,
    // El último pendiente de HOY de este usuario para este jinete. Si está, lo
    // que corresponde es consultar ése y no crear otro.
    pagoPendiente: r?.pago_pendiente
      ? { id: r.pago_pendiente.id ?? null, concepto: r.pago_pendiente.concepto || null }
      : null,
  };
}

// ── Crear el pago y su preferencia de MP ────────────────────────────
//
// `evento` va SÓLO con `concepto: 'evento'`. Un segundo POST igual el mismo día
// (mismo jinete, concepto, evento y precio) reusa la fila y devuelve 200 en vez
// de 201: un doble tap no crea dos pagos. La app no necesita distinguirlos — el
// `id` y el `checkout_url` son los que importan — pero el status está a mano
// para los tests.
export function crearPago({ jinete, concepto, evento }) {
  const body = { jinete: entero(jinete), concepto };
  if (concepto === 'evento') body.evento = entero(evento);
  return apiPostAuth('/pagos', body);
}

export function mapPagoCreado(r) {
  return {
    id: r?.id ?? null,
    estado: r?.estado || null,
    concepto: r?.concepto || null,
    monto: entero(r?.monto),
    vigenteHasta: r?.vigente_hasta || null,
    // La URL del checkout de Mercado Pago. Se abre con `Linking.openURL`, en el
    // navegador y no en un WebView: es una pantalla de pago de un tercero y no
    // tiene por qué correr adentro de la app.
    checkoutUrl: r?.checkout_url || null,
  };
}

// ── El estado de un pago ────────────────────────────────────────────
//
// Lee la base, no consulta a MP, y sólo lo ve el usuario que lo creó (el de
// otro da 404, igual que uno que no existe).
//
// ⚠️ Un pago RECHAZADO en MP sigue `pendiente`: en el checkout se puede
// reintentar con otro medio. Así que `pendiente` no quiere decir «todavía no
// pasó nada», y la pantalla no puede tratarlo como un fracaso.
export function fetchPago(id) {
  return apiGetAuth(`/pagos/${encodeURIComponent(id)}`);
}

export function mapPago(r) {
  const j = r?.jinete || null;
  const e = r?.evento || null;
  return {
    id: r?.id ?? null,
    // 'pendiente' | 'acreditado' | 'anulado'
    estado: r?.estado || null,
    concepto: r?.concepto || null,
    monto: entero(r?.monto),
    jinete: j ? { id: j.id ?? null, nombre: texto(j.nombre), apellido: texto(j.apellido) } : null,
    evento: e ? { id: e.id ?? null, denominacion: texto(e.denominacion) } : null,
    vigenteHasta: r?.vigente_hasta || null,
    fecha: r?.fecha || null,
    fechaAcreditacion: r?.fecha_acreditacion || null,
    // 'mercado_pago' y los medios de la web (un pago hecho en la Asociación
    // también aparece acá). La app sólo crea los de Mercado Pago, pero muestra
    // todos: son los pagos de la cuenta, no los de la app.
    formaPago: r?.forma_pago || null,
    // El número de operación de Mercado Pago, que es lo que el socio tiene que
    // dar si algo hay que reclamar. Viene recién con la acreditación.
    operacionMp: r?.operacion_mp ? String(r.operacion_mp) : null,
  };
}

// ── Esperar la acreditación ─────────────────────────────────────────
//
// El paso 3 del flujo del contrato: al volver la app al frente, consultar
// `GET /pagos/{id}` «unas veces, con espera, hasta `acreditado`».
//
// Vive acá y no en la pantalla porque es la regla del contrato, no una decisión
// de diseño, y porque así se puede probar sin montar la pantalla. Corta en
// cuanto el pago deja de estar pendiente (acreditado o anulado) o cuando se
// agotan los intentos, y devuelve siempre el último pago que leyó: que siga
// `pendiente` es un resultado válido, no un error. Un fallo de red en el medio
// no aborta la espera —el pago ya está hecho del lado de MP— salvo que sea el
// único intento que hubo.
export async function esperarAcreditacion(id, { intentos = 5, espera = 2000, dormir } = {}) {
  const pausa = dormir || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let ultimo = null;
  let error = null;
  for (let i = 0; i < intentos; i += 1) {
    if (i > 0) await pausa(espera);
    try {
      ultimo = mapPago(await fetchPago(id));
      error = null;
      if (ultimo.estado && ultimo.estado !== 'pendiente') return ultimo;
    } catch (e) {
      error = e;
    }
  }
  if (!ultimo && error) throw error;
  return ultimo;
}

// ── Los jinetes que deben la cuota ──────────────────────────────────
//
// La lista «Jinetes No Vigentes» de la web, y el camino por el que el expositor
// elige a quién pagarle sin tener que saber su documento.
//
// Dos cosas del contrato que no son detalle:
//   · Es **todo el padrón** de jinetes validados que no están al día (3862 el
//     día que se escribió esto), no los del usuario: la web tampoco los acota
//     al expositor. De ahí que venga paginada de a 20 y con filtro.
//   · Es **POST** para que lo buscado no quede en la URL ni en el log de
//     accesos del servidor, igual que el buscar por documento. No escribe nada.
//
// Los dos filtros son «contiene» y se combinan con Y; vacíos traen el padrón
// entero. Un jinete exento (socio o bonificado) y un menor de 13 no están acá.
export function jinetesNoVigentes({ apellido, nombre, pagina } = {}) {
  const body = {};
  // Sólo las claves que se usan: el backend valida el tipo de cada una que
  // llegue, así que mandar `null` donde no hay filtro sería un 400.
  const ap = String(apellido ?? '').trim();
  const no = String(nombre ?? '').trim();
  if (ap) body.apellido = ap;
  if (no) body.nombre = no;
  if (pagina) body.pagina = entero(pagina);
  return apiPostAuth('/pagos/jinetes/no-vigentes', body);
}

export function mapJinetesNoVigentes(r) {
  return {
    pagina: entero(r?.pagina) || 1,
    porPagina: entero(r?.por_pagina) || 0,
    total: entero(r?.total) || 0,
    jinetes: (Array.isArray(r?.jinetes) ? r.jinetes : []).map((j) => ({
      id: j?.id ?? null,
      nombre: texto(j?.nombre),
      apellido: texto(j?.apellido),
      // El vencimiento YA PASADO, o null si nunca pagó la cuota: en esta lista
      // nunca es una fecha futura, porque son justamente los que deben.
      vigenteHasta: j?.vigente_hasta || null,
    })),
  };
}

// ── Los jinetes que están al día ────────────────────────────────────
//
// La lista «Jinetes Vigentes» de la web (`expositores_jinetes.php?Pago=1`): el
// espejo de la de arriba, con las mismas reglas (padrón entero, POST para que
// lo buscado no quede en el log, filtros «contiene» combinados con Y, de a 20).
//
// ⚠️ **No trae `vigente_hasta`**, y no es un olvido: la web tampoco lo muestra
// (la columna «Fecha vencimiento pago» está comentada en su HTML). Es una
// consulta del padrón, no un detalle de cuotas. Para saber hasta cuándo está
// paga la de un jinete está `GET /pagos/jinetes/{id}`.
export function jinetesVigentes({ apellido, nombre, pagina } = {}) {
  const body = {};
  const ap = String(apellido ?? '').trim();
  const no = String(nombre ?? '').trim();
  if (ap) body.apellido = ap;
  if (no) body.nombre = no;
  if (pagina) body.pagina = entero(pagina);
  return apiPostAuth('/pagos/jinetes/vigentes', body);
}

export function mapJinetesVigentes(r) {
  return {
    pagina: entero(r?.pagina) || 1,
    porPagina: entero(r?.porPagina ?? r?.por_pagina) || 0,
    total: entero(r?.total) || 0,
    jinetes: (Array.isArray(r?.jinetes) ? r.jinetes : []).map((j) => ({
      id: j?.id ?? null,
      nombre: texto(j?.nombre),
      apellido: texto(j?.apellido),
    })),
  };
}

// ── Los pagos del usuario ───────────────────────────────────────────
//
// Todo lo que pagó esta cuenta, lo último primero. Son los pagos del USUARIO,
// no los de un jinete: un mismo jinete puede aparecer varias veces y un pago
// que hizo otro expositor por ese jinete no está acá.
//
// Dos cosas que hoy el servidor NO hace, y que por eso la app no ofrece:
// filtrar por estado y elegir el tamaño de página. Los dos parámetros se
// ignoran y la página es siempre de 20. Si algún día los toma, el filtro es
// pantalla; mientras tanto ofrecerlo sería mentir.
export function fetchPagos({ pagina } = {}) {
  return apiGetAuth('/pagos', pagina ? { pagina } : undefined);
}

export function mapPagos(r) {
  return {
    pagina: entero(r?.pagina) || 1,
    porPagina: entero(r?.porPagina ?? r?.por_pagina) || 0,
    total: entero(r?.total) || 0,
    // Cada fila tiene el mismo shape que `GET /pagos/{id}`, así que la lista y
    // el detalle se leen con el mismo mapper y la pantalla no distingue de
    // dónde salió el pago que muestra.
    pagos: (Array.isArray(r?.pagos) ? r.pagos : []).map(mapPago),
  };
}
