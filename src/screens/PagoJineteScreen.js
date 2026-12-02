import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, AppState, Linking, Modal } from 'react-native';
import { Icon, Card, Divider, Field, Boton, F } from '../components';
import { withAlpha } from '../theme';
import { useAuth } from '../AuthContext';
import { useMenu } from '../MenuContext';
import {
  buscarJinetePago, mapJinetePago, fetchOpcionesPago, mapOpcionesPago,
  crearPago, mapPagoCreado, fetchPago, mapPago, esperarAcreditacion,
  jinetesNoVigentes, mapJinetesNoVigentes,
} from '../api';
import AltaJineteScreen from './AltaJineteScreen';
import { errorPago } from '../erroresInscripcion';
import { formatDate } from '../format';

// Pagar la cuota de un jinete (o su registro en un evento) con Mercado Pago.
// Contrato en docs/README.md §Pagos de jinetes.
//
// Es la misma pantalla en los dos lugares desde donde se paga, y la diferencia
// es sólo con qué arranca:
//   · como sección del menú, sin nada: arranca en la lista de jinetes no
//     vigentes, igual que la web, y de ahí se elige a quién pagarle. El buscar
//     por documento queda a un toque, porque la lista sólo trae a los que
//     deben: para adelantar una cuota al día, o registrar en un evento a un
//     jinete vigente, el documento es el único camino. Y de ahí también sale el
//     alta de un jinete nuevo, que la web encadena con el pago;
//   · desde el alta, con `jinete` ya puesto (el que salió impago), así que
//     empieza directamente en las opciones. Ahí no se vuelve a pedir el
//     documento, que la app ya no tiene y no tiene por qué volver a pedir.
//
// Tres cosas de acá que no son estéticas:
//
// 1. **El checkout se abre afuera** (`Linking.openURL`), no en un WebView. Es
//    la pantalla de pago de un tercero: no corre adentro de la app, y así el
//    socio ve la barra de direcciones de Mercado Pago y sus medios guardados.
// 2. **La vuelta no dice nada.** MP vuelve a una página del sitio que no trae
//    datos, así que lo que cierra el flujo es consultar el pago. Se dispara
//    cuando la app vuelve al frente (AppState) y también con un botón, porque
//    el socio puede volver por el multitarea sin que el navegador se cierre.
// 3. **Acredita el webhook, no la vuelta**: un pago aprobado tarda unos
//    segundos en verse, y uno rechazado queda `pendiente` (en el checkout se
//    puede reintentar con otro medio). Por eso «sigue pendiente» no se pinta
//    como un fracaso.

const CONCEPTOS = {
  anual: { titulo: 'Cuota anual', detalle: 'Queda paga por un año desde hoy.' },
  semestral: { titulo: 'Cuota semestral', detalle: 'Queda paga por seis meses desde hoy.' },
  evento: { titulo: 'Registro en un evento', detalle: 'Habilita al jinete sólo para ese evento.' },
};

// Entero en pesos, con punto de miles. `Intl` no está garantizado en Hermes
// para todos los locales, así que el separador se pone a mano.
export function formatMonto(n) {
  if (!Number.isFinite(n)) return '';
  return `$ ${String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

const nombreJinete = (j) => [j?.nombre, j?.apellido].filter(Boolean).join(' ').trim() || 'Jinete';

export default function PagoJineteScreen({ t, topInset, onBack, jinete: jineteInicial = null, onAcreditado }) {
  const { status } = useAuth();
  const { openSection } = useMenu();
  // `jinete` es el id elegido; con uno puesto la pantalla arranca en opciones.
  const [jinete, setJinete] = React.useState(jineteInicial);
  // El pago en curso: lo que devolvió POST /pagos, más el último estado leído.
  const [pago, setPago] = React.useState(null);
  // El buscar por documento, que es el camino alternativo a la lista.
  const [porDocumento, setPorDocumento] = React.useState(false);
  // El alta de un jinete nuevo, que termina en el pago de ese mismo jinete.
  const [porAlta, setPorAlta] = React.useState(false);
  // Sube al volver de un pago: el jinete que se pagó ya no está en deuda, así
  // que la lista que quedó atrás está vieja.
  const [recarga, setRecarga] = React.useState(0);

  const titulo = pago ? 'El pago'
    : jinete ? 'Pagar la cuota'
      : porDocumento ? 'Buscar por documento'
        : 'Jinetes no vigentes';

  // Alta hecha: el contrato ya dijo que lo que sigue es pagarle (`siguiente`
  // es `pagar`, o el 409 devolvió el jinete que ya estaba), así que se cierra
  // el alta y se cae en las opciones de ese jinete.
  const desdeAlta = (j) => {
    setPorAlta(false);
    setJinete(j.id);
  };

  // Volver: si hay un pago en curso o un jinete elegido, se vuelve un paso
  // adentro de la pantalla. Desde el alta no hay paso previo, así que el jinete
  // inicial no se puede «desarmar».
  const volver = () => {
    if (pago) { setPago(null); return; }
    if (jinete && !jineteInicial) { setJinete(null); return; }
    if (porDocumento) { setPorDocumento(false); return; }
    onBack?.();
  };

  // Terminado el pago, el camino de vuelta es la lista (o el buscar), no las
  // opciones del mismo jinete: lo que había para pagar ahí ya se pagó. Desde el
  // alta no hay a dónde volver adentro de la pantalla, así que «Listo» cierra
  // la hoja y devuelve al socio a la inscripción que venía armando.
  const terminar = () => {
    setPago(null);
    if (jineteInicial) { onBack?.(); return; }
    setJinete(null);
    setRecarga((n) => n + 1);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: topInset }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
        <TouchableOpacity
          onPress={volver}
          accessibilityLabel="Volver"
          style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="arrowL" size={18} color={t.text} />
        </TouchableOpacity>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: t.text, flex: 1 }} numberOfLines={1}>{titulo}</Text>
      </View>

      {status === 'out' ? (
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: t.textMute, lineHeight: 21 }}>
            El pago queda a nombre de tu cuenta, así que hay que entrar para hacerlo.
          </Text>
          <Boton t={t} label="Ingresar" onPress={() => openSection('cuenta')} style={{ marginTop: 18 }} />
        </View>
      ) : pago ? (
        <PasoPago t={t} pago={pago} onAcreditado={onAcreditado} onVolver={terminar} />
      ) : jinete ? (
        <PasoOpciones t={t} jinete={jinete} onPago={setPago} />
      ) : porDocumento ? (
        <PasoBuscar t={t} onElegir={setJinete} onAlta={() => setPorAlta(true)} />
      ) : (
        <PasoLista
          t={t}
          recarga={recarga}
          onElegir={setJinete}
          onPorDocumento={() => setPorDocumento(true)}
          onAlta={() => setPorAlta(true)}
        />
      )}

      {/* El alta va por encima y no como otro paso: el jinete nuevo no está en
          ninguna de las dos búsquedas de atrás, así que volver a ellas no
          serviría — lo que sigue es pagarle. */}
      <Modal visible={porAlta} animationType="slide" statusBarTranslucent onRequestClose={() => setPorAlta(false)}>
        <AltaJineteScreen t={t} topInset={topInset} onBack={() => setPorAlta(false)} onCreado={desdeAlta} />
      </Modal>
    </View>
  );
}

// ── Paso 1: los jinetes que deben ───────────────────────────────────
//
// La lista «Jinetes No Vigentes» de la web. Dos cosas que conviene decir en
// pantalla porque si no sorprenden:
//
//   · **No son los jinetes del expositor**: es el padrón entero de validados
//     que no están al día. La web tampoco los acota, y la API menos todavía
//     (no sabe de quién es cada jinete). De ahí el filtro y las páginas.
//   · **Los exentos y los menores de 13 no están.** Un socio o un bonificado no
//     paga cuota, así que no debe; a un menor la web tampoco se lo cobra.
//
// El filtro se manda cuando se toca Buscar y no a cada letra: son miles de
// jinetes y un POST por tecla. Los dos campos se combinan con Y.
function PasoLista({ t, recarga, onElegir, onPorDocumento, onAlta }) {
  const [apellido, setApellido] = React.useState('');
  const [nombre, setNombre] = React.useState('');
  // Lo que se pidió, no lo que se está tecleando. Es un objeto nuevo en cada
  // búsqueda a propósito: así volver a buscar lo mismo igual recarga.
  const [filtro, setFiltro] = React.useState({ apellido: '', nombre: '' });
  const [pagina, setPagina] = React.useState(1);
  const [datos, setDatos] = React.useState(null);
  const [cargando, setCargando] = React.useState(true);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    let cancelado = false;
    setCargando(true); setError(null);
    jinetesNoVigentes({ ...filtro, pagina })
      .then((r) => {
        if (cancelado) return;
        const nuevos = mapJinetesNoVigentes(r);
        // La página 1 reemplaza; las que siguen se suman a lo que ya se vio.
        setDatos((prev) => (pagina === 1 || !prev
          ? nuevos
          : { ...nuevos, jinetes: [...prev.jinetes, ...nuevos.jinetes] }));
      })
      .catch((e) => { if (!cancelado) setError(errorPago(e)); })
      .then(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
  }, [filtro, pagina, recarga]);

  const buscar = () => { setPagina(1); setFiltro({ apellido, nombre }); };
  const hayFiltro = !!(filtro.apellido || filtro.nombre);
  const faltan = datos ? datos.total - datos.jinetes.length : 0;

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20, marginBottom: 18 }}>
        Todos los jinetes validados con la cuota vencida. El pago queda a nombre de tu cuenta.
      </Text>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field t={t} label="Apellido" placeholder="Parte del apellido" value={apellido} onChange={setApellido} onSubmitEditing={buscar} />
        </View>
        <View style={{ flex: 1 }}>
          <Field t={t} label="Nombre" placeholder="Parte del nombre" value={nombre} onChange={setNombre} onSubmitEditing={buscar} />
        </View>
      </View>
      <Boton t={t} label="Buscar" onPress={buscar} loading={cargando && pagina === 1} disabled={cargando} style={{ marginTop: 14 }} />

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16, paddingVertical: 14 }}>
        <TouchableOpacity onPress={onPorDocumento} accessibilityRole="button">
          <Text style={{ fontFamily: F.bodyBold, fontSize: 13, color: t.accent }}>Buscar por documento</Text>
        </TouchableOpacity>
        <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textDim }}>·</Text>
        <TouchableOpacity onPress={onAlta} accessibilityRole="button">
          <Text style={{ fontFamily: F.bodyBold, fontSize: 13, color: t.accent }}>Dar de alta un jinete</Text>
        </TouchableOpacity>
      </View>

      {error && !datos && (
        <Card t={t} style={{ padding: 16 }}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
          {error.reintentable && <Boton t={t} label="Probar de nuevo" onPress={buscar} style={{ marginTop: 14 }} />}
        </Card>
      )}

      {datos && (
        <>
          <Text style={{ fontFamily: F.body, fontSize: 12, color: t.textMute, marginBottom: 12 }}>
            {datos.total === 0
              ? (hayFiltro ? 'Ningún jinete con la cuota vencida coincide con eso.' : 'No hay jinetes con la cuota vencida.')
              : `${datos.total} ${datos.total === 1 ? 'jinete' : 'jinetes'} con la cuota vencida`}
          </Text>
          <View style={{ gap: 10 }}>
            {datos.jinetes.map((j) => (
              <TouchableOpacity
                key={j.id}
                onPress={() => onElegir(j.id)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`Realizar Pago de ${nombreJinete(j)}`}
              >
                <Card t={t} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.display, fontSize: 15, color: t.text }} numberOfLines={1}>
                      {[j.apellido, j.nombre].filter(Boolean).join(', ')}
                    </Text>
                    <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 3 }}>
                      {j.vigenteHasta ? `Venció el ${formatDate(j.vigenteHasta)}` : 'Nunca pagó la cuota'}
                    </Text>
                  </View>
                  {/* El mismo rótulo de la web, que es donde el expositor ya lo
                      conoce. */}
                  <Text style={{ fontFamily: F.bodyBold, fontSize: 12.5, color: t.accent }}>Realizar Pago</Text>
                </Card>
              </TouchableOpacity>
            ))}
          </View>

          {faltan > 0 && (
            <Boton
              t={t}
              label={`Ver ${Math.min(faltan, datos.porPagina || faltan)} más`}
              accessibilityLabel="Ver más jinetes"
              onPress={() => setPagina((n) => n + 1)}
              loading={cargando}
              disabled={cargando}
              style={{ marginTop: 16 }}
            />
          )}

          {/* Un error pidiendo otra página no borra lo que ya se vio. */}
          {error && (
            <Card t={t} style={{ padding: 14, marginTop: 16 }}>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}

// ── Paso 1 bis: el jinete, por documento ────────────────────────────
//
// El camino para pagarle a un jinete que NO está en la lista: uno que está al
// día (adelantar la cuota, o registrarlo en un evento) o uno que se busca por
// número y no por nombre.
//
// La coincidencia es exacta, no por prefijo: con el documento a medias no
// devuelve nada. Eso hay que decirlo en la pantalla, porque si no un resultado
// vacío parece un jinete que no existe.
//
// El documento va en el body del POST y **no se guarda ni se registra**: no
// queda en el estado más allá del campo, no viaja en ninguna URL y no entra en
// `POST /uso` (el `cual` de la búsqueda vacía es la sección, nunca el término).
function PasoBuscar({ t, onElegir, onAlta }) {
  const [documento, setDocumento] = React.useState('');
  const [buscando, setBuscando] = React.useState(false);
  const [resultados, setResultados] = React.useState(null);
  const [error, setError] = React.useState(null);

  const limpio = documento.replace(/\D/g, '');
  const puede = limpio.length >= 6 && limpio.length <= 11 && !buscando;

  const buscar = async () => {
    setBuscando(true); setError(null); setResultados(null);
    try {
      const r = await buscarJinetePago({ documento: limpio });
      setResultados((Array.isArray(r) ? r : r?.data || []).map(mapJinetePago));
    } catch (e) {
      setError(errorPago(e).texto);
    } finally {
      setBuscando(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20, marginBottom: 18 }}>
        Podés pagarle a cualquier jinete validado, esté al día o no. El pago queda a nombre de tu cuenta.
      </Text>
      <Field
        t={t}
        label="Documento"
        placeholder="Número de documento, completo"
        value={documento}
        onChange={setDocumento}
        keyboardType="number-pad"
        onSubmitEditing={() => puede && buscar()}
      />
      <Boton t={t} label="Buscar" onPress={buscar} disabled={!puede} loading={buscando} style={{ marginTop: 18 }} />

      {error && (
        <Card t={t} style={{ padding: 14, marginTop: 16 }}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error}</Text>
        </Card>
      )}

      {resultados && resultados.length === 0 && (
        <>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, marginTop: 18, lineHeight: 19 }}>
            No encontramos ningún jinete con ese documento. Tiene que ser el número completo y exacto.
          </Text>
          {/* Que no esté es justo el momento de darlo de alta: acá el socio ya
              tecleó el documento y sabe que no existe. */}
          <Boton t={t} label="Dar de alta un jinete" onPress={onAlta} style={{ marginTop: 16 }} />
        </>
      )}

      <View style={{ marginTop: 18, gap: 10 }}>
        {(resultados || []).map((j) => (
          <TouchableOpacity key={j.id} onPress={() => onElegir(j.id)} activeOpacity={0.8}>
            <Card t={t} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ fontFamily: F.display, fontSize: 15, color: t.text, flex: 1 }}>{nombreJinete(j)}</Text>
              <Icon name="arrow" size={16} color={t.textMute} />
            </Card>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

// ── Paso 2: qué se puede pagar ──────────────────────────────────────
function PasoOpciones({ t, jinete, onPago }) {
  const [datos, setDatos] = React.useState(null); // null = cargando
  const [error, setError] = React.useState(null);
  const [intento, setIntento] = React.useState(0);
  const [creando, setCreando] = React.useState(null); // el concepto en curso
  const [evento, setEvento] = React.useState(null);   // evento elegido

  React.useEffect(() => {
    let cancelado = false;
    setDatos(null); setError(null);
    fetchOpcionesPago(jinete)
      .then((r) => { if (!cancelado) setDatos(mapOpcionesPago(r)); })
      .catch((e) => { if (!cancelado) setError(errorPago(e)); });
    return () => { cancelado = true; };
  }, [jinete, intento]);

  const crear = async (concepto, eventoId) => {
    setCreando(concepto); setError(null);
    try {
      onPago(mapPagoCreado(await crearPago({ jinete, concepto, evento: eventoId })));
    } catch (e) {
      // `pago_no_pendiente` trae el pago que se acreditó mientras se pedía la
      // preferencia: no es un error que mostrar, es el pago que hay que ir a
      // ver. Sin el `id` no hay a dónde ir, y ahí sí se muestra el texto.
      if (e?.code === 'pago_no_pendiente' && e?.id) { onPago({ id: e.id }); return; }
      setError(errorPago(e));
    } finally {
      setCreando(null);
    }
  };

  if (datos === null && !error) {
    return <View style={{ paddingTop: 30, alignItems: 'center' }}><ActivityIndicator color={t.accent} /></View>;
  }

  if (error && !datos) {
    return (
      <View style={{ paddingHorizontal: 20 }}>
        <Card t={t} style={{ padding: 16 }}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
          {error.reintentable && (
            <Boton t={t} label="Probar de nuevo" onPress={() => setIntento((n) => n + 1)} style={{ marginTop: 14 }} />
          )}
        </Card>
      </View>
    );
  }

  const opcionEvento = datos.opciones.find((o) => o.concepto === 'evento') || null;

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <Text style={{ fontFamily: F.display, fontSize: 19, color: t.text }}>{nombreJinete(datos.jinete)}</Text>
      {/* La fecha sola no alcanza: un jinete vencido en 2020 leía «Cuota paga
          hasta el 01/01/2020», que dice justo lo contrario de lo que pasa. */}
      <Text style={{ fontFamily: F.body, fontSize: 12.5, color: vigente(datos.vigenteHasta) ? t.textMute : t.live, marginTop: 5 }}>
        {!datos.vigenteHasta
          ? 'Sin cuota paga'
          : vigente(datos.vigenteHasta)
            ? `Cuota paga hasta el ${formatDate(datos.vigenteHasta)}`
            : `Cuota vencida el ${formatDate(datos.vigenteHasta)}`}
      </Text>

      {/* El pendiente de hoy: antes que ofrecerle pagar otra vez, se le ofrece
          ver en qué quedó el que ya empezó. */}
      {datos.pagoPendiente && (
        <TouchableOpacity onPress={() => onPago({ id: datos.pagoPendiente.id })} activeOpacity={0.8} style={{ marginTop: 16 }}>
          <Card t={t} style={{ padding: 14, borderColor: withAlpha(t.accent, 0.4) }}>
            <Text style={{ fontFamily: F.bodyBold, fontSize: 13, color: t.text }}>Tenés un pago empezado hoy</Text>
            <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 4, lineHeight: 18 }}>
              {CONCEPTOS[datos.pagoPendiente.concepto]?.titulo || 'Un pago'}, sin terminar. Tocá para ver en qué quedó.
            </Text>
          </Card>
        </TouchableOpacity>
      )}

      {datos.exento ? (
        <Card t={t} style={{ padding: 16, marginTop: 18 }}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>
            {datos.exento === 'socio'
              ? 'Este jinete es socio de la ACCC y no paga cuota.'
              : 'Este jinete está bonificado y no paga cuota.'}
          </Text>
        </Card>
      ) : datos.opciones.length === 0 ? (
        <Card t={t} style={{ padding: 16, marginTop: 18 }}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>
            No hay nada para pagar por este jinete hoy.
          </Text>
        </Card>
      ) : (
        <>
          {/* Pagar antes de vencer no suma: la cuota arranca hoy, igual que en
              la web. Es dinero que el socio pierde sin que nada se lo diga, así
              que se avisa antes y no después. */}
          {vigente(datos.vigenteHasta) && (
            <Card t={t} style={{ padding: 14, marginTop: 16, borderColor: withAlpha(t.live, 0.45) }}>
              <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, lineHeight: 18 }}>
                La cuota de este jinete todavía está paga. Si pagás ahora, la nueva arranca hoy: los días que le quedaban no se suman.
              </Text>
            </Card>
          )}

          <View style={{ marginTop: 18, gap: 10 }}>
            {datos.opciones.filter((o) => o.concepto !== 'evento').map((o) => (
              <OpcionCard
                key={o.concepto}
                t={t}
                opcion={o}
                cargando={creando === o.concepto}
                deshabilitado={!!creando}
                onPress={() => crear(o.concepto)}
              />
            ))}
          </View>

          {opcionEvento && opcionEvento.eventos.length > 0 && (
            <>
              <Text style={{ fontFamily: F.bodyBold, fontSize: 11, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', marginTop: 26, marginBottom: 12 }}>
                O sólo para un evento
              </Text>
              <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, lineHeight: 18, marginBottom: 12 }}>
                {formatMonto(opcionEvento.monto)} por evento. Habilita al jinete sólo para ése.
              </Text>
              <View style={{ gap: 10 }}>
                {opcionEvento.eventos.map((e) => {
                  const elegido = evento === e.id;
                  return (
                    <TouchableOpacity
                      key={e.id}
                      onPress={() => setEvento(elegido ? null : e.id)}
                      disabled={!!creando}
                      activeOpacity={0.8}
                    >
                      <Card t={t} style={{ padding: 14, borderColor: elegido ? t.accent : t.border }}>
                        <Text style={{ fontFamily: F.display, fontSize: 14.5, color: t.text }} numberOfLines={2}>{e.denominacion}</Text>
                        {e.desde && (
                          <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 4 }}>
                            Desde el {formatDate(e.desde)}
                          </Text>
                        )}
                      </Card>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Boton
                t={t}
                label={`Pagar ${formatMonto(opcionEvento.monto)}`}
                accessibilityLabel="Pagar el registro en el evento"
                onPress={() => crear('evento', evento)}
                disabled={!evento || !!creando}
                loading={creando === 'evento'}
                style={{ marginTop: 16 }}
              />
            </>
          )}
        </>
      )}

      {/* Un error al crear el pago, con las opciones ya en pantalla: va abajo y
          no reemplaza la lista, porque el socio puede elegir otra cosa. */}
      {error && datos && (
        <Card t={t} style={{ padding: 14, marginTop: 18 }}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
        </Card>
      )}
    </ScrollView>
  );
}

// ¿La cuota sigue vigente? Una fecha ISO posterior a hoy. Se compara como
// texto (las dos son `YYYY-MM-DD`), que evita la zona horaria del `Date`.
// `null` —nunca pagó— no es vigente, y una fecha pasada tampoco.
export function vigente(iso, hoy) {
  const y = hoy || new Date().toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(String(iso)) && String(iso) > y;
}

function OpcionCard({ t, opcion, cargando, deshabilitado, onPress }) {
  const c = CONCEPTOS[opcion.concepto] || { titulo: opcion.concepto, detalle: '' };
  return (
    <TouchableOpacity onPress={onPress} disabled={deshabilitado} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`${c.titulo}, ${formatMonto(opcion.monto)}`}>
      <Card t={t} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.display, fontSize: 15.5, color: t.text }}>{c.titulo}</Text>
          <Text style={{ fontFamily: F.body, fontSize: 12, color: t.textMute, marginTop: 4, lineHeight: 17 }}>
            {opcion.vigenteHasta ? `Paga hasta el ${formatDate(opcion.vigenteHasta)}.` : c.detalle}
          </Text>
        </View>
        {cargando
          ? <ActivityIndicator color={t.accent} />
          : <Text style={{ fontFamily: F.mono, fontSize: 16, color: t.accent }}>{formatMonto(opcion.monto)}</Text>}
      </Card>
    </TouchableOpacity>
  );
}

// ── Paso 3: el checkout y la vuelta ─────────────────────────────────
//
// Al entrar se abre el checkout una vez. Después, cada vez que la app vuelve al
// frente se consulta el pago: ése es el único camino, porque la página de
// vuelta de MP no trae datos y no hay deep link que avise.
function PasoPago({ t, pago, onAcreditado, onVolver }) {
  const [estado, setEstado] = React.useState(null); // el último GET /pagos/{id}
  const [consultando, setConsultando] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [abierto, setAbierto] = React.useState(false);
  const avisado = React.useRef(false);

  const consultar = React.useCallback(async (conEspera) => {
    setConsultando(true); setError(null);
    try {
      const p = conEspera
        ? await esperarAcreditacion(pago.id)
        : mapPago(await fetchPago(pago.id));
      setEstado(p);
      if (p?.estado === 'acreditado' && !avisado.current) {
        avisado.current = true;
        onAcreditado?.(p);
      }
    } catch (e) {
      setError(errorPago(e).texto);
    } finally {
      setConsultando(false);
    }
  }, [pago.id, onAcreditado]);

  // El checkout, una sola vez. Un pago que ya venía empezado (el pendiente de
  // hoy, o el `pago_no_pendiente`) llega sin `checkoutUrl`: ahí no hay nada que
  // abrir y se va derecho a consultar en qué quedó.
  React.useEffect(() => {
    if (!pago.checkoutUrl) { consultar(false); return; }
    Linking.openURL(pago.checkoutUrl).then(() => setAbierto(true)).catch(() => {
      setError('No pudimos abrir Mercado Pago. Probá de nuevo.');
    });
  }, []);

  // Al volver al frente, consultar con espera: acredita el webhook, así que un
  // pago aprobado puede tardar unos segundos en verse.
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && estado?.estado !== 'acreditado') consultar(true);
    });
    return () => sub.remove();
  }, [consultar, estado?.estado]);

  const acreditado = estado?.estado === 'acreditado';
  const anulado = estado?.estado === 'anulado';

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <Card t={t} style={{ padding: 18, borderColor: acreditado ? withAlpha(t.accent, 0.5) : t.border }}>
        <Text style={{ fontFamily: F.display, fontSize: 17, color: t.text }}>
          {acreditado ? 'Pago acreditado' : anulado ? 'El pago se anuló' : 'Esperando el pago'}
        </Text>
        <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, marginTop: 8, lineHeight: 19 }}>
          {acreditado
            ? `${CONCEPTOS[estado.concepto]?.titulo || 'El pago'} de ${nombreJinete(estado.jinete)}${estado.vigenteHasta ? `, paga hasta el ${formatDate(estado.vigenteHasta)}` : ''}.`
            : anulado
              ? 'Este pago quedó anulado. Si querés, podés empezar uno nuevo.'
              : 'Terminá el pago en Mercado Pago y volvé a la app. La acreditación puede tardar unos segundos.'}
        </Text>
        {estado?.monto != null && !anulado && (
          <Text style={{ fontFamily: F.mono, fontSize: 18, color: t.accent, marginTop: 10 }}>{formatMonto(estado.monto)}</Text>
        )}
        {estado?.evento?.denominacion && (
          <Text style={{ fontFamily: F.body, fontSize: 12, color: t.textMute, marginTop: 6 }} numberOfLines={2}>
            {estado.evento.denominacion}
          </Text>
        )}
      </Card>

      {!acreditado && !anulado && (
        <>
          {/* El socio puede volver por el multitarea sin cerrar el navegador, y
              ahí el AppState no dispara. El botón es el camino a mano. */}
          <Boton
            t={t}
            label="Ya pagué, ver el estado"
            onPress={() => consultar(true)}
            loading={consultando}
            disabled={consultando}
            style={{ marginTop: 18 }}
          />
          {pago.checkoutUrl && (
            <TouchableOpacity onPress={() => Linking.openURL(pago.checkoutUrl).catch(() => {})} style={{ marginTop: 12, padding: 14, alignItems: 'center' }}>
              <Text style={{ fontFamily: F.bodyBold, fontSize: 13.5, color: t.accent }}>
                {abierto ? 'Volver a abrir Mercado Pago' : 'Abrir Mercado Pago'}
              </Text>
            </TouchableOpacity>
          )}
          {/* Un pago rechazado en MP sigue `pendiente`: el socio puede
              reintentar con otro medio en el mismo checkout. Decirle que el
              pago «falló» sería mandarlo a empezar de nuevo sin necesidad. */}
          {estado?.estado === 'pendiente' && !consultando && (
            <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 14, lineHeight: 18 }}>
              Todavía no está acreditado. Si el pago te dio rechazado, podés volver al checkout y probar con otro medio.
            </Text>
          )}
        </>
      )}

      {error && (
        <Card t={t} style={{ padding: 14, marginTop: 16 }}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error}</Text>
        </Card>
      )}

      {(acreditado || anulado) && (
        <>
          <Divider t={t} style={{ marginTop: 22 }} />
          <Boton t={t} label="Listo" onPress={onVolver} style={{ marginTop: 18 }} />
        </>
      )}
    </ScrollView>
  );
}
