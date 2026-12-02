import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Icon, Card, Divider, Boton, F } from '../components';
import { withAlpha } from '../theme';
import { useAuth } from '../AuthContext';
import { useMenu } from '../MenuContext';
import { fetchPagos, mapPagos, fetchPago, mapPago } from '../api';
import { errorPago } from '../erroresInscripcion';
import { formatDate } from '../format';
import { formatMonto } from './PagoJineteScreen';

// Sección «Mis pagos»: los pagos de cuota de jinetes que hizo esta cuenta, con
// su estado y su detalle.
//
// Tres cosas que no son estéticas:
//
// 1. **Son los pagos del USUARIO, no los de un jinete.** Un mismo jinete puede
//    aparecer muchas veces, y un pago que otro expositor hizo por ese jinete
//    no está acá. Hay que decirlo, porque «mis pagos» invita a leerlo al revés.
// 2. **`pendiente` no es un fracaso.** Acredita el webhook de Mercado Pago, no
//    la vuelta del navegador, y un pago rechazado también queda `pendiente`
//    porque en el checkout se puede reintentar con otro medio. Así que el
//    estado se muestra tal cual, sin pintarlo de rojo ni llamarlo «fallido».
// 3. **El detalle se vuelve a pedir.** La fila de la lista alcanza para el
//    resumen, pero al abrir uno se consulta `GET /pagos/{id}`: es la lectura
//    fresca, y entre que se cargó la lista y se tocó la fila el webhook puede
//    haber acreditado. Mientras llega se muestra lo que ya se tenía, así que
//    la pantalla nunca aparece vacía.

const CONCEPTOS = { anual: 'Cuota anual', semestral: 'Cuota semestral', evento: 'Registro en un evento' };

// `acreditado` es el único que cierra bien; `anulado` es el único que está mal.
// `pendiente` queda neutro a propósito (ver 2 arriba).
const ESTADOS = {
  acreditado: { label: 'Acreditado', tono: 'ok' },
  pendiente: { label: 'Pendiente', tono: 'neutro' },
  anulado: { label: 'Anulado', tono: 'mal' },
};

const FORMAS = {
  mercado_pago: 'Mercado Pago',
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  cheque: 'Cheque',
  saldo_a_favor: 'Saldo a favor',
};

// La API devuelve `fecha` con hora ("2026-12-02 13:47:53"), que `formatDate`
// deja pasar de largo porque sólo entiende la fecha sola.
export function fechaHora(s) {
  if (!s) return '';
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return formatDate(s);
  return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`;
}

const nombreJinete = (j) => [j?.apellido, j?.nombre].filter(Boolean).join(', ').trim() || 'Jinete';

function Estado({ t, estado, grande }) {
  const e = ESTADOS[estado] || { label: estado || 'Sin estado', tono: 'neutro' };
  const color = e.tono === 'ok' ? t.success : e.tono === 'mal' ? t.live : t.textMute;
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: withAlpha(color, 0.14) }}>
      <Text style={{ fontFamily: F.bodyBold, fontSize: grande ? 12.5 : 11, color }}>{e.label}</Text>
    </View>
  );
}

export default function MisPagosScreen({ t, topInset, onBack }) {
  const { status } = useAuth();
  const { openSection } = useMenu();
  const [pagina, setPagina] = React.useState(1);
  const [datos, setDatos] = React.useState(null);
  const [cargando, setCargando] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [intento, setIntento] = React.useState(0);
  // El pago abierto. Es un sub-estado y no una ruta: las secciones del menú no
  // están en el stack, así que acá no hay `navigation` ni back nativo.
  const [sel, setSel] = React.useState(null);

  React.useEffect(() => {
    if (status !== 'in') return undefined;
    let cancelado = false;
    setCargando(true); setError(null);
    fetchPagos({ pagina })
      .then((r) => {
        if (cancelado) return;
        const nuevos = mapPagos(r);
        setDatos((prev) => (pagina === 1 || !prev
          ? nuevos
          : { ...nuevos, pagos: [...prev.pagos, ...nuevos.pagos] }));
      })
      .catch((e) => { if (!cancelado) setError(errorPago(e)); })
      .then(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
  }, [pagina, intento, status]);

  const recargar = () => { setPagina(1); setIntento((n) => n + 1); };
  const faltan = datos ? datos.total - datos.pagos.length : 0;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: topInset }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
        <TouchableOpacity
          onPress={() => (sel ? setSel(null) : onBack?.())}
          accessibilityLabel="Volver"
          style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="arrowL" size={18} color={t.text} />
        </TouchableOpacity>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: t.text, flex: 1 }} numberOfLines={1}>
          {sel ? 'El pago' : 'Mis pagos'}
        </Text>
      </View>

      {status === 'out' ? (
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: t.textMute, lineHeight: 21 }}>
            Los pagos son los de tu cuenta, así que hay que entrar para verlos.
          </Text>
          <Boton t={t} label="Ingresar" onPress={() => openSection('cuenta')} style={{ marginTop: 18 }} />
        </View>
      ) : sel ? (
        <Detalle t={t} inicial={sel} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20, marginBottom: 18 }}>
            Las cuotas de jinetes que pagaste con esta cuenta, de la más reciente a la más vieja.
          </Text>

          {cargando && !datos && <ActivityIndicator color={t.accent} style={{ marginTop: 20 }} />}

          {error && !datos && (
            <Card t={t} style={{ padding: 16 }}>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
              {error.reintentable && <Boton t={t} label="Probar de nuevo" onPress={recargar} style={{ marginTop: 14 }} />}
            </Card>
          )}

          {datos && datos.total === 0 && (
            <Card t={t} style={{ padding: 16 }}>
              <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20 }}>
                Todavía no hiciste ningún pago con esta cuenta.
              </Text>
            </Card>
          )}

          {datos && datos.total > 0 && (
            <>
              <Text style={{ fontFamily: F.body, fontSize: 12, color: t.textMute, marginBottom: 12 }}>
                {`${datos.total} ${datos.total === 1 ? 'pago' : 'pagos'}`}
              </Text>

              <View style={{ gap: 10 }}>
                {datos.pagos.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => setSel(p)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver el pago de ${nombreJinete(p.jinete)}`}
                  >
                    <Card t={t} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: F.display, fontSize: 15, color: t.text }} numberOfLines={1}>
                          {nombreJinete(p.jinete)}
                        </Text>
                        <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 3 }}>
                          {`${CONCEPTOS[p.concepto] || p.concepto || 'Pago'} · ${fechaHora(p.fecha)}`}
                        </Text>
                        <View style={{ marginTop: 8 }}><Estado t={t} estado={p.estado} /></View>
                      </View>
                      <Text style={{ fontFamily: F.bodyBold, fontSize: 14, color: t.text }}>{formatMonto(p.monto)}</Text>
                    </Card>
                  </TouchableOpacity>
                ))}
              </View>

              {faltan > 0 && (
                <Boton
                  t={t}
                  label={`Ver ${Math.min(faltan, datos.porPagina || faltan)} más`}
                  accessibilityLabel="Ver más pagos"
                  onPress={() => setPagina((n) => n + 1)}
                  loading={cargando}
                  disabled={cargando}
                  style={{ marginTop: 16 }}
                />
              )}

              {error && (
                <Card t={t} style={{ padding: 14, marginTop: 16 }}>
                  <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
                </Card>
              )}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

// ── El detalle ──────────────────────────────────────────────────────
//
// Arranca con la fila de la lista y la reemplaza por lo que devuelve
// `GET /pagos/{id}`. Si esa consulta falla, se queda con lo que ya tenía y lo
// dice en una línea: lo de la lista no deja de ser cierto porque el refresco
// no haya salido.
function Detalle({ t, inicial }) {
  const [pago, setPago] = React.useState(inicial);
  const [refrescando, setRefrescando] = React.useState(true);
  const [viejo, setViejo] = React.useState(false);

  React.useEffect(() => {
    let cancelado = false;
    setRefrescando(true); setViejo(false);
    fetchPago(inicial.id)
      .then((r) => { if (!cancelado) setPago(mapPago(r)); })
      .catch(() => { if (!cancelado) setViejo(true); })
      .then(() => { if (!cancelado) setRefrescando(false); });
    return () => { cancelado = true; };
  }, [inicial.id]);

  const filas = [
    ['Jinete', nombreJinete(pago.jinete)],
    ['Concepto', CONCEPTOS[pago.concepto] || pago.concepto || '—'],
    pago.evento && ['Evento', pago.evento.denominacion || `Evento ${pago.evento.id}`],
    ['Monto', formatMonto(pago.monto)],
    ['Forma de pago', FORMAS[pago.formaPago] || pago.formaPago || '—'],
    ['Fecha', fechaHora(pago.fecha) || '—'],
    pago.fechaAcreditacion && ['Acreditado el', fechaHora(pago.fechaAcreditacion)],
    // Sólo en los de cuota: un registro en un evento no mueve el vencimiento.
    pago.vigenteHasta && ['Cuota paga hasta', formatDate(pago.vigenteHasta)],
    pago.operacionMp && ['Operación de Mercado Pago', pago.operacionMp],
  ].filter(Boolean);

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <Card t={t} style={{ padding: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontFamily: F.display, fontSize: 22, color: t.text, flex: 1 }}>{formatMonto(pago.monto)}</Text>
          {refrescando ? <ActivityIndicator color={t.accent} /> : <Estado t={t} estado={pago.estado} grande />}
        </View>

        <Divider t={t} style={{ marginVertical: 14 }} />

        <View style={{ gap: 12 }}>
          {filas.map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, width: 130 }}>{k}</Text>
              <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.text, flex: 1 }}>{v}</Text>
            </View>
          ))}
        </View>
      </Card>

      {pago.estado === 'pendiente' && (
        <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, lineHeight: 19, marginTop: 14 }}>
          Un pago queda pendiente hasta que Mercado Pago avisa que se acreditó, y eso puede tardar unos
          minutos. También queda pendiente el que no se llegó a completar.
        </Text>
      )}

      {viejo && (
        <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, lineHeight: 19, marginTop: 14 }}>
          No se pudo actualizar el estado ahora; esto es lo último que se sabía.
        </Text>
      )}
    </ScrollView>
  );
}
