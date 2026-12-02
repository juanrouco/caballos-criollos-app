import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Icon, Card, Field, Boton, F } from '../components';
import { useAuth } from '../AuthContext';
import { useMenu } from '../MenuContext';
import { jinetesVigentes, mapJinetesVigentes } from '../api';
import { errorPago } from '../erroresInscripcion';

// Sección «Jinetes vigentes»: la lista `expositores_jinetes.php?Pago=1` de la
// web, el espejo de la de no vigentes.
//
// Es una **consulta del padrón, no un trámite**: acá no se paga nada. Por eso
// las filas no son tocables, a diferencia de la lista de no vigentes, donde
// cada fila es el botón «Realizar Pago» de la web. Un jinete al día no tiene
// nada pendiente que hacer desde esta pantalla, y para adelantarle la cuota o
// registrarlo en un evento el camino sigue siendo el de siempre: «Jinetes no
// vigentes» → «Buscar por documento», que es el único que acepta a uno que no
// debe nada.
//
// Dos cosas que conviene decir en pantalla porque si no sorprenden, las mismas
// que en la otra lista:
//
//   · **No son los jinetes del expositor**: es el padrón entero de validados
//     que están al día. Ni la web ni la API saben de quién es cada jinete.
//   · **Los exentos y los menores de 13 no están.** Un socio o un bonificado no
//     paga cuota, así que tampoco figura entre los que la tienen al día.
//
// Lo que NO se muestra es hasta cuándo está paga cada cuota: la API no lo
// devuelve en esta lista, y la web tampoco lo muestra (tiene esa columna
// comentada en su HTML). No es una omisión de la app.
//
// El filtro se manda al tocar Buscar y no a cada letra: son miles de jinetes y
// sería un POST por tecla. Los dos campos se combinan con Y.
export default function JinetesVigentesScreen({ t, topInset, onBack }) {
  const { status } = useAuth();
  const { openSection } = useMenu();
  const [apellido, setApellido] = React.useState('');
  const [nombre, setNombre] = React.useState('');
  // Lo que se pidió, no lo que se está tecleando. Objeto nuevo en cada
  // búsqueda a propósito: así volver a buscar lo mismo igual recarga.
  const [filtro, setFiltro] = React.useState({ apellido: '', nombre: '' });
  const [pagina, setPagina] = React.useState(1);
  const [datos, setDatos] = React.useState(null);
  const [cargando, setCargando] = React.useState(true);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    if (status !== 'in') return undefined;
    let cancelado = false;
    setCargando(true); setError(null);
    jinetesVigentes({ ...filtro, pagina })
      .then((r) => {
        if (cancelado) return;
        const nuevos = mapJinetesVigentes(r);
        // La página 1 reemplaza; las que siguen se suman a lo que ya se vio.
        setDatos((prev) => (pagina === 1 || !prev
          ? nuevos
          : { ...nuevos, jinetes: [...prev.jinetes, ...nuevos.jinetes] }));
      })
      .catch((e) => { if (!cancelado) setError(errorPago(e)); })
      .then(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
  }, [filtro, pagina, status]);

  const buscar = () => { setPagina(1); setFiltro({ apellido, nombre }); };
  const hayFiltro = !!(filtro.apellido || filtro.nombre);
  const faltan = datos ? datos.total - datos.jinetes.length : 0;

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
        <Text style={{ fontFamily: F.display, fontSize: 24, color: t.text, flex: 1 }} numberOfLines={1}>Jinetes vigentes</Text>
      </View>

      {status === 'out' ? (
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: t.textMute, lineHeight: 21 }}>
            El padrón de jinetes se consulta con la cuenta, así que hay que entrar para verlo.
          </Text>
          <Boton t={t} label="Ingresar" onPress={() => openSection('cuenta')} style={{ marginTop: 18 }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20, marginBottom: 18 }}>
            Todos los jinetes validados con la cuota al día. Es el padrón entero, no sólo los tuyos.
          </Text>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field t={t} label="Apellido" placeholder="Parte del apellido" value={apellido} onChange={setApellido} onSubmitEditing={buscar} />
            </View>
            <View style={{ flex: 1 }}>
              <Field t={t} label="Nombre" placeholder="Parte del nombre" value={nombre} onChange={setNombre} onSubmitEditing={buscar} />
            </View>
          </View>
          <Boton t={t} label="Buscar" onPress={buscar} loading={cargando && pagina === 1} disabled={cargando} style={{ marginTop: 14, marginBottom: 18 }} />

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
                  ? (hayFiltro ? 'Ningún jinete al día coincide con eso.' : 'No hay jinetes con la cuota al día.')
                  : `${datos.total} ${datos.total === 1 ? 'jinete' : 'jinetes'} con la cuota al día`}
              </Text>

              <View style={{ gap: 10 }}>
                {datos.jinetes.map((j) => (
                  <Card key={j.id} t={t} style={{ padding: 14 }}>
                    <Text style={{ fontFamily: F.display, fontSize: 15, color: t.text }} numberOfLines={1}>
                      {[j.apellido, j.nombre].filter(Boolean).join(', ')}
                    </Text>
                  </Card>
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
      )}
    </View>
  );
}
