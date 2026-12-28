import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Icon, Card, Boton, F } from '../components';
import { withAlpha } from '../theme';
import { useAuth } from '../AuthContext';
import { useMenu } from '../MenuContext';
import { fetchBonificaciones, mapBonificaciones } from '../api';
import { errorBonificaciones } from '../erroresInscripcion';
import { formatDate } from '../format';

// Sección «Mis bonificaciones»: los jinetes que bonifican los socios de esta
// cuenta, con el cupo de cada uno, y los pedidos que cargó la cuenta.
// Contrato en docs/README.md §`GET /perfil/bonificaciones`.
//
// Cuatro cosas de acá que no son estéticas:
//
// 1. **Son las bonificaciones de TU cuenta.** El endpoint no recibe
//    parámetros: todo sale del token. Un jinete que bonifica el socio de otro
//    no está acá, aunque sea el mismo jinete.
// 2. **La categoría y el cupo son sólo de tus socios.** El socio de un pedido
//    no trae categoría a propósito (puede ser el de otra persona), así que no
//    se muestra ni se infiere.
// 3. **`bonificado` + `vigente: false` no es un rechazo.** La ACCC aceptó el
//    pedido y después dio de baja la bonificación. Son dos cosas distintas y
//    se dicen distinto, porque el socio las vive distinto.
// 4. **Un pedido sin socio es de la app vieja**, no un error: el pedido existe
//    y lo resuelve la ACCC eligiendo el socio. Se dice tal cual.

const ESTADOS = {
  pendiente: { label: 'Pendiente', tono: 'neutro' },
  bonificado: { label: 'Bonificado', tono: 'ok' },
  rechazado: { label: 'Rechazado', tono: 'mal' },
  // El contrato lo trae para los pedidos cerrados sin registro de cómo.
  resuelto: { label: 'Resuelto', tono: 'neutro' },
};

const nombreJinete = (j) => [j?.apellido, j?.nombre].filter(Boolean).join(', ').trim() || 'Jinete';

// «1 de 2» y no una barra: son números chicos y lo que importa es si queda
// lugar. `menores` no es un número — es sin límite o no admite.
export function textoCupo(cupo) {
  const usados = cupo?.mayoresUsados ?? 0;
  const total = cupo?.mayoresTotal ?? 0;
  const mayores = `Mayores: ${usados} de ${total}`;
  const menores = cupo?.menores === 'sin_limite' ? 'menores de 18: sin límite' : 'no admite menores';
  return `${mayores} · ${menores}`;
}

function Estado({ t, estado }) {
  const e = ESTADOS[estado] || { label: estado || 'Sin estado', tono: 'neutro' };
  const color = e.tono === 'ok' ? t.success : e.tono === 'mal' ? t.live : t.textMute;
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: withAlpha(color, 0.14) }}>
      <Text style={{ fontFamily: F.bodyBold, fontSize: 11, color }}>{e.label}</Text>
    </View>
  );
}

export default function MisBonificacionesScreen({ t, topInset, onBack }) {
  const { status } = useAuth();
  const { openSection } = useMenu();
  const [datos, setDatos] = React.useState(null);
  const [cargando, setCargando] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [intento, setIntento] = React.useState(0);

  React.useEffect(() => {
    if (status !== 'in') return undefined;
    let cancelado = false;
    setCargando(true); setError(null);
    fetchBonificaciones()
      .then((r) => { if (!cancelado) setDatos(mapBonificaciones(r)); })
      .catch((e) => { if (!cancelado) setError(errorBonificaciones(e)); })
      .then(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
  }, [intento, status]);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: topInset }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
        <TouchableOpacity
          onPress={onBack}
          accessibilityLabel="Volver"
          style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="arrowL" size={18} color={t.text} />
        </TouchableOpacity>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: t.text, flex: 1 }} numberOfLines={1}>Mis bonificaciones</Text>
      </View>

      {status === 'out' ? (
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: t.textMute, lineHeight: 21 }}>
            Las bonificaciones son las de tu cuenta, así que hay que entrar para verlas.
          </Text>
          <Boton t={t} label="Ingresar" onPress={() => openSection('cuenta')} style={{ marginTop: 18 }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20, marginBottom: 18 }}>
            Los jinetes a los que tus socios les bonifican el canon, y los pedidos que cargaste con esta cuenta.
          </Text>

          {cargando && !datos && <ActivityIndicator color={t.accent} style={{ marginTop: 20 }} />}

          {error && !datos && (
            <Card t={t} style={{ padding: 16 }}>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
              {error.reintentable && (
                <Boton t={t} label="Probar de nuevo" onPress={() => setIntento((n) => n + 1)} style={{ marginTop: 14 }} />
              )}
            </Card>
          )}

          {datos && (
            <>
              <Text style={{ fontFamily: F.bodyBold, fontSize: 11, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', marginBottom: 10 }}>
                Tus socios
              </Text>

              {datos.socios.length === 0 ? (
                <Card t={t} style={{ padding: 16 }}>
                  <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20 }}>
                    Tu cuenta no está vinculada a un socio del padrón.
                  </Text>
                </Card>
              ) : (
                <View style={{ gap: 10 }}>
                  {datos.socios.map((s) => (
                    <Card key={s.id} t={t} style={{ padding: 14 }}>
                      <Text style={{ fontFamily: F.display, fontSize: 15, color: t.text }} numberOfLines={1}>{s.nombre || 'Socio'}</Text>
                      <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 3 }}>
                        {[s.numero ? `Socio N° ${s.numero}` : null, s.categoria].filter(Boolean).join(' · ')}
                      </Text>
                      <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 8 }}>{textoCupo(s.cupo)}</Text>

                      {s.jinetes.length === 0 ? (
                        <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 10, lineHeight: 18 }}>
                          Todavía no bonifica a ningún jinete.
                        </Text>
                      ) : (
                        <View style={{ gap: 8, marginTop: 12 }}>
                          {s.jinetes.map((j) => (
                            <View key={j.id} style={{ borderTopWidth: 1, borderTopColor: t.border, paddingTop: 8 }}>
                              <Text style={{ fontFamily: F.body, fontSize: 14, color: t.text }} numberOfLines={1}>{nombreJinete(j)}</Text>
                              <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 2 }}>
                                {[
                                  j.vinculoTexto,
                                  j.edad != null ? `${j.edad} años` : null,
                                  j.desde ? `desde el ${formatDate(j.desde)}` : null,
                                ].filter(Boolean).join(' · ')}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </Card>
                  ))}
                </View>
              )}

              <Text style={{ fontFamily: F.bodyBold, fontSize: 11, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', marginTop: 26, marginBottom: 10 }}>
                Tus pedidos
              </Text>

              {datos.pedidos.length === 0 ? (
                <Card t={t} style={{ padding: 16 }}>
                  <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20 }}>
                    Todavía no cargaste ningún pedido de bonificación con esta cuenta.
                  </Text>
                </Card>
              ) : (
                <View style={{ gap: 10 }}>
                  {datos.pedidos.map((p, i) => (
                    <Card key={`${p.jinete.id}-${i}`} t={t} style={{ padding: 14 }}>
                      <Text style={{ fontFamily: F.display, fontSize: 15, color: t.text }} numberOfLines={1}>{nombreJinete(p.jinete)}</Text>
                      <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 3 }}>
                        {[
                          p.socio?.nombre ? `Lo bonifica ${p.socio.nombre}` : 'Sin socio: lo elige la ACCC',
                          p.vinculoTexto,
                          p.fechaAlta ? `pedido el ${formatDate(p.fechaAlta)}` : null,
                        ].filter(Boolean).join(' · ')}
                      </Text>
                      <View style={{ marginTop: 8 }}><Estado t={t} estado={p.estado} /></View>
                      {p.estado === 'rechazado' && !!p.motivo && (
                        <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 8, lineHeight: 18 }}>
                          {`Motivo: ${p.motivo}`}
                        </Text>
                      )}
                      {p.estado === 'bonificado' && p.vigente === false && (
                        <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 8, lineHeight: 18 }}>
                          La bonificación se dio de baja.
                        </Text>
                      )}
                      {!!p.fechaResolucion && (
                        <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 6 }}>
                          {`Resuelto el ${formatDate(p.fechaResolucion)}`}
                        </Text>
                      )}
                    </Card>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}
