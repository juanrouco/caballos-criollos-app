import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator, useWindowDimensions, Linking } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import YoutubePlayer from 'react-native-youtube-iframe';
import { Icon, Card, Cucarda, Divider, F } from '../components';
import { withAlpha } from '../theme';
import { cucardaDePremio, cucardaFuncional } from '../cucardas';
import { formatDate, formatDateLong, fixCp1252, tieneContenido } from '../format';
import { esCategoriaHandicap, animalConHandicap, handicapDeYunta } from '../handicap';
import HtmlBody from '../HtmlBody';
import {
  fetchEvento, fetchEventoCatalogo, fetchEventoResultados,
  isEmptyCatalog, isEmptyResults, mapEvent, imgUrl, categoriaEntries, contarCatalogo,
} from '../api';

const EVENT_PHOTO = { uri: 'https://caballoscriollos.com/web/assets/images/accc.jpg' };
const MAX_DISCIPLINE_CHIPS = 3;

function youtubeId(url) {
  if (!url) return null;
  const m = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]+)/);
  return m ? m[1] : null;
}

// Cache en memoria por id de evento, con TTL corto. Su valor es evitar el
// spinner y el re-fetch en el ida-y-vuelta rápido a HorseDetail; pero los
// eventos son dinámicos (resultados, vivo, catálogo cambian), así que expira
// pronto — al re-entrar pasado el TTL se vuelve a pedir todo fresco.
const CACHE_TTL = 60 * 1000; // 60s
const eventCache = new Map();
const cacheGet = (id) => {
  const entry = eventCache.get(String(id));
  if (!entry) return {};
  if (Date.now() - entry.ts > CACHE_TTL) { eventCache.delete(String(id)); return {}; }
  return entry.data;
};
const cachePut = (id, partial) => {
  const key = String(id);
  const prev = eventCache.get(key);
  eventCache.set(key, { ts: Date.now(), data: { ...(prev?.data || {}), ...partial } });
};

export default function EventDetailScreen({ t, navigation, route }) {
  const id = route.params?.id;
  const from = route.params?.from; // 'home' | undefined (lista de eventos por default)

  // Inicializamos el state desde el cache — si volvés de HorseDetail al mismo
  // evento, todo aparece inmediatamente sin spinner ni re-fetch.
  const initial = React.useMemo(() => (id != null ? cacheGet(id) : {}), [id]);
  const [event, setEvent] = React.useState(initial.event || null);
  const [catalogo, setCatalogo] = React.useState(initial.catalogo || null);
  const [resultados, setResultados] = React.useState(initial.resultados || null);
  const [refreshingResultados, setRefreshingResultados] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [selectedTab, setSelectedTab] = React.useState(null);

  React.useEffect(() => {
    if (id == null) { setError('Falta el id del evento.'); return; }
    let cancelled = false;
    setError(null);
    const cached = cacheGet(id);
    // Sólo limpiamos lo que no está cacheado, así no parpadea al volver.
    if (!cached.event)      setEvent(null);
    if (!cached.catalogo)   setCatalogo(null);
    if (!cached.resultados) setResultados(null);

    // Fetchs independientes — sólo los que faltan. El evento prioriza el hero;
    // catálogo y resultados pueden tardar (payloads grandes) y se renderean
    // adentro de su tab cuando llegan.
    if (!cached.event) {
      fetchEvento(id)
        .then((e) => { if (cancelled) return; setEvent(e); cachePut(id, { event: e }); })
        .catch((err) => { if (!cancelled) setError(err.message || 'No se pudo cargar el evento.'); });
    }
    if (!cached.catalogo) {
      fetchEventoCatalogo(id)
        .then((c) => { if (cancelled) return; setCatalogo(c); cachePut(id, { catalogo: c }); })
        .catch(() => {
          if (cancelled) return;
          const fallback = { pruebas_funcionales: [], morfologicas: [] };
          setCatalogo(fallback); cachePut(id, { catalogo: fallback });
        });
    }
    if (!cached.resultados) {
      fetchEventoResultados(id)
        .then((r) => { if (cancelled) return; setResultados(r); cachePut(id, { resultados: r }); })
        .catch(() => {
          if (cancelled) return;
          const fallback = { morfologia: null, tipo_aptitud: null };
          setResultados(fallback); cachePut(id, { resultados: fallback });
        });
    }
    return () => { cancelled = true; };
  }, [id]);

  // Las tabs recién se muestran cuando catálogo Y resultados settlearon. Así
  // el orden (y la tab por default) se calculan de una sola vez con los datos
  // ya cargados — sin reflow ni salto de selección a la vista. Si venís del
  // cache (volver de HorseDetail) ya están ambos, así que no hay spinner.
  const tabsReady = catalogo !== null && resultados !== null;

  // Orden: catálogo → resultados → info; las vacías van al final.
  const tabs = React.useMemo(() => {
    const def = [
      { id: 'catalogo',   label: 'Catálogo',   empty: isEmptyCatalog(catalogo)   },
      { id: 'resultados', label: 'Resultados', empty: isEmptyResults(resultados) },
      { id: 'info',       label: 'Info',       empty: false                      },
    ];
    return [...def].sort((a, b) => Number(a.empty) - Number(b.empty));
  }, [catalogo, resultados]);

  // Tab por default derivada de los datos ya settleados (catálogo > resultados
  // > info), calculada en render para que el primer paint de las tabs ya tenga
  // la selección correcta. El tap del usuario la pisa vía `selectedTab`.
  const defaultTab = !isEmptyCatalog(catalogo)
    ? 'catalogo'
    : !isEmptyResults(resultados)
      ? 'resultados'
      : 'info';
  const activeTab = selectedTab || defaultTab;
  const onTabPress = (id) => setSelectedTab(id);

  // Refresca sólo /resultados (no toca evento ni catálogo). Mantiene los
  // resultados anteriores visibles mientras el fetch está in-flight — la UX
  // de loading vive en el botón, no reemplaza todo el contenido.
  const refreshResultados = React.useCallback(() => {
    if (id == null || refreshingResultados) return;
    setRefreshingResultados(true);
    fetchEventoResultados(id)
      .then((r) => { setResultados(r); cachePut(id, { resultados: r }); })
      .catch(() => { /* silenciamos: el usuario sigue viendo lo que tenía */ })
      .finally(() => setRefreshingResultados(false));
  }, [id, refreshingResultados]);

  // Back contextual:
  //   - desde la home (from: 'home') → volver a la home
  //   - desde la lista de eventos (default) → goBack al EventsList del stack
  //   - cold start raro / deep link → caemos a EventsList
  const onBack = () => {
    if (from === 'home') {
      navigation.navigate('InicioTab');
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('EventsList');
    }
  };

  if (error) {
    return (
      <CenterMsg t={t}>
        <Text style={{ fontSize: 13, color: t.textMute, textAlign: 'center', marginBottom: 14 }}>{error}</Text>
        <TouchableOpacity onPress={onBack} style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: t.accent }}>
          <Text style={{ color: t.bg, fontFamily: F.bodyBold, fontSize: 13 }}>Volver</Text>
        </TouchableOpacity>
      </CenterMsg>
    );
  }
  if (!event) {
    return <CenterMsg t={t}><ActivityIndicator color={t.accent} /></CenterMsg>;
  }

  const mapped = mapEvent(event);
  const vivo = event.vivo_actual || null;
  const videoId = youtubeId(vivo?.link_youtube);

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
      {/* Hero */}
      <View style={{ height: 200 }}>
        <Image source={mapped.image ? { uri: imgUrl(mapped.image, 1080) } : EVENT_PHOTO} style={{ width: '100%', height: 200 }} resizeMode="cover" />
        {/* Fade hacia el bg al pie de la foto — ayuda a leer los chips y
            evita el corte duro contra el resto de la pantalla. */}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 }} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={t.bg} stopOpacity="0" />
                <Stop offset="1" stopColor={t.bg} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroFade)" />
          </Svg>
        </View>
        <TouchableOpacity onPress={onBack} style={{ position: 'absolute', top: 14, left: 14, width: 38, height: 38, borderRadius: 19, backgroundColor: withAlpha(t.bg, 0.8), borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="arrowL" size={18} color={t.text} />
        </TouchableOpacity>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: -28 }}>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          {vivo && (
            <View style={{ backgroundColor: t.live, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 }}>
              <Text style={{ color: '#fff', fontSize: 10, fontFamily: F.bodyBold }}>● AHORA</Text>
            </View>
          )}
          {mapped.disciplines.slice(0, MAX_DISCIPLINE_CHIPS).map((d, i) => (
            <View key={`${d}-${i}`} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: withAlpha(t.bg, 0.85), borderWidth: 1, borderColor: withAlpha(t.accent, 0.4) }}>
              <Text style={{ color: t.accent, fontSize: 10, fontFamily: F.bodyBold }}>{d}</Text>
            </View>
          ))}
          {mapped.disciplines.length > MAX_DISCIPLINE_CHIPS && (
            <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: withAlpha(t.bg, 0.85), borderWidth: 1, borderColor: withAlpha(t.accent, 0.4) }}>
              <Text style={{ color: t.accent, fontSize: 10, fontFamily: F.bodyBold }}>+{mapped.disciplines.length - MAX_DISCIPLINE_CHIPS}</Text>
            </View>
          )}
        </View>
        <Text style={{ fontFamily: F.display, fontSize: 30, color: t.text }}>{mapped.name}</Text>
        <Text style={{ fontSize: 13, color: t.textMute, marginTop: 10 }}>
          {[mapped.dateFull, mapped.location].filter(Boolean).join(' · ')}
        </Text>

        {/* Vivo inline (si hay): preferimos embed de YouTube si la vivo
            trae link_youtube parseable; si no y hay link_pagina, mostramos
            un botón que abre la página en el browser del device. */}
        {vivo && videoId && <LiveVideo t={t} videoId={videoId} />}
        {vivo && !videoId && vivo.link_pagina && <LivePageLink t={t} vivo={vivo} />}

        {/* Tabs — recién cuando catálogo y resultados settlearon, así el orden
            y la selección quedan definidos antes del primer paint (sin reflow). */}
        {!tabsReady ? (
          <View style={{ paddingVertical: 44, alignItems: 'center' }}>
            <ActivityIndicator color={t.accent} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 24, marginTop: 28, borderBottomWidth: 1, borderBottomColor: t.border }}>
              {tabs.map((tb) => {
                const on = activeTab === tb.id;
                return (
                  <TouchableOpacity key={tb.id} onPress={() => onTabPress(tb.id)} style={{ paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: on ? t.accent : 'transparent', marginBottom: -1 }}>
                    <Text style={{ color: on ? t.text : t.textMute, fontFamily: F.bodyBold, fontSize: 14 }}>{tb.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {activeTab === 'catalogo'   && <CatalogoTab   t={t} catalogo={catalogo}     navigation={navigation} />}
            {activeTab === 'resultados' && (
              <ResultsTab
                t={t}
                eventoId={id}
                resultados={resultados}
                navigation={navigation}
                onRefresh={refreshResultados}
                refreshing={refreshingResultados}
              />
            )}
            {activeTab === 'info'       && <InfoTab       t={t} event={event} mapped={mapped} catalogo={catalogo} />}
          </>
        )}
      </View>
    </ScrollView>
  );
}

// ── Live video ───────────────────────────────────────────────────

function LivePageLink({ t, vivo }) {
  const open = () => Linking.openURL(vivo.link_pagina).catch(() => {});
  const host = (() => {
    try { return new URL(vivo.link_pagina).host; } catch { return vivo.link_pagina; }
  })();
  return (
    <TouchableOpacity
      onPress={open}
      style={{ marginTop: 18, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: withAlpha(t.live, 0.4), backgroundColor: withAlpha(t.live, 0.08), flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.live, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="tv" size={18} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bodyBold, fontSize: 13, color: t.text }}>Ver transmisión en vivo</Text>
        <Text style={{ fontSize: 11, color: t.textMute, marginTop: 2 }} numberOfLines={1}>{host}</Text>
      </View>
      <Icon name="arrowUR" size={16} color={t.textMute} />
    </TouchableOpacity>
  );
}

function LiveVideo({ t, videoId }) {
  // Ancho real menos el padding horizontal del contenedor (20 cada lado).
  const { width } = useWindowDimensions();
  const playerW = width - 40;
  const playerH = Math.round((playerW * 9) / 16);
  return (
    <View style={{ marginTop: 18, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: withAlpha(t.live, 0.4), backgroundColor: '#000' }}>
      <YoutubePlayer
        height={playerH}
        width={playerW}
        videoId={videoId}
        play={false}
      />
    </View>
  );
}

// ── Catálogo ─────────────────────────────────────────────────────

function CatalogoTab({ t, catalogo, navigation }) {
  if (catalogo === null) return <TabLoading t={t} />;
  if (isEmptyCatalog(catalogo)) {
    return <EmptyTab t={t} title="Sin catálogo" text="Este evento todavía no tiene catálogo cargado." />;
  }
  return <CatalogoContent t={t} catalogo={catalogo} navigation={navigation} />;
}

// Misma mecánica que ResultsContent: separamos el contenido del wrapper
// loading/empty para no llamar hooks condicionalmente.
function CatalogoContent({ t, catalogo, navigation }) {
  const sections = React.useMemo(() => {
    const allMo  = catalogo.morfologicas || [];
    const morfo  = allMo.filter((c) => !c.tipo_aptitud);
    const tipoAp = allMo.filter((c) =>  c.tipo_aptitud);
    const pf     = catalogo.pruebas_funcionales || [];
    const list = [];
    if (morfo.length)  list.push({ key: 'morfo',  label: 'Morfología',     cats: morfo });
    if (tipoAp.length) list.push({ key: 'tipoap', label: 'Tipo y Aptitud', cats: tipoAp });
    pf.forEach((p, idx) => {
      const cats = (p.categorias || []).filter((c) => (c.animales || []).length > 0 || (c.yuntas || []).length > 0 || (c.equipos || []).length > 0);
      // En las pruebas funcionales individuales (corral de aparte, F.Z.B.,
      // Freno de Oro, Copa Incentivo) el jinete es parte del dato; en las
      // morfológicas no se muestra en el catálogo.
      const showJinete = /corral|f\.?z\.?b|freno|incentivo/i.test(p.nombre || '');
      // La key incluye el índice: la API parte Freno de Oro / Copa Incentivo
      // y Rodeos / Paleteada en entradas separadas que COMPARTEN el id de la
      // prueba subyacente (ver docs/README.md), así que el id solo no alcanza.
      if (cats.length > 0) list.push({ key: `pf-${p.id ?? 'x'}-${idx}`, label: p.nombre, cats, showJinete, pruebaId: p.id });
    });
    return list;
  }, [catalogo]);

  // Auto-pick la primera sub-tab no vacía. Si cambian los datos (cache) y la
  // sub-tab activa desapareció, caemos a la primera disponible.
  const [active, setActive] = React.useState(null);
  React.useEffect(() => {
    if (active && sections.some((s) => s.key === active)) return;
    setActive(sections[0]?.key || null);
  }, [sections, active]);

  if (sections.length === 0) {
    return <EmptyTab t={t} title="Sin catálogo" text="Este evento todavía no tiene catálogo cargado." />;
  }
  const current = sections.find((s) => s.key === active) || sections[0];

  return (
    <View style={{ marginTop: 18 }}>
      {sections.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
          {sections.map((s) => {
            const on = current.key === s.key;
            return (
              <TouchableOpacity
                key={s.key}
                onPress={() => setActive(s.key)}
                style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? t.accent : 'transparent', borderWidth: 1, borderColor: on ? t.accent : t.border }}
              >
                <Text style={{ color: on ? t.bg : t.textMute, fontFamily: F.bodyBold, fontSize: 12 }}>{s.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      <View style={{ gap: 8 }}>
        {current.cats.map((cat) => (
          <CategoryAccordion key={cat.id} t={t} cat={cat} showJinete={current.showJinete} pruebaId={current.pruebaId} navigation={navigation} />
        ))}
      </View>
    </View>
  );
}

function CategoryAccordion({ t, cat, showJinete, pruebaId, navigation }) {
  const conHandicap = esCategoriaHandicap(cat, pruebaId);
  const [open, setOpen] = React.useState(false);
  // Rodeo cats traen yuntas[] (par de animales con jinete c/u) y aparte
  // campero equipos[] (tropilla con nombre), en vez de animales[]. El resto
  // usa animales[].
  const yuntas = cat.yuntas;
  const isRodeo = Array.isArray(yuntas);
  const equipos = cat.equipos;
  const isEquipos = !isRodeo && Array.isArray(equipos);
  const animales = cat.animales || [];
  const count = isRodeo ? yuntas.length : isEquipos ? equipos.length : animales.length;
  const countLabel = isRodeo
    ? `${count} ${count === 1 ? 'yunta' : 'yuntas'}`
    : isEquipos
      ? `${count} ${count === 1 ? 'equipo' : 'equipos'}`
      : `${count} ${count === 1 ? 'animal' : 'animales'}`;
  // CopaEspecial reemplaza el nombre de la categoría — siempre se trata de
  // la misma copa, el nombre de la categ. aporta poco. fixCp1252 limpia los
  // guiones mal codificados del backend, y en CIO se recorta el prefijo
  // "Copa Incentivo de Oro –" que ya dice la sub-tab (igual que en resultados).
  const title = cat.clasificacion === 'CopaEspecial'
    ? 'Copa Especial'
    : (fixCp1252(cat.nombre).replace(/^copa incentivo de oro\s*[–—-]\s*/i, '').trim() || fixCp1252(cat.nombre));
  return (
    <View style={{ backgroundColor: t.surface, borderRadius: 12, borderWidth: 1, borderColor: open ? withAlpha(t.accent, 0.5) : t.border, overflow: 'hidden' }}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }}>{title}</Text>
          <Text style={{ fontSize: 10.5, color: t.textMute, fontFamily: F.mono, marginTop: 3 }}>{countLabel}</Text>
        </View>
        <Icon name="arrow" size={15} color={t.textMute} />
      </TouchableOpacity>
      {open && count > 0 && (
        <View style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          {isRodeo
            ? yuntas.map((y, i) => (
                <View key={`y-${y.orden ?? i}-${i}`}>
                  <CatalogYuntaGroup t={t} yunta={y} order={i + 1} conHandicap={conHandicap} navigation={navigation} />
                  {i < yuntas.length - 1 && <Divider t={t} style={{ marginLeft: 0 }} />}
                </View>
              ))
            : isEquipos
              ? equipos.map((e, i) => (
                  <View key={`e-${e.equipo?.id ?? i}-${i}`}>
                    <CatalogEquipoGroup t={t} equipo={e} navigation={navigation} />
                    {i < equipos.length - 1 && <Divider t={t} style={{ marginLeft: 0 }} />}
                  </View>
                ))
              : animales.map((a, i) => (
                <View key={`${a.id}-${i}`}>
                  <AnimalRow t={t} a={a} showJinete={showJinete} navigation={navigation} />
                  {i < animales.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
                </View>
              ))
          }
        </View>
      )}
    </View>
  );
}

// Una yunta en el catálogo: header chico con "Yunta N" + las dos filas de
// animales con todos sus datos (box, nombre, sexo/nac/pelaje, R.P./S.B.A.,
// jinete). Es la versión del catálogo — la de resultados (RodeoAnimalRow)
// es minimal porque ahí el detalle del animal no es el foco.
function CatalogYuntaGroup({ t, yunta, order, conHandicap, navigation }) {
  const animales = yunta.animales || [];
  // Sin fondo propio: queda sobre el surface (blanco) del card, igual que las
  // filas de morfología / tipo y aptitud. El header "Yunta N" alcanza para
  // separar visualmente cada par.
  return (
    <View>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 }}>
        <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: F.bodyBold }}>
          Yunta {yunta.orden ?? order}
        </Text>
      </View>
      {animales.map((a, i) => (
        <View key={`${a.id ?? 'a'}-${i}`}>
          <CatalogYuntaAnimalRow t={t} a={a} conHandicap={conHandicap} navigation={navigation} />
          {i < animales.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
        </View>
      ))}
      {conHandicap && <HandicapTotal t={t} animales={animales} />}
    </View>
  );
}

// Lo que corre en la categoría de handicap es la suma de los dos jinetes, y
// cada uno ya muestra el suyo en su fila: el total va al pie de la yunta.
function HandicapTotal({ t, animales }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border }}>
      <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.2, textTransform: 'uppercase' }}>Handicap total</Text>
      <Text style={{ fontFamily: F.mono, fontSize: 11, color: t.text }}>{fmtPts(handicapDeYunta(animales))}</Text>
    </View>
  );
}

function CatalogYuntaAnimalRow({ t, a, conHandicap, navigation }) {
  const jinete = a.jinete ? [a.jinete.nombre, a.jinete.apellido].filter(Boolean).join(' ') : '';
  // El nombre viene con el handicap pegado atrás; se muestra aparte. Va en su
  // propia línea y no pegado al jinete —de quien es— porque los nombres largos
  // («IVAN ALEJANDRO CATINARI») se comen el número.
  const { nombre, handicap } = animalConHandicap(a);
  return (
    <TouchableOpacity onPress={() => a.id && navigation.navigate('HorseDetail', { id: a.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <Text numberOfLines={1} allowFontScaling={false} style={{ width: 44, fontFamily: F.mono, fontSize: 13, color: t.accent, textAlign: 'center' }}>{a.box ?? '—'}</Text>
      <View style={{ width: 1, height: 36, backgroundColor: t.border }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={1}>{nombre || '—'}</Text>
        <AnimalMetaLines t={t} a={a} />
        {!!jinete && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 2, fontFamily: F.mono }} numberOfLines={1}>Jinete: {jinete}</Text>}
        {conHandicap && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 1, fontFamily: F.mono }} numberOfLines={1}>Handicap {fmtPts(handicap || 0)}</Text>}
      </View>
      <Icon name="arrow" size={15} color={t.textDim} />
    </TouchableOpacity>
  );
}

// Un equipo de aparte campero en el catálogo: header con el nombre del equipo
// + las filas de sus animales (mismo formato que las yuntas de rodeo).
function CatalogEquipoGroup({ t, equipo, navigation }) {
  const animales = equipo.animales || [];
  return (
    <View>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 }}>
        <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: F.bodyBold }} numberOfLines={1}>
          {equipo.equipo?.nombre ? `Equipo ${equipo.equipo.nombre}` : 'Equipo'}
        </Text>
      </View>
      {animales.map((a, i) => (
        <View key={`${a.id ?? 'a'}-${i}`}>
          <CatalogYuntaAnimalRow t={t} a={a} navigation={navigation} />
          {i < animales.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
        </View>
      ))}
    </View>
  );
}

function AnimalRow({ t, a, showJinete, navigation }) {
  const jinete = showJinete && a.jinete ? [a.jinete.nombre, a.jinete.apellido].filter(Boolean).join(' ') : '';
  return (
    <TouchableOpacity onPress={() => navigation.navigate('HorseDetail', { id: a.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <Text numberOfLines={1} allowFontScaling={false} style={{ width: 44, fontFamily: F.mono, fontSize: 13, color: t.accent, textAlign: 'center' }}>{a.box ?? '—'}</Text>
      <View style={{ width: 1, height: 36, backgroundColor: t.border }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={1}>{a.nombre}</Text>
        <AnimalMetaLines t={t} a={a} />
        {!!jinete && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 2, fontFamily: F.mono }} numberOfLines={1}>Jinete: {jinete}</Text>}
      </View>
      <Icon name="arrow" size={15} color={t.textDim} />
    </TouchableOpacity>
  );
}

// Medidas de la inspección del animal (talla / tórax / caña, normalmente en
// metros). Cada campo puede venir null; devolvemos "" si no hay ninguno. Ver
// docs/README.md §animal.medidas.
function fmtMedidas(m) {
  if (!m) return '';
  const parts = [
    m.talla != null && `Talla ${Number(m.talla).toFixed(2)}`,
    m.torax != null && `Tórax ${Number(m.torax).toFixed(2)}`,
    m.cania != null && `Caña ${Number(m.cania).toFixed(2)}`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(' · ')} m` : '';
}

// Líneas de meta-info del animal para el catálogo: primero la identificación
// registral (S.B.A. · R.P.) y después la meta general (sexo · nac · pelaje).
function AnimalMetaLines({ t, a }) {
  const reg = [a.sba != null && `S.B.A. ${a.sba}`, a.rp != null && `R.P. ${a.rp}`].filter(Boolean).join(' · ');
  const meta = [a.sexo, a.fecha_nacimiento && `Nac. ${formatDate(a.fecha_nacimiento)}`, (a.pelaje || '').trim()].filter(Boolean).join(' · ');
  return (
    <>
      {!!reg  && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 3, fontFamily: F.mono }} numberOfLines={1}>{reg}</Text>}
      {!!meta && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 2 }} numberOfLines={1}>{meta}</Text>}
    </>
  );
}

// ── Resultados ───────────────────────────────────────────────────

// En eventos B/C/D/Pasaporte el campeonato además trae grupos "Prepotrillo" /
// "Prepotranca" (no se mezclan con los campeones de su sexo).
const SEX_LABEL = { M: 'Machos', H: 'Hembras', C: 'Castrados', Prepotrillo: 'Prepotrillos', Prepotranca: 'Prepotrancas' };

function ResultsTab({ t, eventoId, resultados, navigation, onRefresh, refreshing }) {
  if (resultados === null) return <TabLoading t={t} />;
  if (isEmptyResults(resultados)) {
    return (
      <View style={{ marginTop: 18 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 8 }}>
          <RefreshButton t={t} onPress={onRefresh} loading={refreshing} />
        </View>
        <EmptyTab t={t} title="Sin resultados" text="Este evento todavía no tiene resultados cargados." />
      </View>
    );
  }
  return (
    <ResultsContent
      t={t}
      eventoId={eventoId}
      resultados={resultados}
      navigation={navigation}
      onRefresh={onRefresh}
      refreshing={refreshing}
    />
  );
}

function RefreshButton({ t, onPress, loading }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={loading}
      accessibilityLabel="Actualizar resultados"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: t.border, opacity: loading ? 0.6 : 1 }}
    >
      {loading
        ? <ActivityIndicator size="small" color={t.textMute} />
        : <Icon name="refresh" size={13} color={t.textMute} />}
      <Text style={{ color: t.textMute, fontFamily: F.bodyBold, fontSize: 12 }}>Actualizar</Text>
    </TouchableOpacity>
  );
}

// Separamos el contenido del tab del wrapper de loading/empty para no llamar
// hooks condicionalmente cuando los resultados todavía no llegaron.
function ResultsContent({ t, eventoId, resultados, navigation, onRefresh, refreshing }) {
  const sections = React.useMemo(() => {
    const all = [
      { key: 'morfologia',    label: 'Morfología',     kind: 'std',    data: resultados.morfologia },
      { key: 'tipo_aptitud',  label: 'Tipo y Aptitud', kind: 'std',    data: resultados.tipo_aptitud },
      { key: 'rodeos',        label: 'Rodeos',         kind: 'rodeos', data: resultados.rodeos },
      // Paleteada: categorías de la prueba Rodeos que la API informa aparte
      // (mismo shape de yuntas).
      { key: 'paleteada',     label: 'Paleteada',      kind: 'rodeos', data: resultados.paleteada },
      { key: 'corral_aparte', label: 'Corral de Aparte', kind: 'corral', data: resultados.corral_aparte },
      { key: 'aparte_campero', label: 'Aparte Campero', kind: 'aparte', data: resultados.aparte_campero },
      // FZB (Aparte Vacuno Felipe Z. Ballester) y Freno de Oro comparten el
      // shape de corral (pruebas individuales).
      { key: 'fzb', label: 'F.Z.B.', kind: 'corral', data: resultados.fzb },
      { key: 'freno_oro', label: 'Freno de Oro', kind: 'corral', data: resultados.freno_oro },
      // CIO: categoría del Freno de Oro con carga de resultados propia.
      { key: 'copa_incentivo', label: 'Copa Incentivo', kind: 'corral', data: resultados.copa_incentivo },
    ];
    return all.filter((s) => s.data && !isSectionEmpty(s));
  }, [resultados]);

  // Auto-pick la primera sección no vacía. Si cambian los resultados (cache)
  // y la sub-tab activa desapareció, caemos a la primera disponible.
  const [active, setActive] = React.useState(null);
  React.useEffect(() => {
    if (active && sections.some((s) => s.key === active)) return;
    setActive(sections[0]?.key || null);
  }, [sections, active]);

  if (sections.length === 0) {
    return <EmptyTab t={t} title="Sin resultados" text="Este evento todavía no tiene resultados cargados." />;
  }
  const current = sections.find((s) => s.key === active) || sections[0];

  return (
    <View style={{ marginTop: 18 }}>
      {/* Las sub-tabs se muestran siempre (aun con una sola prueba): sirven
          de título de la sección que se está viendo. */}
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {sections.map((s) => {
          const on = current.key === s.key;
          return (
            <TouchableOpacity
              key={s.key}
              onPress={() => setActive(s.key)}
              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? t.accent : 'transparent', borderWidth: 1, borderColor: on ? t.accent : t.border }}
            >
              <Text style={{ color: on ? t.bg : t.textMute, fontFamily: F.bodyBold, fontSize: 12 }}>{s.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {/* Refrescar debajo de las sub-tabs, alineado a la derecha, para no
          robarles ancho. */}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 16 }}>
        <RefreshButton t={t} onPress={onRefresh} loading={refreshing} />
      </View>
      {current.kind === 'std'
        ? <StandardSection t={t} data={current.data} navigation={navigation} />
        : current.kind === 'rodeos'
          ? <RodeosSection
              t={t}
              pruebaKey={current.key}
              pruebas={(current.data.pruebas || []).filter((p) => (p.yuntas || []).length > 0)}
              // Tocar un animal de la yunta abre el detalle del resultado
              // (vaca por vaca); el pedigree se ve desde ahí.
              openDetail={{ eventoId }}
              navigation={navigation}
            />
          : current.kind === 'corral'
            ? <CorralSection
                t={t}
                pruebaKey={current.key}
                pruebas={(current.data.pruebas || []).filter((p) => (p.resultados || []).length > 0)}
                // F.Z.B., corral de aparte y Copa Incentivo abren el detalle
                // del resultado al tocar la fila (freno sigue al pedigree: su
                // endpoint de desagregado no existe todavía). El objeto lleva
                // lo que ResultDetail necesita para pedir el desagregado.
                openDetail={['fzb', 'corral_aparte', 'copa_incentivo'].includes(current.key)
                  ? { eventoId, prueba: current.key }
                  : undefined}
                navigation={navigation}
              />
            : <AparteSection
                t={t}
                pruebaKey={current.key}
                pruebas={(current.data.pruebas || []).filter((p) => (p.equipos || []).length > 0)}
                navigation={navigation}
              />
      }
    </View>
  );
}

function isSectionEmpty(s) {
  if (s.kind === 'rodeos') {
    return !(s.data.pruebas || []).some((p) => (p.yuntas || []).length > 0);
  }
  if (s.kind === 'corral') {
    return !(s.data.pruebas || []).some((p) => (p.resultados || []).length > 0);
  }
  if (s.kind === 'aparte') {
    return !(s.data.pruebas || []).some((p) => (p.equipos || []).length > 0);
  }
  const g = s.data;
  if (!g) return true;
  const gc = g.gran_campeonato || [];
  const cp = g.campeonato || [];
  const cats = g.categorias || [];
  if (gc.some((x) => (x.resultados || []).length > 0)) return false;
  if (cp.some((x) => (x.resultados || []).length > 0)) return false;
  if (cats.some((x) => categoriaEntries(x).length > 0)) return false;
  return true;
}

// Gran campeonato / campeonato: la API los manda sin ordenar. Se ordenan por
// jerarquía de premio (`premio.id` asc: Gran Campeón < Reservado < Tercer <
// Cuarto), con puntaje descendente como desempate. Los sin premio.id van al final.
function sortByPremio(entries) {
  return [...(entries || [])].sort((a, b) => {
    const ai = a.premio?.id, bi = b.premio?.id;
    if (ai != null && bi != null && ai !== bi) return ai - bi;
    if (ai == null && bi != null) return 1;
    if (bi == null && ai != null) return -1;
    return (b.puntaje ?? -Infinity) - (a.puntaje ?? -Infinity);
  });
}

function StandardSection({ t, data, navigation }) {
  const gran = (data.gran_campeonato || []).filter((g) => (g.resultados || []).length > 0);
  const camp = (data.campeonato || []).filter((g) => (g.resultados || []).length > 0);
  const cats = (data.categorias || []).filter((c) => categoriaEntries(c).length > 0 || (c.ausentes || []).length > 0 || (c.rechazados || []).length > 0);

  return (
    <View style={{ gap: 18 }}>
      {gran.length > 0 && (
        <ResultGroup t={t} label="Gran Campeonato">
          {gran.map((g) => (
            <ResultCard
              key={`gran-${g.sexo}`}
              t={t}
              title={SEX_LABEL[g.sexo] || g.sexo}
              entries={sortByPremio(g.resultados)}
              navigation={navigation}
              featured
            />
          ))}
        </ResultGroup>
      )}
      {camp.length > 0 && (
        <ResultGroup t={t} label="Campeonato">
          {camp.map((g, i) => (
            // Morfología en eventos cat. A: por categoría unificada ({ categoria }).
            // Morfología en eventos cat. B/C/D/Pasaporte y Tipo y Aptitud: por sexo ({ sexo }).
            <ResultCard
              key={`camp-${g.categoria || g.sexo || i}`}
              t={t}
              title={g.categoria || SEX_LABEL[g.sexo] || g.sexo || '—'}
              entries={sortByPremio(g.resultados)}
              navigation={navigation}
            />
          ))}
        </ResultGroup>
      )}
      {cats.length > 0 && (
        <ResultGroup t={t} label="Categorías">
          {cats.map((c) => (
            <CategoryResult key={`cat-${c.id}`} t={t} categoria={c} navigation={navigation} />
          ))}
        </ResultGroup>
      )}
    </View>
  );
}

// Una categoría de morfología / TyA. Card acordeón (nombre + conteo). Al abrir:
//   - 1 subcategoría → los puestos directo (sin "Subcategoría 1").
//   - >1 subcategoría → un acordeón por subcategoría (cerrados).
//   - y debajo, si hay, las secciones "Ausentes" y "Rechazados".
// Compat: si no vienen `subcategorias`, se usa el `premios` plano (dato viejo).
function CategoryResult({ t, categoria, navigation }) {
  const [open, setOpen] = React.useState(false);
  const raw = Array.isArray(categoria.subcategorias) && categoria.subcategorias.length
    ? categoria.subcategorias
    : (categoria.premios ? [{ numero: 1, premios: categoria.premios }] : []);
  const subs = raw.filter((s) => (s.premios || []).length > 0);
  const ausentes   = categoria.ausentes || [];
  const rechazados = categoria.rechazados || [];
  const premiosTotal = subs.reduce((n, s) => n + s.premios.length, 0);
  if (premiosTotal === 0 && ausentes.length === 0 && rechazados.length === 0) return null;

  const multi = subs.length > 1;
  const count = premiosTotal || (ausentes.length + rechazados.length);

  return (
    <View style={{ backgroundColor: t.surface, borderRadius: 12, borderWidth: 1, borderColor: open ? withAlpha(t.accent, 0.5) : t.border, overflow: 'hidden' }}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={2}>{categoria.nombre}</Text>
          <Text style={{ fontSize: 10.5, color: t.textMute, fontFamily: F.mono, marginTop: 3 }}>{count} {count === 1 ? 'animal' : 'animales'}</Text>
        </View>
        <Icon name="arrow" size={15} color={t.textMute} />
      </TouchableOpacity>
      {open && (
        <View style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          {multi ? (
            <View style={{ backgroundColor: t.bg, padding: 12, gap: 8 }}>
              {subs.map((s) => (
                <ResultCard key={`sub-${s.numero}`} t={t} title={`Subcategoría ${s.numero}`} entries={s.premios} navigation={navigation} />
              ))}
            </View>
          ) : subs.length === 1 ? (
            <EntriesBody t={t} entries={subs[0].premios} navigation={navigation} />
          ) : null}
          <AbsenceSections t={t} ausentes={ausentes} rechazados={rechazados} navigation={navigation} />
        </View>
      )}
    </View>
  );
}

// Secciones "Ausentes" y "Rechazados" de una categoría, debajo de las
// subcategorías. Son animales sin premio; el rechazado muestra el motivo.
function AbsenceSections({ t, ausentes = [], rechazados = [], navigation }) {
  return (
    <>
      {ausentes.length > 0 && <AbsenceGroup t={t} label="Ausentes" items={ausentes} navigation={navigation} />}
      {rechazados.length > 0 && <AbsenceGroup t={t} label="Rechazados" items={rechazados} rejected navigation={navigation} />}
    </>
  );
}

function AbsenceGroup({ t, label, items, rejected, navigation }) {
  return (
    <View>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 2, borderTopWidth: 1, borderTopColor: t.border }}>
        <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: F.bodyBold }}>{label}</Text>
      </View>
      {items.map((it, i) => {
        const motivo = rejected ? (it.rechazo?.observaciones || '') : '';
        const statusLabel = rejected ? `Rechazado${motivo ? ` · ${motivo}` : ''}` : 'Ausente';
        return (
          <View key={`${it.animal?.id || 'x'}-${i}`}>
            <ResultEntry t={t} entry={{ animal: it.animal }} statusLabel={statusLabel} navigation={navigation} />
            {i < items.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
          </View>
        );
      })}
    </View>
  );
}

function ResultGroup({ t, label, children }) {
  return (
    <View>
      <SectionTitle t={t}>{label}</SectionTitle>
      <View style={{ gap: 10 }}>{children}</View>
    </View>
  );
}

// Dos buckets: "todos los puestos" (Campeonato + Premios + Menciones) en un
// solo bloque sin sub-header, y "Sin Premio" aparte con sub-header. Sin Premio
// es cualitativamente distinto (inscriptos que no premiaron), por eso se separa.
function groupEntriesByTipo(entries) {
  const main = [];
  const sinPremio = [];
  for (const e of entries) {
    // "Sin premio" agrupa el premio tipo 5 (Sin Premio) y los que asistieron sin
    // premio de categoría (premio null) — ambos van al bloque separado.
    if (!e.premio || e.premio.tipo_nombre === 'Sin Premio') sinPremio.push(e);
    else main.push(e);
  }
  const out = [];
  if (main.length)      out.push({ tipo: null,         entries: main });
  if (sinPremio.length) out.push({ tipo: 'Sin Premio', entries: sinPremio });
  return out;
}

// Acordeón por categoría/grupo, mismo patrón que el catálogo (CategoryAccordion):
// card blanco, header con título + conteo, colapsado por default. Al abrir muestra
// todos los puestos como filas planas sobre blanco, agrupados por tipo (el bloque
// principal sin sub-header; "Sin Premio" con su sub-header aparte).
function ResultCard({ t, title, entries, featured, navigation }) {
  const [open, setOpen] = React.useState(false);
  if (entries.length === 0) return null;
  const count = entries.length;
  return (
    <View style={{ backgroundColor: t.surface, borderRadius: 12, borderWidth: 1, borderColor: (open || featured) ? withAlpha(t.accent, 0.5) : t.border, overflow: 'hidden' }}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        {featured && (
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="trophy" size={15} color={t.bg} stroke={2.4} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={2}>{title}</Text>
          <Text style={{ fontSize: 10.5, color: t.textMute, fontFamily: F.mono, marginTop: 3 }}>{count} {count === 1 ? 'animal' : 'animales'}</Text>
        </View>
        <Icon name="arrow" size={15} color={t.textMute} />
      </TouchableOpacity>
      {open && (
        <View style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          <EntriesBody t={t} entries={entries} navigation={navigation} />
        </View>
      )}
    </View>
  );
}

// Cuerpo de puestos de una categoría/subcategoría: agrupa por tipo (bloque
// principal sin header + "Sin Premio" con su sub-header) y pinta cada fila.
function EntriesBody({ t, entries, navigation }) {
  const groups = groupEntriesByTipo(entries);
  return (
    <>
      {groups.map((g, gi) => (
        <View key={g.tipo || 'main'}>
          {g.tipo && (
            <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 2, borderTopWidth: gi > 0 ? 1 : 0, borderTopColor: t.border }}>
              <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: F.bodyBold }}>{g.tipo}</Text>
            </View>
          )}
          {g.entries.map((e, i) => (
            <View key={`${e.animal?.id || 'x'}-${gi}-${i}`}>
              <ResultEntry t={t} entry={e} rank={i + 1} navigation={navigation} />
              {i < g.entries.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
            </View>
          ))}
        </View>
      ))}
    </>
  );
}

// Fila plana de un puesto, mismo layout que AnimalRow del catálogo (gutter +
// divisor + datos del animal), con una línea extra arriba para premio + puntaje.
function ResultEntry({ t, entry, rank, navigation, statusLabel }) {
  const a = entry.animal || {};
  // `statusLabel` (ausente/rechazado): reemplaza el premio y no muestra puntaje.
  // Sin premio de categoría (premio null): asistió pero no premió — no inventamos
  // "N° puesto" ni lo destacamos como 1°.
  const hasPremio = !!entry.premio;
  const topLabel = statusLabel != null ? statusLabel
    : hasPremio ? (entry.premio.nombre || `${rank}° puesto`) : 'Sin premio';
  const top = statusLabel == null && hasPremio && rank === 1;
  const showPuntaje = statusLabel == null && entry.puntaje != null;
  // Unidad del puntaje: morfología usa "PES"; tipo y aptitud, "PUNTOS".
  const unitLabel = entry.categoria_morfologica?.tipo_aptitud ? 'PUNTOS' : 'PES';
  // La cucarda del premio, al lado del nombre del premio. Ausente/rechazado y
  // «Sin Premio» no llevan: no premiaron.
  const cuc = statusLabel == null ? cucardaDePremio(entry.premio) : null;
  const medidas = fmtMedidas(a.medidas);
  return (
    <TouchableOpacity onPress={() => a.id && navigation.navigate('HorseDetail', { id: a.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <Text numberOfLines={1} allowFontScaling={false} style={{ width: 44, fontFamily: F.mono, fontSize: 13, color: t.accent, textAlign: 'center' }}>{a.box ?? '—'}</Text>
      <View style={{ width: 1, height: 42, backgroundColor: t.border }} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Cucarda c={cuc} size={19} style={{ marginRight: -2 }} />
          <Text style={{ flex: 1, fontSize: 10.5, fontFamily: F.bodyBold, color: top ? t.accent : t.textMute, letterSpacing: 1.1, textTransform: 'uppercase' }} numberOfLines={1}>{topLabel}</Text>
          {showPuntaje && (
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontFamily: F.mono, fontSize: 13, color: t.text }}>{entry.puntaje}</Text>
              <Text style={{ fontSize: 9.5, color: t.accent, letterSpacing: 1, marginTop: 1, fontFamily: F.bodyBold }}>{unitLabel}</Text>
            </View>
          )}
        </View>
        <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text, marginTop: 2 }} numberOfLines={1}>{a.nombre || '—'}</Text>
        <AnimalMetaLines t={t} a={a} />
        {!!medidas && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ fontSize: 10.5, color: t.textMute, marginTop: 2 }}>{medidas}</Text>}
      </View>
      <Icon name="arrow" size={15} color={t.textDim} />
    </TouchableOpacity>
  );
}

// ── Rodeos ───────────────────────────────────────────────────────

function RodeosSection({ t, pruebas, openDetail, navigation, pruebaKey }) {
  return (
    <View style={{ gap: 10 }}>
      {pruebas.map((p, i) => {
        // En CopaEspecial el nombre de la categoría suele ser redundante
        // (es siempre la misma copa), así que mostramos sólo la clasificación.
        const isCopa = p.clasificacion === 'CopaEspecial';
        const catName = p.categoria?.nombre || p.prueba?.nombre || 'Rodeo';
        const title = isCopa
          ? 'Copa Especial'
          : (p.clasificacion ? `${catName} · ${p.clasificacion}` : catName);
        const featured = p.clasificacion === 'Final' || isCopa;
        return (
          <RodeoCard
            key={`${p.prueba?.id ?? 'p'}-${p.categoria?.id ?? 'c'}-${i}`}
            t={t}
            title={title}
            prueba={p}
            featured={featured}
            pruebaKey={pruebaKey}
            // Tocar un animal abre el detalle del resultado de la yunta.
            onPressYunta={openDetail ? (yunta) => navigation.navigate('ResultDetail', {
              eventoId: openDetail.eventoId,
              prueba: 'rodeos',
              pruebaNombre: p.prueba?.nombre || 'Rodeos',
              categoriaTitle: title,
              clasificacion: p.clasificacion,
              // El detalle no recibe la categoría, y la presencia del campo
              // `handicap` en los animales no alcanza: la API lo manda en toda
              // categoría de rodeos que no sea CopaEspecial.
              conHandicap: esCategoriaHandicap(p.categoria, p.prueba?.id),
              yunta,
            }) : undefined}
            navigation={navigation}
          />
        );
      })}
    </View>
  );
}

// Acordeón por prueba/categoría, mismo patrón que el resto del catálogo /
// resultados: card blanco, header con título + conteo de yuntas, colapsado por
// default. Al abrir muestra las yuntas como grupos sobre blanco.
function RodeoCard({ t, title, prueba, featured, onPressYunta, navigation, pruebaKey }) {
  const [open, setOpen] = React.useState(false);
  const yuntas = prueba.yuntas || [];
  if (yuntas.length === 0) return null;
  // Acá sí lo dice la API: `categoria.handicap`.
  const conHandicap = esCategoriaHandicap(prueba.categoria, prueba.prueba?.id);
  return (
    <View style={{ backgroundColor: t.surface, borderRadius: 12, borderWidth: 1, borderColor: (open || featured) ? withAlpha(t.accent, 0.5) : t.border, overflow: 'hidden' }}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        {featured && (
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="trophy" size={15} color={t.bg} stroke={2.4} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={2}>{title}</Text>
          <Text style={{ fontSize: 10.5, color: t.textMute, fontFamily: F.mono, marginTop: 3 }}>{yuntas.length} {yuntas.length === 1 ? 'yunta' : 'yuntas'}</Text>
        </View>
        <Icon name="arrow" size={15} color={t.textMute} />
      </TouchableOpacity>
      {open && (
        <View style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          {yuntas.map((y, i) => (
            <View key={`y-${i}`}>
              <RodeoYunta
              conHandicap={conHandicap}
                t={t}
                yunta={y}
                fallbackRank={i + 1}
                clasificacion={prueba.clasificacion}
                pruebaKey={pruebaKey}
                onPressYunta={onPressYunta}
                navigation={navigation}
              />
              {i < yuntas.length - 1 && <Divider t={t} style={{ marginLeft: 0 }} />}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// Formatea un puntaje: los totales pueden traer decimales (la morfología de
// rodeos suma en pasos de 0.25; el Freno de Oro puntúa con 3 decimales).
// Muestra enteros sin decimales y limpia el ruido flotante de las sumas
// (redondeo a 3 decimales, sin ceros de más).
function fmtPts(n) {
  if (n == null || Number.isNaN(Number(n))) return null;
  return String(Math.round(Number(n) * 1000) / 1000);
}

// Una yunta en resultados: header chico (puesto + "Yunta" + total) y las dos
// filas de animales, todo sobre blanco — misma idea que CatalogYuntaGroup, con
// las líneas extra de Día 1 / Día 2 y Última vaca que aporta el rodeo.
function RodeoYunta({ t, yunta, fallbackRank, clasificacion, conHandicap, onPressYunta, navigation, pruebaKey }) {
  const isCopa = clasificacion === 'CopaEspecial';
  // Para CopaEspecial no hay puesto.general (la API ordena por dia1 desc),
  // así que usamos el índice del array como rank visual.
  const rank = yunta.puesto?.general ?? fallbackRank;
  const top = rank === 1;
  const animales = yunta.animales || [];
  const totDia1 = yunta.totales?.dia1;
  const totDia2 = yunta.totales?.dia2;
  // En clasificatoria el orden es por número de yunta y el total no se
  // muestra (sí los parciales por día).
  const total = clasificacion === 'Clasificatoria'
    ? null
    : isCopa
      ? totDia1
      : (totDia1 != null && totDia2 != null ? Number(totDia1) + Number(totDia2) : null);
  const ultDia1 = yunta.vacas?.ultima_dia1;
  const ultDia2 = yunta.vacas?.ultima_dia2;
  const hasUltima = isCopa ? ultDia1 != null : (ultDia1 != null || ultDia2 != null);
  // En clasificatoria las yuntas van por orden de salida, sin puesto: el
  // header dice "Yunta N" (como el catálogo) en vez del "N°" de posición.
  const esClasificatoria = clasificacion === 'Clasificatoria';
  // Cucarda sólo en la final, y sólo con puesto de verdad: el `fallbackRank`
  // es el índice del array, no un podio.
  const cuc = cucardaFuncional({ puesto: yunta.puesto?.general, clasificacion, pruebaKey });
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 }}>
        {esClasificatoria ? (
          <Text style={{ flex: 1, fontSize: 10, color: t.textMute, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: F.bodyBold }} numberOfLines={1}>
            Yunta {yunta.orden ?? fallbackRank}
          </Text>
        ) : (
          <>
            <Text style={{ fontFamily: F.display, fontSize: 14, color: top ? t.accent : t.text }}>{rank}°</Text>
            <Cucarda c={cuc} size={20} />
            <Text style={{ flex: 1, fontSize: 10, color: t.textMute, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: F.bodyBold }} numberOfLines={1}>Yunta</Text>
          </>
        )}
        {total != null && (
          // Mismo formato que Tipo y Aptitud: valor + unidad "PUNTOS" debajo.
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontFamily: F.mono, fontSize: 13, color: t.text }}>{fmtPts(total)}</Text>
            <Text style={{ fontSize: 9.5, color: t.accent, letterSpacing: 1, marginTop: 1, fontFamily: F.bodyBold }}>PUNTOS</Text>
          </View>
        )}
      </View>
      <View>
        {animales.map((a, i) => (
          <View key={`${a.id ?? 'a'}-${i}`}>
            <RodeoAnimalRow t={t} a={a} conHandicap={conHandicap} onPress={onPressYunta ? () => onPressYunta(yunta) : undefined} navigation={navigation} />
            {i < animales.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
          </View>
        ))}
      </View>
      {conHandicap && <HandicapTotal t={t} animales={animales} />}
      {!isCopa && totDia1 != null && totDia2 != null && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border }}>
          <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.2, textTransform: 'uppercase' }}>Día 1</Text>
          <Text style={{ fontFamily: F.mono, fontSize: 11, color: t.text }}>{fmtPts(totDia1)}</Text>
          <View style={{ width: 1, height: 12, backgroundColor: t.border }} />
          <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.2, textTransform: 'uppercase' }}>Día 2</Text>
          <Text style={{ fontFamily: F.mono, fontSize: 11, color: t.text }}>{fmtPts(totDia2)}</Text>
        </View>
      )}
      {hasUltima && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border }}>
          <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.2, textTransform: 'uppercase' }}>Vaca corrida N°</Text>
          {isCopa ? (
            <Text style={{ fontFamily: F.mono, fontSize: 11, color: t.text }}>{ultDia1}</Text>
          ) : (
            <>
              {ultDia1 != null && (
                <>
                  <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.2, textTransform: 'uppercase' }}>Día 1</Text>
                  <Text style={{ fontFamily: F.mono, fontSize: 11, color: t.text }}>{ultDia1}</Text>
                </>
              )}
              {ultDia1 != null && ultDia2 != null && (
                <View style={{ width: 1, height: 12, backgroundColor: t.border }} />
              )}
              {ultDia2 != null && (
                <>
                  <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.2, textTransform: 'uppercase' }}>Día 2</Text>
                  <Text style={{ fontFamily: F.mono, fontSize: 11, color: t.text }}>{ultDia2}</Text>
                </>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}

function RodeoAnimalRow({ t, a, conHandicap, onPress, navigation }) {
  const jinete = a.jinete ? [a.jinete.nombre, a.jinete.apellido].filter(Boolean).join(' ') : '';
  // Igual que en el catálogo: el handicap sale del nombre y se muestra en su
  // propia línea, debajo del jinete, que es de quien es. Acá la API además lo
  // manda como campo, que es el que gana.
  const { nombre, handicap } = animalConHandicap(a);
  // Con onPress custom (detalle del resultado) se usa ese; sin él, el
  // comportamiento histórico: abrir el pedigree del animal.
  const handlePress = onPress || (() => a.id && navigation.navigate('HorseDetail', { id: a.id }));
  return (
    <TouchableOpacity onPress={handlePress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      {a.box != null && (
        <Text numberOfLines={1} allowFontScaling={false} style={{ width: 44, fontFamily: F.mono, fontSize: 13, color: t.accent, textAlign: 'center' }}>{a.box}</Text>
      )}
      {a.box != null && <View style={{ width: 1, height: 28, backgroundColor: t.border }} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={1}>{nombre || '—'}</Text>
        {!!jinete && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 3, fontFamily: F.mono }} numberOfLines={1}>Jinete: {jinete}</Text>}
        {conHandicap && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 1, fontFamily: F.mono }} numberOfLines={1}>Handicap {fmtPts(handicap || 0)}</Text>}
      </View>
      <Icon name="arrow" size={15} color={t.textDim} />
    </TouchableOpacity>
  );
}

// ── Corral de aparte ─────────────────────────────────────────────
// A diferencia de rodeos es individual (un animal/jinete por resultado, sin
// yuntas ni equipos). Un card acordeón por prueba+categoría; adentro, una fila
// por resultado con puesto, animal, jinete y total.
function CorralSection({ t, pruebas, openDetail, navigation, pruebaKey }) {
  return (
    <View style={{ gap: 10 }}>
      {pruebas.map((p, i) => {
        // Las categorías del corral suelen llamarse "A" / "B" / "C" a secas;
        // les anteponemos "Categoría" salvo que ya vengan con nombre propio
        // (ej. "Categ. ..."). fixCp1252 limpia los guiones mal codificados que
        // trae el backend en los nombres CIO. En CIO el nombre repite la
        // prueba ("Copa Incentivo de Oro – ..."): se recorta y queda solo la
        // subcategoría ("Jinetes menores"), sin el prefijo "Categoría".
        let nom = p.categoria?.nombre != null ? fixCp1252(p.categoria.nombre) : null;
        const esCio = !!nom && /^copa incentivo de oro/i.test(nom);
        if (esCio) nom = nom.replace(/^copa incentivo de oro\s*[–—-]\s*/i, '').trim() || nom;
        const catName = nom
          ? ((esCio || /^categ/i.test(nom)) ? nom : `Categoría ${nom}`)
          : (p.prueba?.nombre || 'Corral de aparte');
        const title = p.clasificacion ? `${catName} · ${p.clasificacion}` : catName;
        const featured = p.clasificacion === 'Final';
        return (
          <CorralCard
            key={`${p.prueba?.id ?? 'p'}-${p.categoria?.id ?? 'c'}-${i}`}
            t={t}
            title={title}
            prueba={p}
            featured={featured}
            pruebaKey={pruebaKey}
            // Tocar una fila abre el detalle del resultado en vez del pedigree.
            onPressResult={openDetail ? (r) => navigation.navigate('ResultDetail', {
              eventoId: openDetail.eventoId,
              prueba: openDetail.prueba,
              pruebaNombre: p.prueba?.nombre,
              categoriaTitle: title,
              clasificacion: p.clasificacion,
              resultado: r,
            }) : undefined}
            navigation={navigation}
          />
        );
      })}
    </View>
  );
}

function CorralCard({ t, title, prueba, featured, onPressResult, navigation, pruebaKey }) {
  const [open, setOpen] = React.useState(false);
  const resultados = prueba.resultados || [];
  if (resultados.length === 0) return null;
  return (
    <View style={{ backgroundColor: t.surface, borderRadius: 12, borderWidth: 1, borderColor: (open || featured) ? withAlpha(t.accent, 0.5) : t.border, overflow: 'hidden' }}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        {featured && (
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="trophy" size={15} color={t.bg} stroke={2.4} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={2}>{title}</Text>
          <Text style={{ fontSize: 10.5, color: t.textMute, fontFamily: F.mono, marginTop: 3 }}>{resultados.length} {resultados.length === 1 ? 'animal' : 'animales'}</Text>
        </View>
        <Icon name="arrow" size={15} color={t.textMute} />
      </TouchableOpacity>
      {open && (
        <View style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          {resultados.map((r, i) => (
            <View key={`r-${r.animal?.id ?? i}`}>
              <CorralResultRow t={t} r={r} fallbackRank={i + 1} clasificacion={prueba.clasificacion} pruebaKey={pruebaKey} onPressResult={onPressResult} navigation={navigation} />
              {i < resultados.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function CorralResultRow({ t, r, fallbackRank, onPressResult, navigation, clasificacion, pruebaKey }) {
  const a = r.animal || {};
  const rank = r.puesto ?? fallbackRank;
  const top = rank === 1;
  const cuc = cucardaFuncional({ puesto: r.puesto, clasificacion, pruebaKey });
  const jinete = a.jinete ? [a.jinete.nombre, a.jinete.apellido].filter(Boolean).join(' ') : '';
  const reg = [a.sba != null && `S.B.A. ${a.sba}`, a.rp != null && `R.P. ${a.rp}`].filter(Boolean).join(' · ');
  // Con onPressResult la fila abre el detalle del resultado (y el pedigree se
  // ve desde ahí); sin él, va directo al pedigree como antes.
  const onPress = onPressResult ? () => onPressResult(r) : () => a.id && navigation.navigate('HorseDetail', { id: a.id });
  return (
    <TouchableOpacity onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <Text numberOfLines={1} allowFontScaling={false} style={{ width: 38, fontFamily: F.display, fontSize: 14, color: top ? t.accent : t.text, textAlign: 'center' }}>{rank}°</Text>
      <Cucarda c={cuc} size={20} style={{ marginLeft: -6 }} />
      <View style={{ width: 1, height: 28, backgroundColor: t.border }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={1}>{a.nombre || '—'}</Text>
        {!!reg && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 3, fontFamily: F.mono }} numberOfLines={1}>{reg}</Text>}
        {!!jinete && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 2, fontFamily: F.mono }} numberOfLines={1}>Jinete: {jinete}</Text>}
      </View>
      {r.total != null && (
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontFamily: F.mono, fontSize: 13, color: t.text }}>{fmtPts(r.total)}</Text>
          <Text style={{ fontSize: 9.5, color: t.accent, letterSpacing: 1, marginTop: 1, fontFamily: F.bodyBold }}>PUNTOS</Text>
        </View>
      )}
      <Icon name="arrow" size={15} color={t.textDim} />
    </TouchableOpacity>
  );
}

// ── Aparte campero ───────────────────────────────────────────────
// Por equipo: una tropilla de animales que aparta junta. Un card acordeón por
// prueba+categoría; adentro, un grupo por equipo (puesto + total + rondas) con
// la fila de cada animal y su jinete.

// Los totales del aparte campero son SEGUNDOS (menor = mejor), no puntos.
// Se muestran como min:seg (ej. 80 → "1:20").
function fmtTiempo(n) {
  if (n == null || Number.isNaN(Number(n))) return null;
  const total = Math.round(Number(n));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
function AparteSection({ t, pruebas, navigation, pruebaKey }) {
  return (
    <View style={{ gap: 10 }}>
      {pruebas.map((p, i) => {
        // Igual que en corral: las categorías suelen llamarse "A"/"B" a secas.
        const nom = p.categoria?.nombre;
        const catName = nom
          ? (/^categ/i.test(String(nom)) ? String(nom) : `Categoría ${nom}`)
          : (p.prueba?.nombre || 'Aparte Campero');
        const title = p.clasificacion ? `${catName} · ${p.clasificacion}` : catName;
        const featured = p.clasificacion === 'Final';
        return (
          <AparteCard
            key={`${p.prueba?.id ?? 'p'}-${p.categoria?.id ?? 'c'}-${i}`}
            t={t}
            title={title}
            prueba={p}
            featured={featured}
            pruebaKey={pruebaKey}
            navigation={navigation}
          />
        );
      })}
    </View>
  );
}

function AparteCard({ t, title, prueba, featured, navigation, pruebaKey }) {
  const [open, setOpen] = React.useState(false);
  const equipos = prueba.equipos || [];
  if (equipos.length === 0) return null;
  return (
    <View style={{ backgroundColor: t.surface, borderRadius: 12, borderWidth: 1, borderColor: (open || featured) ? withAlpha(t.accent, 0.5) : t.border, overflow: 'hidden' }}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        {featured && (
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="trophy" size={15} color={t.bg} stroke={2.4} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={2}>{title}</Text>
          <Text style={{ fontSize: 10.5, color: t.textMute, fontFamily: F.mono, marginTop: 3 }}>{equipos.length} {equipos.length === 1 ? 'equipo' : 'equipos'}</Text>
        </View>
        <Icon name="arrow" size={15} color={t.textMute} />
      </TouchableOpacity>
      {open && (
        <View style={{ borderTopWidth: 1, borderTopColor: t.border }}>
          {equipos.map((e, i) => (
            <View key={`e-${i}`}>
              <AparteEquipo t={t} equipo={e} clasificacion={prueba.clasificacion} pruebaKey={pruebaKey} navigation={navigation} />
              {i < equipos.length - 1 && <Divider t={t} style={{ marginLeft: 0 }} />}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// Un equipo: header chico (puesto + "Equipo" + tiempo total), las filas de
// animales y un renglón por día (tiempo · vacas encerradas) más el Total.
// Los equipos que no corrieron vienen con puesto null → "—".
// Compat: datos viejos cacheados traían `total` en vez de `tiempo`.
function AparteEquipo({ t, equipo, navigation, clasificacion, pruebaKey }) {
  const rank = equipo.puesto;
  const top = rank === 1;
  const cuc = cucardaFuncional({ puesto: rank, clasificacion, pruebaKey });
  const animales = equipo.animales || [];
  const rondas = equipo.rondas || [];
  const tiempoDe = (r) => r?.tiempo ?? r?.total;
  const tiempoTotal = equipo.tiempo ?? equipo.total;
  const encerradas = rondas.map((r) => r?.encerradas);
  const hasEncerradas = encerradas.some((e) => e != null);
  const totalEncerradas = encerradas.reduce((n, e) => n + (e ?? 0), 0);
  const fmtVacas = (n) => `${n} ${n === 1 ? 'vaca' : 'vacas'}`;
  // Un renglón por día (tiempo · vacas encerradas) + el renglón Total.
  const diaRows = rondas
    .map((r, i) => {
      const tiempo = tiempoDe(r);
      if (tiempo == null && r?.encerradas == null) return null;
      const value = [tiempo != null && fmtTiempo(tiempo), r?.encerradas != null && fmtVacas(r.encerradas)]
        .filter(Boolean).join(' · ');
      return { label: `Día ${i + 1}`, value };
    })
    .filter(Boolean);
  if (diaRows.length > 0 && tiempoTotal != null) {
    diaRows.push({
      label: 'Total',
      value: [fmtTiempo(tiempoTotal), hasEncerradas && fmtVacas(totalEncerradas)].filter(Boolean).join(' · '),
    });
  }
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 }}>
        <Text style={{ fontFamily: F.display, fontSize: 14, color: top ? t.accent : t.text }}>{rank != null ? `${rank}°` : '—'}</Text>
        <Cucarda c={cuc} size={20} />
        <Text style={{ flex: 1, fontSize: 10, color: t.textMute, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: F.bodyBold }} numberOfLines={1}>
          {equipo.equipo?.nombre ? `Equipo ${equipo.equipo.nombre}` : 'Equipo'}
        </Text>
        {tiempoTotal != null && (
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontFamily: F.mono, fontSize: 13, color: t.text }}>{fmtTiempo(tiempoTotal)}</Text>
            <Text style={{ fontSize: 9.5, color: t.accent, letterSpacing: 1, marginTop: 1, fontFamily: F.bodyBold }}>TIEMPO</Text>
          </View>
        )}
      </View>
      <View>
        {animales.map((a, i) => (
          <View key={`${a.id ?? 'a'}-${i}`}>
            <AparteAnimalRow t={t} a={a} navigation={navigation} />
            {i < animales.length - 1 && <Divider t={t} style={{ marginLeft: 14 }} />}
          </View>
        ))}
      </View>
      {diaRows.map((row) => (
        <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border }}>
          <Text style={{ width: 52, fontSize: 10, color: t.textMute, letterSpacing: 1.2, textTransform: 'uppercase' }}>{row.label}</Text>
          <Text style={{ fontFamily: F.mono, fontSize: 11, color: t.text }}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

function AparteAnimalRow({ t, a, navigation }) {
  const jinete = a.jinete ? [a.jinete.nombre, a.jinete.apellido].filter(Boolean).join(' ') : '';
  const reg = [a.sba != null && `S.B.A. ${a.sba}`, a.rp != null && `R.P. ${a.rp}`].filter(Boolean).join(' · ');
  return (
    <TouchableOpacity onPress={() => a.id && navigation.navigate('HorseDetail', { id: a.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={1}>{a.nombre || '—'}</Text>
        {!!reg && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 3, fontFamily: F.mono }} numberOfLines={1}>{reg}</Text>}
        {!!jinete && <Text style={{ fontSize: 10.5, color: t.textMute, marginTop: 2, fontFamily: F.mono }} numberOfLines={1}>Jinete: {jinete}</Text>}
      </View>
      <Icon name="arrow" size={15} color={t.textDim} />
    </TouchableOpacity>
  );
}

// ── Info ─────────────────────────────────────────────────────────

// Los tres campos de texto libre del evento, con el rótulo que tienen en el
// admin de la web, en el orden en que importan. Vienen como HTML (la API ya les
// saca las imágenes embebidas en base64) y acá va lo que la ACCC quiera contar
// del evento — el cronograma incluido: mientras lo carguen ahí, aparece solo.
//
// Un evento sin estos textos no muestra nada: el editor viejo deja cáscaras
// vacías, y por eso el filtro es `tieneContenido` y no un chequeo de string.
const TEXTOS_EVENTO = [
  ['informacion_adicional', 'Información adicional'],
  ['descripcion_tarifas',   'Tarifas'],
  ['observaciones',         'Observaciones'],
];

// Rótulo de cada rol de autoridad. Hoy la API manda sólo «jurado», pero
// avisaron que los secretarios van a aparecer con otro `rol` y la misma forma:
// agrupando por rol desde ahora, el día que lleguen no hay que tocar nada ni
// sale un secretario rotulado como jurado.
const ROL_AUTORIDAD = { jurado: 'Jurados', secretario: 'Secretarios' };

// Una fila por rol, con los nombres separados por coma. `jurados` puede venir
// vacío (el evento no tiene autoridades cargadas) o directamente faltar —la API
// omite la clave si se le cae la base de inscripciones—, y en los dos casos no
// hay filas que mostrar.
export function filasAutoridades(jurados) {
  const porRol = new Map();
  (jurados || []).forEach((j) => {
    const nombre = String(j?.nombre || '').trim();
    if (!nombre) return;
    const rol = j?.rol || 'jurado';
    if (!porRol.has(rol)) porRol.set(rol, []);
    porRol.get(rol).push(nombre);
  });
  return [...porRol.entries()].map(([rol, nombres]) => [
    ROL_AUTORIDAD[rol] || `${rol.charAt(0).toUpperCase()}${rol.slice(1)}`,
    nombres.join(', '),
  ]);
}

function InfoTab({ t, event, mapped, catalogo }) {
  const { width } = useWindowDimensions();
  // Las cuentas salen del catálogo, que la pantalla ya trajo para su pestaña.
  // En un evento que todavía no cerró inscripciones esto crece día a día, de
  // ahí el rótulo «inscriptos» y no «animales» a secas.
  const { animales, expositores } = contarCatalogo(catalogo);
  const textos = TEXTOS_EVENTO.filter(([campo]) => tieneContenido(event[campo]));
  const rows = [
    ['Fecha', formatDateLong(event.fecha)],
    event.fecha_hasta && event.fecha_hasta !== event.fecha ? ['Hasta', formatDateLong(event.fecha_hasta)] : null,
    mapped.location ? ['Lugar', mapped.location] : null,
    event.direccion ? ['Dirección', event.direccion] : null,
    event.region?.nombre ? ['Región', event.region.nombre] : null,
    mapped.disciplines.length > 0 ? ['Categorías', mapped.disciplines.join(', ')] : null,
    ...filasAutoridades(event.jurados),
    animales > 0 ? ['Animales inscriptos', String(animales)] : null,
    expositores > 0 ? ['Expositores', String(expositores)] : null,
    event.web ? ['Web', event.web] : null,
    event.email ? ['Email', event.email] : null,
    event.fecha_inscripcion_desde ? ['Inscripción desde', formatDateLong(event.fecha_inscripcion_desde)] : null,
    event.fecha_inscripcion_hasta ? ['Inscripción hasta', formatDateLong(event.fecha_inscripcion_hasta)] : null,
  ].filter(Boolean);

  return (
    <View style={{ marginTop: 18 }}>
      <Card t={t}>
        <View style={{ padding: 4 }}>
          {rows.map(([k, v], i) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: t.border, gap: 12 }}>
              <Text style={{ fontSize: 11.5, color: t.textMute }}>{k}</Text>
              <Text style={{ color: t.text, fontFamily: F.bodyMed, fontSize: 12.5, flex: 1, textAlign: 'right' }}>{String(v)}</Text>
            </View>
          ))}
        </View>
      </Card>

      {textos.map(([campo, titulo]) => (
        <View key={campo} style={{ marginTop: 22 }}>
          <SectionTitle t={t}>{titulo}</SectionTitle>
          {/* HtmlBody se pone sus propios 20 de padding lateral. El contenedor
              de las tabs ya tiene otros 20, así que lo sacamos con un margen
              negativo para que el texto quede alineado con las cards. */}
          <View style={{ marginHorizontal: -20 }}>
            <HtmlBody html={event[campo]} t={t} ancho={width - 40} />
          </View>
        </View>
      ))}
    </View>
  );
}

// ── Helpers visuales ─────────────────────────────────────────────

function SectionTitle({ children, t }) {
  return (
    <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 2, textTransform: 'uppercase', fontFamily: F.bodyBold, marginBottom: 10 }}>
      {children}
    </Text>
  );
}

function EmptyTab({ t, title, text }) {
  return (
    <View style={{ marginTop: 18 }}>
      <Card t={t}>
        <View style={{ padding: 24, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.display, fontSize: 16, color: t.text, marginBottom: 6 }}>{title}</Text>
          <Text style={{ fontSize: 12.5, color: t.textMute, textAlign: 'center', lineHeight: 19 }}>{text}</Text>
        </View>
      </Card>
    </View>
  );
}

function TabLoading({ t }) {
  return (
    <View style={{ marginTop: 24, alignItems: 'center' }}>
      <ActivityIndicator color={t.accent} />
    </View>
  );
}

function CenterMsg({ t, children }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      {children}
    </View>
  );
}
