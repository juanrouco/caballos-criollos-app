// Inscripciones del socio logueado: listado, detalle, certificado y baja.
//
// Todos protegidos, con la misma regla de pertenencia: una inscripción de otro
// socio da 404 `no_encontrada`, igual que un id que no existe. Contrato en
// docs/README.md §Inscripciones.

import { apiGetAuth, apiDeleteAuth, authedRequest, API_BASE, ApiError } from './client';
import { fixCp1252 } from '../format';

export function fetchInscripciones() {
  return apiGetAuth('/inscripciones');
}

export function fetchInscripcion(id) {
  return apiGetAuth(`/inscripciones/${encodeURIComponent(id)}`);
}

export function fetchCertificado(id) {
  return apiGetAuth(`/inscripciones/${encodeURIComponent(id)}/certificado`);
}

// La baja (#150). Va por el mismo núcleo que `expositores_inscripcion_del.php`
// de la web, y escribe en una transacción: la inscripción y sus pruebas quedan
// en `Estado = 0`, la habilitación de rehacer queda usada si la hubo, y se
// manda el certificado de baja por mail.
//
// No se pregunta antes si se puede: la regla ya viene en `puede_baja` del
// listado y del detalle. Pero el predicado se vuelve a evaluar del lado del
// servidor, así que la pantalla igual tiene que saber leer el 409 y el 422 —
// entre que se pintó la pantalla y el socio apretó pudo cerrarse el plazo, o
// alguien pudo cargar un resultado.
export function bajaInscripcion(id) {
  return apiDeleteAuth(`/inscripciones/${encodeURIComponent(id)}`);
}

const texto = (s) => (s ? fixCp1252(String(s)) : null);

// Un importe de la API a número, o null. Vienen en pesos con centavos
// (`125500.5`), no en centavos. Se exporta porque la cotización del alta
// (`alta.js`) tiene los mismos importes y la misma regla: un `null` del
// servidor es «no se pudo calcular», no un cero.
export const monto = (v) => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// Los dos textos de pago que edita la ACCC en adminexpo. Vienen en dos
// formatos: texto plano con `\n` y HTML saneado (ocho etiquetas, sin
// atributos). La app pinta el HTML con `HtmlSimple` y se queda con el plano
// como respaldo —y para quien no pueda pintar formato—; el `formato: 'html'`
// del contrato sólo avisa que los `*_html` existen.
//
// El texto plano pasa por `texto()` para el arreglo de cp1252, pero el HTML
// no: `fixCp1252` colapsa los espacios, y en el HTML eso es del renderer.
export function mapTextosPago(x) {
  if (!x) return null;
  const html = (v) => (v ? String(v) : null);
  const r = {
    mensaje: texto(x.mensaje),
    datosBancarios: texto(x.datos_bancarios),
    mensajeHtml: html(x.mensaje_html),
    datosBancariosHtml: html(x.datos_bancarios_html),
  };
  // Un texto sin cargar es null en los dos campos: si no quedó nada, no hay
  // textos que mostrar y la pantalla no abre el bloque.
  return (r.mensaje || r.datosBancarios || r.mensajeHtml || r.datosBancariosHtml) ? r : null;
}

// `pago` de una inscripción (plan del backend `docs/plan-pago-en-alta.md`
// B-1/B-2/B-3). `null` es «no hay nada que mostrar»: sin costo, un reemplazo,
// o anulada / rechazada. `textos` sólo viene en el 201 del alta y en el
// detalle; en el listado los textos van una vez por evento, en el grupo.
export function mapPagoInscripcion(p) {
  if (!p) return null;
  return {
    importe: monto(p.importe),
    enEspera: monto(p.en_espera),
    estado: p.estado || null,
    // La redacción es del servidor, con el monto y la fecha ya formateados.
    estadoNombre: texto(p.estado_nombre),
    vence: p.vence || null,
    pagado: monto(p.pagado),
    textos: mapTextosPago(p.textos),
  };
}

// `a_abonar` del grupo: lo que el socio debe por el evento entero, sumando
// sólo las inscripciones que cargó él. `mostrar` es la regla del servidor de
// qué pintar, y la pantalla la respeta en vez de recalcularla.
// `a_confirmar` se ignora a propósito: el contrato dice que se conserva por
// compatibilidad y que vale siempre false.
export function mapAbonar(a) {
  if (!a) return null;
  return {
    total: monto(a.total),
    pagado: monto(a.pagado),
    saldo: monto(a.saldo),
    enEspera: monto(a.en_espera),
    pruebasEnEspera: monto(a.pruebas_en_espera),
    inscripciones: monto(a.inscripciones),
    mostrar: {
      saldo: !!a?.mostrar?.saldo,
      textos: !!a?.mostrar?.textos,
      espera: !!a?.mostrar?.espera,
    },
  };
}

function mapAnimal(a) {
  if (!a) return null;
  return {
    id: a.id || null,
    nombre: texto(a.nombre),
    sba: a.sba || null,
    rp: a.rp || null,
  };
}

function mapPrueba(p) {
  return {
    id: p?.prueba?.id ?? null,
    nombre: texto(p?.prueba?.nombre),
    categoria: texto(p?.categoria?.nombre),
    listaEspera: !!p?.lista_espera,
    // Sólo vienen en el detalle; en el listado quedan en null.
    jinete: texto(p?.jinete),
    domador: texto(p?.domador),
    yunta: p?.yunta ? mapAnimal(p.yunta) : null,
    equipo: texto(p?.equipo),
  };
}

export function mapInscripcion(i) {
  if (!i) return null;
  return {
    id: i.id,
    evento: i.evento
      ? {
          id: i.evento.id,
          nombre: texto(i.evento.nombre),
          fecha: i.evento.fecha || null,
          inscripcionHasta: i.evento.inscripcion_hasta || null,
        }
      : null,
    animal: mapAnimal(i.animal),
    estado: i.estado,
    estadoNombre: texto(i.estado_nombre),
    criaAjena: !!i.cria_ajena,
    sexoNombre: texto(i.sexo_nombre),
    presentacionNombre: texto(i.presentacion_nombre),
    condicionNombre: texto(i.condicion_nombre),
    // null es «No Participa», como en la web: lo decide la pantalla, no acá.
    morfologia: i.morfologia ? texto(i.morfologia.categoria) : null,
    tipoAptitud: i.tipo_aptitud ? texto(i.tipo_aptitud.categoria || i.tipo_aptitud.nombre) : null,
    pruebas: Array.isArray(i.pruebas) ? i.pruebas.map(mapPrueba) : [],
    expositor: texto(i.expositor),
    cabania: texto(i.cabania),
    puedeBaja: !!i.puede_baja,
    puedeRehacer: !!i.puede_rehacer,
    // Si tiene certificado de participación. Viene SÓLO en el listado, así que
    // en el detalle siempre queda en false: la pantalla lo arrastra desde la
    // lista en vez de volver a pedirlo. Es para no tener que pedir el
    // certificado sólo para saber si ofrecer el botón.
    participacion: !!i.participacion,
    pago: mapPagoInscripcion(i.pago),
    unidadesRelacionadas: mapUnidades(i.unidades_relacionadas),
  };
}

function mapUnidades(us) {
  if (!Array.isArray(us)) return [];
  return us.map((u) => ({
    inscripcion: u.inscripcion ?? null,
    animal: mapAnimal(u.animal),
    expositor: texto(u.expositor),
    cabania: texto(u.cabania),
    prueba: texto(u?.prueba?.nombre),
    categoria: texto(u?.categoria?.nombre),
    equipo: texto(u.equipo),
    // 'declarado' = lo nombra esta inscripción; 'declarante' = otra
    // inscripción del evento nombra a este animal.
    direccion: u.direccion || null,
  }));
}

// El 200 de la baja. `rehacer` dice que se gastó una habilitación de rehacer,
// y sólo entonces vienen las `unidades_relacionadas` — las yuntas y los equipos
// que quedaron tocados, leídos ANTES de la baja. Es la alerta que la web muestra
// después de eliminar, y el socio la necesita: esas otras inscripciones lo
// nombran y hay que rearmarlas.
export function mapBaja(r) {
  const i = r?.inscripcion || null;
  return {
    id: i?.id ?? null,
    estado: i?.estado ?? null,
    rehacer: r?.rehacer === true,
    unidadesRelacionadas: mapUnidades(r?.unidades_relacionadas),
  };
}

// `abiertas` viene agrupada por evento y trae TAMBIÉN los eventos con la
// inscripción abierta donde el socio no anotó nada (lista vacía), igual que la
// web. `cerradas` es una lista plana de inscripciones. Son dos formas
// distintas: la pantalla las renderiza como dos secciones, no las concatena.
export function mapListado(r) {
  return {
    abiertas: Array.isArray(r?.abiertas)
      ? r.abiertas.map((g) => ({
          evento: {
            id: g?.evento?.id,
            nombre: texto(g?.evento?.nombre),
            inscripcionHasta: g?.evento?.inscripcion_hasta || null,
          },
          inscripciones: Array.isArray(g?.inscripciones) ? g.inscripciones.map(mapInscripcion) : [],
          // El total del evento y los textos de pago son del grupo, no de cada
          // inscripción: el backend los manda una sola vez y sólo si alguna de
          // las inscripciones los necesita.
          aAbonar: mapAbonar(g?.a_abonar),
          datosPago: mapTextosPago(g?.datos_pago),
        }))
      : [],
    cerradas: Array.isArray(r?.cerradas) ? r.cerradas.map(mapInscripcion) : [],
  };
}

export function mapCertificado(c) {
  if (!c) return null;
  const ficha = (a) =>
    a ? { nombre: texto(a.nombre), sba: a.sba || null, gen: texto(a.gen), pelo: texto(a.pelo) } : null;
  return {
    numero: c.numero,
    tipo: texto(c.tipo),
    lugar: texto(c.lugar),
    fecha: c.fecha || null,
    estadoNombre: texto(c.estado_nombre),
    evento: c.evento ? { id: c.evento.id, nombre: texto(c.evento.nombre) } : null,
    animal: c.animal
      ? {
          ...mapAnimal(c.animal),
          nacimiento: c.animal.nacimiento || null,
          sexo: texto(c.animal.sexo),
          presentacion: texto(c.animal.presentacion),
          gen: texto(c.animal.gen),
          pelo: texto(c.animal.pelo),
        }
      : null,
    pedigri: c.pedigri
      ? {
          padre: ficha(c.pedigri.padre),
          madre: ficha(c.pedigri.madre),
        }
      : null,
    condicion: texto(c.condicion),
    criador: texto(c.criador),
    propietario: texto(c.propietario),
    expositor: texto(c.expositor),
    cabania: texto(c.cabania),
    ubicacion: c.ubicacion
      ? [texto(c.ubicacion.localidad), texto(c.ubicacion.provincia)].filter(Boolean).join(', ') || null
      : null,
    morfologia: c.morfologia ? texto(c.morfologia.categoria) : null,
    // El animal corre funcionales sin inspección aprobada. No frena nada — la
    // inscripción queda Definitiva igual — pero el PDF lo imprime y el socio
    // tiene que verlo antes de presentarse. El texto lo pone el backend
    // (TextosCertificado::NO_INSPECCIONADO), no la app: es la redacción oficial.
    noInspeccionado: !!c.no_inspeccionado,
    avisoNoInspeccionado: texto(c?.textos?.no_inspeccionado),
    pruebas: Array.isArray(c.pruebas)
      ? c.pruebas.map((p) => ({
          nombre: texto(p.prueba),
          categoria: texto(p.categoria),
          listaEspera: !!p.lista_espera,
          jinete: texto(p.jinete),
          domador: texto(p.domador),
          yunta: texto(p?.yunta?.nombre),
          equipo: texto(p.equipo),
        }))
      : [],
  };
}

// El PDF del certificado no tiene URL pública ni link firmado: se baja con el
// token y se comparte como archivo.
//
// La descarga la hace el downloader nativo, no fetch, así que va envuelta en
// authedRequest para entrar con un access fresco y compartir el refresh de un
// solo vuelo. Lo que el downloader NO expone es el status, así que un 401 que
// apareciera igual no se distingue de otra falla y no se reintenta; como
// acabamos de asegurar el token, esa ventana es de 60 minutos.
//
// `descargar(url, headers)` se inyecta en vez de importar expo-file-system acá:
// src/api/ no toca módulos nativos (misma razón que session.js), y así esto se
// testea sin mocks. La implementación real vive en src/descargas.js.
export async function descargarCertificadoPdf(id, descargar) {
  const path = `/inscripciones/${encodeURIComponent(id)}/certificado.pdf`;
  return authedRequest(path, async (token) => {
    const archivo = await descargar(`${API_BASE}${path}`, {
      Authorization: `Bearer ${token}`,
    });
    if (!archivo) {
      throw new ApiError({ path, status: 0, detail: 'No se pudo bajar el certificado' });
    }
    return archivo;
  });
}

// ── Certificado de participación ───────────────────────────────────
//
// El mismo encabezado que el certificado de inscripción, pero con lo que el
// animal GANÓ en vez de con lo que se anotó. Hay certificado cuando la
// inscripción tiene resultados cargados; la condición la evalúa el backend
// (`ConsultaInscripciones::ConParticipacion`, la misma que usan la web y
// adminexpo para mostrar el ícono), y el listado la adelanta en `participacion`
// para que la pantalla sepa si ofrecer el botón sin pedir el certificado.
//
// El 409 `sin_certificado` NO es una falla: es el veredicto para una
// inscripción sin resultados o ambigua. Quien llama lo trata como dato (igual
// que el 404 de la verificación del carnet).
export function fetchCertificadoParticipacion(id) {
  return apiGetAuth(`/inscripciones/${encodeURIComponent(id)}/participacion`);
}

// Un número de la API, o null (puntajes con decimales, tiempos en segundos,
// puestos). Mismo criterio que `monto`: un null del servidor es «no hay dato»,
// no un cero.
const valor = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// Las nueve disciplinas, en el orden en que las lista el contrato. `nombre` es
// el rótulo de la app para morfología y tipo y aptitud, que no traen prueba; en
// las funcionales gana el `prueba.nombre` que manda la API.
const BLOQUES = [
  { clave: 'morfologia', api: 'morfologia', nombre: 'Morfología', morfo: true },
  { clave: 'tipoAptitud', api: 'tipo_aptitud', nombre: 'Tipo y aptitud', morfo: true },
  { clave: 'rodeos', api: 'rodeos', nombre: 'Rodeos' },
  { clave: 'paleteada', api: 'paleteada', nombre: 'Paleteada' },
  { clave: 'corralAparte', api: 'corral_aparte', nombre: 'Corral de aparte' },
  { clave: 'aparteCampero', api: 'aparte_campero', nombre: 'Aparte campero' },
  { clave: 'fzb', api: 'fzb', nombre: 'F.Z.B.' },
  { clave: 'frenoOro', api: 'freno_oro', nombre: 'Freno de oro' },
  { clave: 'copaIncentivo', api: 'copa_incentivo', nombre: 'Copa Incentivo' },
];

const SEXOS = { M: 'Machos', H: 'Hembras', C: 'Castrados' };

// Morfología y tipo y aptitud: gran campeonato y campeonato vienen agrupados
// (por sexo, o por categoría unificada en A y B Pasaporte), y las categorías
// parten sus premios en subcategorías. El certificado ya viene recortado a esta
// inscripción, así que de cada grupo sale a lo sumo un renglón.
function meritosMorfologia(bloque, r) {
  const salida = [];
  const renglon = (e, titulo) => ({
    bloque: bloque.clave,
    bloqueNombre: bloque.nombre,
    titulo: titulo || null,
    clasificacion: null,
    premio: texto(e?.premio?.nombre),
    puesto: null,
    valores: [valor(e?.puntaje)],
    unidad: texto(e?.unidad),
    pareja: null,
    equipo: null,
  });
  const grupos = (lista, etiqueta) => (Array.isArray(lista) ? lista : []).forEach((g) => {
    const titulo = etiqueta(g);
    (Array.isArray(g?.resultados) ? g.resultados : []).forEach((e) => salida.push(renglon(e, titulo)));
  });
  grupos(r?.gran_campeonato, (g) => ['Gran campeonato', SEXOS[g?.sexo]].filter(Boolean).join(' · '));
  grupos(r?.campeonato, (g) => ['Campeonato', texto(g?.categoria) || SEXOS[g?.sexo]].filter(Boolean).join(' · '));
  (Array.isArray(r?.categorias) ? r.categorias : []).forEach((c) => {
    (Array.isArray(c?.subcategorias) ? c.subcategorias : []).forEach((s) => {
      (Array.isArray(s?.premios) ? s.premios : []).forEach((e) => salida.push(renglon(e, texto(c?.nombre))));
    });
  });
  return salida;
}

// Las siete funcionales comparten el agrupado por prueba + categoría y se
// diferencian en qué cuelga de cada una: `yuntas` (rodeos y paleteada),
// `resultados` (las individuales) o `equipos` (aparte campero). Se leen las
// tres: el bloque que no la tiene deja el array vacío.
function meritosPruebas(bloque, r) {
  const salida = [];
  (Array.isArray(r?.pruebas) ? r.pruebas : []).forEach((p) => {
    const base = {
      bloque: bloque.clave,
      bloqueNombre: texto(p?.prueba?.nombre) || bloque.nombre,
      titulo: texto(p?.categoria?.nombre),
      clasificacion: texto(p?.clasificacion),
      premio: null,
    };
    (Array.isArray(p?.yuntas) ? p.yuntas : []).forEach((y) => salida.push({
      ...base,
      puesto: valor(y?.puesto?.general),
      // Los dos días de la yunta, en orden y con sus huecos: un día sin cargar
      // es `null` y se escribe «—», no cero.
      valores: [valor(y?.totales?.dia1), valor(y?.totales?.dia2)],
      unidad: texto(y?.unidad),
      pareja: y?.pareja
        ? { propio: texto(y.pareja.propio), otro: texto(y.pareja.otro) }
        : null,
      equipo: null,
    }));
    (Array.isArray(p?.resultados) ? p.resultados : []).forEach((x) => salida.push({
      ...base,
      puesto: valor(x?.puesto),
      valores: [valor(x?.total)],
      unidad: texto(x?.unidad),
      pareja: null,
      equipo: null,
    }));
    (Array.isArray(p?.equipos) ? p.equipos : []).forEach((x) => salida.push({
      ...base,
      puesto: valor(x?.puesto),
      // Aparte campero puntúa TIEMPO en segundos: gana el menor. La unidad
      // (`min:seg`) la manda la API y la escribe la pantalla.
      valores: [valor(x?.tiempo)],
      unidad: texto(x?.unidad),
      pareja: null,
      equipo: texto(x?.equipo?.nombre),
    }));
  });
  return salida;
}

export function mapCertificadoParticipacion(c) {
  if (!c) return null;
  const ficha = (a) =>
    a ? { nombre: texto(a.nombre), sba: a.sba || null, gen: texto(a.gen), pelo: texto(a.pelo) } : null;
  const r = c.resultados || {};
  return {
    numero: c.numero,
    evento: c.evento
      ? {
          id: c.evento.id,
          nombre: texto(c.evento.nombre),
          desde: c.evento.desde || null,
          hasta: c.evento.hasta || null,
        }
      : null,
    animal: c.animal
      ? {
          ...mapAnimal(c.animal),
          nacimiento: c.animal.nacimiento || null,
          sexo: texto(c.animal.sexo),
          presentacion: texto(c.animal.presentacion),
          gen: texto(c.animal.gen),
          pelo: texto(c.animal.pelo),
        }
      : null,
    pedigri: c.pedigri ? { padre: ficha(c.pedigri.padre), madre: ficha(c.pedigri.madre) } : null,
    criador: texto(c.criador),
    propietario: texto(c.propietario),
    expositor: texto(c.expositor),
    cabania: texto(c.cabania),
    // Una lista plana de méritos, en el orden de las disciplinas. La pantalla
    // pinta renglones: acá cada bloque trae a lo sumo lo de un animal, así que
    // el árbol del evento entero no hace falta, y las reglas de qué valor y qué
    // unidad lleva cada disciplina quedan testeadas en el mapper.
    meritos: BLOQUES.flatMap((b) => (b.morfo ? meritosMorfologia : meritosPruebas)(b, r[b.api])),
  };
}

export async function descargarParticipacionPdf(id, descargar) {
  const path = `/inscripciones/${encodeURIComponent(id)}/participacion.pdf`;
  return authedRequest(path, async (token) => {
    const archivo = await descargar(`${API_BASE}${path}`, {
      Authorization: `Bearer ${token}`,
    });
    if (!archivo) {
      throw new ApiError({ path, status: 0, detail: 'No se pudo bajar el certificado' });
    }
    return archivo;
  });
}
