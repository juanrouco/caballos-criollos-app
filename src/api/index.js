// Barrel: permite `import { fetchEventos } from '../api'` desde las pantallas
// sin que importen un archivo específico por endpoint. Cada nuevo endpoint
// va en su propio archivo y se re-exporta acá.

export {
  API_BASE, apiGet, apiPost, apiGetAuth, apiPostAuth, apiDeleteAuth,
  ApiError, OFFLINE_MSG, observarErroresHttp,
} from './client';
export { getSession, setSession, clearSession, subscribeSession } from './session';
export { login, logout, cambiarClave, OLVIDO_CLAVE_URL } from './auth';
export { fetchPerfil, mapPerfil } from './perfil';
export {
  emitirCarnet, rotarCarnet, descargarCarnetPdf, verificarSocio,
  mapCarnet, mapVerificacion,
} from './carnet';
export {
  fetchInscripciones, fetchInscripcion, fetchCertificado, bajaInscripcion,
  mapListado, mapInscripcion, mapCertificado, mapBaja, descargarCertificadoPdf,
  mapPagoInscripcion, mapAbonar, mapTextosPago,
  fetchCertificadoParticipacion, mapCertificadoParticipacion, descargarParticipacionPdf,
} from './inscripciones';
export {
  fetchEventosAlta, fetchAlertasAlta, fetchCabanias,
  buscarAnimalesAlta, fetchOpcionesAlta, buscarJinetes, buscarDomadores,
  buscarYuntaCandidatos, fetchEquipos, crearEquipo,
  crearInscripcion, animalAPayload, companieroAPayload, integranteAPayload,
  mapEventoAlta, mapAlertas, mapAnimalAlta, mapOpciones, mapJinete, mapAltaCreada,
  mapYuntaCandidato, mapEquipo, mapEquipoCreado,
  cotizarInscripcion, cuerpoCotizacion, mapCotizacion, propietarioDelAnimal,
  fetchCostosEvento, mapCostos, precioDe,
} from './alta';
export {
  buscarJinetePago, fetchOpcionesPago, crearPago, fetchPago, esperarAcreditacion,
  jinetesNoVigentes, jinetesVigentes, fetchPagos,
  mapJinetePago, mapOpcionesPago, mapPagoCreado, mapPago, mapJinetesNoVigentes,
  mapJinetesVigentes, mapPagos,
} from './pagos';
export { altaJinete, mapJineteCreado, cuitValido, menorDe18, VINCULOS } from './jinetes';
export { buscarSocios, mapBusquedaSocios, valeBuscar, mapSocio, MAX_TEXTO } from './socios';
export {
  fetchBonificaciones, mapBonificaciones, VINCULOS_TEXTO,
} from './bonificaciones';
export { registerPushToken, bajaPushToken } from './push';
export { enviarUso, USO_PATH } from './uso';
export {
  fetchEventos, fetchEvento, fetchEventoCatalogo, fetchEventoResultados,
  fetchEventoCategorias,
  fetchResultadoDetalle,
  mapEvent, isEmptyCatalog, isEmptyResults, categoriaEntries, contarCatalogo,
} from './eventos';
export { fetchVivos } from './vivos';
export {
  fetchNoticias, fetchNoticia, fetchNoticiaCategorias, mapNoticia,
} from './noticias';
export { fetchVideos, mapVideo } from './videos';
export { fetchNotificaciones, mapNotificacion, isUnreadSince } from './notificaciones';
export { fetchReglamentos, fetchReglamentoPruebas, fetchReglamento, mapReglamento } from './reglamentos';
export { fetchDelegados, mapDelegado, romanFromDelegacion } from './delegados';
export { fetchRankings, fetchRanking, fetchSolanetDetalle, decodeEntities, curateRankingFiltros } from './rankings';
export {
  fetchAnimales, fetchAnimal, fetchAnimalPedigree, mapAnimalPedigree,
  fetchMeritosAnimal, mapMerito, meritosPorTemporada,
} from './animales';
export { todayISO } from './utils';
export { imgUrl } from './images';
