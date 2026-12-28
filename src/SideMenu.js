import React from 'react';
import { View, Text, Modal, Pressable, TouchableOpacity, Animated, ScrollView, StatusBar, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Crest, Divider, F } from './components';
import { withAlpha } from './theme';
import { useMenu } from './MenuContext';
import { useAuth } from './AuthContext';
import { fetchPerfil, mapPerfil } from './api';
import { navigationRef } from './navigation';
import ReglamentosScreen from './screens/ReglamentosScreen';
import MapaScreen from './screens/MapaScreen';
import CuentaScreen from './screens/CuentaScreen';
import InscripcionesScreen from './screens/InscripcionesScreen';
import CarnetScreen from './screens/CarnetScreen';
import PagoJineteScreen from './screens/PagoJineteScreen';
import JinetesVigentesScreen from './screens/JinetesVigentesScreen';
import MisPagosScreen from './screens/MisPagosScreen';
import MisBonificacionesScreen from './screens/MisBonificacionesScreen';

// Secciones con pantalla propia (overlay). Las que tienen `Component` renderizan
// su pantalla real; el resto muestra el placeholder (SectionView).
export const SECTIONS = [
  { key: 'reglamentos', label: 'Reglamentos', icon: 'pdf', Component: ReglamentosScreen },
  { key: 'mapa',        label: 'Mapa ACCC',   icon: 'pin', Component: MapaScreen },
  { key: 'cuenta',      label: 'Mi cuenta',   icon: 'user', Component: CuentaScreen },
  // Entrada propia y no un botón adentro de Mi cuenta: el socio lo saca en la
  // tranquera, con alguien esperando. Dos toques, no cuatro.
  { key: 'carnet',      label: 'Mi carnet',   icon: 'carnet', Component: CarnetScreen },
  { key: 'inscripciones', label: 'Mis inscripciones', icon: 'list', Component: InscripcionesScreen },
  // Las dos listas de jinetes, igual que en la web, que las tiene en la misma
  // página con un `Pago=0|1`. Acá son dos entradas y no un switch adentro de
  // una: ésta es una consulta del padrón y la de no vigentes es el principio de
  // un trámite (cada fila es «Realizar Pago»). Meterlas juntas obligaría a que
  // la pantalla del pago arranque preguntando qué lista querés. Van en este
  // orden: primero mirar, después pagar.
  { key: 'vigentes', label: 'Jinetes vigentes', icon: 'pago', Component: JinetesVigentesScreen },
  // Entrada propia además del camino desde el alta: la cuota de un jinete se
  // paga también fuera de una inscripción, y para eso está el buscar por
  // documento. Desde el alta se entra a la misma pantalla con el jinete puesto.
  { key: 'pagos', label: 'Jinetes no vigentes', icon: 'pago', Component: PagoJineteScreen },
  { key: 'mispagos', label: 'Mis pagos', icon: 'list', Component: MisPagosScreen },
  // Va después de los pagos y no entre las dos listas de jinetes: es lo que
  // explica por qué un jinete no aparece para pagar (está bonificado, o el
  // pedido sigue pendiente), así que se lee después de haber ido a pagar.
  { key: 'bonificaciones', label: 'Mis bonificaciones', icon: 'carnet', Component: MisBonificacionesScreen },
];

// Todo el menú en un solo listado: accesos a las tabs del footer (con `tab`) +
// las secciones propias. Los que tienen `tab` navegan a esa tab; el resto abre
// su sección.
const MENU_ITEMS = [
  { key: 'inicio',   label: 'Inicio',   icon: 'home',     tab: 'InicioTab' },
  { key: 'eventos',  label: 'Eventos',  icon: 'calendar', tab: 'EventosTab' },
  { key: 'pedigree', label: 'Pedigree', icon: 'tree',     tab: 'PedigreeTab' },
  { key: 'rankings', label: 'Rankings', icon: 'rank',     tab: 'RankingsTab' },
  ...SECTIONS,
];

// Capa de overlay del menú: el drawer deslizante + la sección abierta. Se monta
// una sola vez en App.js, por encima de la navegación.
//
// Safe-area dentro de un Modal: iOS necesita `insets.top` (que leemos acá, bajo
// el SafeAreaProvider, y pasamos como prop porque adentro del Modal no da bien);
// Android, con Modal `statusBarTranslucent`, suele traer `insets.top = 0`, así
// que caemos a `StatusBar.currentHeight`.
export function MenuLayer({ t }) {
  const { menuOpen, section, closeMenu, openSection, closeSection } = useMenu();
  const insets = useSafeAreaInsets();
  const topInset = insets.top || StatusBar.currentHeight || 0;
  const active = SECTIONS.find((s) => s.key === section) || null;
  return (
    <>
      <MenuDrawer t={t} topInset={topInset} bottomInset={insets.bottom} open={menuOpen} onClose={closeMenu} onSelect={openSection} />
      <Modal visible={!!active} animationType="slide" statusBarTranslucent onRequestClose={closeSection}>
        {active && (active.Component
          ? <active.Component t={t} topInset={topInset} onBack={closeSection} />
          : <SectionView t={t} topInset={topInset} section={active} onBack={closeSection} />)}
      </Modal>
    </>
  );
}

function MenuDrawer({ t, topInset, bottomInset, open, onClose, onSelect }) {
  const { width } = useWindowDimensions();
  // Cerrar sesión vive acá además de en Mi cuenta: es la acción que el socio
  // busca sin querer entrar a ver sus datos. Sólo aparece con sesión abierta.
  const { status, usuarioId, logout } = useAuth();
  const [saliendo, setSaliendo] = React.useState(false);
  const onLogout = React.useCallback(async () => {
    setSaliendo(true);
    try { await logout(); } finally { setSaliendo(false); onClose(); }
  }, [logout, onClose]);

  // El nombre del socio en el encabezado. Se pide la primera vez que se abre el
  // menú con sesión —no al arrancar la app—: un nombre que nadie está mirando
  // no justifica un request. Queda cacheado mientras dure la sesión, y se tira
  // cuando cambia la cuenta, para que el menú no muestre el nombre del anterior.
  //
  // El error se traga a propósito: sin perfil el encabezado queda como estaba y
  // el socio no pierde nada. Un cartel ahí sería ruido en el lugar equivocado.
  const [perfil, setPerfil] = React.useState(null);
  React.useEffect(() => { setPerfil(null); }, [usuarioId]);
  React.useEffect(() => {
    if (!open || status !== 'in' || perfil) return undefined;
    let cancelado = false;
    fetchPerfil()
      .then((r) => { if (!cancelado) setPerfil(mapPerfil(r?.perfil) || null); })
      .catch(() => {});
    return () => { cancelado = true; };
  }, [open, status, perfil, usuarioId]);
  // Sin sesión, mientras el perfil viaja o si falló, el encabezado es el de
  // siempre. El número de socio sólo acompaña al nombre: una cuenta sin número
  // deja la línea de la marca, que es verdad para cualquiera.
  const nombre = status === 'in' ? perfil?.nombre : null;
  const numeroSocio = perfil?.socio?.numero;
  const PANEL = Math.min(340, Math.round(width * 0.84));
  // Ir a una tab del footer desde el menú: cierra el drawer y cambia de tab.
  const onNavigateTab = React.useCallback((tab) => {
    onClose();
    if (navigationRef.isReady()) navigationRef.navigate(tab);
  }, [onClose]);
  const tx = React.useRef(new Animated.Value(-PANEL)).current;
  const fade = React.useRef(new Animated.Value(0)).current;
  const [rendered, setRendered] = React.useState(open);

  React.useEffect(() => {
    if (open) {
      setRendered(true);
      Animated.parallel([
        Animated.timing(tx,   { toValue: 0, duration: 220, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    } else if (rendered) {
      Animated.parallel([
        Animated.timing(tx,   { toValue: -PANEL, duration: 190, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0,      duration: 190, useNativeDriver: true }),
      ]).start(({ finished }) => { if (finished) setRendered(false); });
    }
  }, [open, PANEL]); // tx/fade son refs estables

  if (!rendered) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1 }}>
        {/* Backdrop */}
        <Animated.View
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0, 0.45] }) }}
        >
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Cerrar menú" />
        </Animated.View>
        {/* Panel deslizante */}
        <Animated.View
          style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: PANEL, backgroundColor: t.bg, borderRightWidth: 1, borderRightColor: t.border, paddingTop: topInset, transform: [{ translateX: tx }] }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: t.border }}>
            <Crest size={38} color={t.text} bg={t.surface} ring={withAlpha(t.accent, 0.4)} horse />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.display, fontSize: 17, color: t.text }} numberOfLines={1}>{nombre || 'Caballos Criollos'}</Text>
              <Text style={{ fontFamily: F.body, fontSize: 9.5, color: t.textMute, letterSpacing: 1.6, marginTop: 3 }} numberOfLines={1}>
                {nombre && numeroSocio ? `SOCIO N° ${numeroSocio}` : 'ASOC. CRIADORES · ACCC'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Cerrar menú" style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={20} color={t.textMute} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: bottomInset + 20 }} showsVerticalScrollIndicator={false}>
            <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 2, textTransform: 'uppercase', fontFamily: F.bodyBold, marginBottom: 4, marginTop: 6 }}>Secciones</Text>
            {MENU_ITEMS.map((s, i) => (
              <View key={s.key}>
                <TouchableOpacity onPress={() => (s.tab ? onNavigateTab(s.tab) : onSelect(s.key))} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 15 }}>
                  <Icon name={s.icon} size={20} color={t.accent} />
                  <Text style={{ flex: 1, fontFamily: F.display, fontSize: 16, color: t.text }}>{s.label}</Text>
                </TouchableOpacity>
                {i < MENU_ITEMS.length - 1 && <Divider t={t} />}
              </View>
            ))}

            {status === 'in' && (
              <>
                <Divider t={t} style={{ marginTop: 14 }} />
                <TouchableOpacity
                  onPress={onLogout}
                  disabled={saliendo}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 15, marginTop: 6 }}
                >
                  <Icon name="logout" size={20} color={saliendo ? t.textDim : t.live} />
                  <Text style={{ flex: 1, fontFamily: F.display, fontSize: 16, color: saliendo ? t.textDim : t.live }}>
                    {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

// Pantalla de sección (placeholder). Cuando una sección tenga contenido real,
// se reemplaza este cuerpo por su componente propio (manteniendo el header).
function SectionView({ t, topInset, section, onBack }) {
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: topInset }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
        <TouchableOpacity onPress={onBack} accessibilityLabel="Volver" style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="arrowL" size={18} color={t.text} />
        </TouchableOpacity>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: t.text, flex: 1 }} numberOfLines={1}>{section.label}</Text>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, paddingBottom: 80 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
          <Icon name={section.icon} size={30} color={t.textMute} stroke={1.8} />
        </View>
        <Text style={{ fontFamily: F.display, fontSize: 20, color: t.text, textAlign: 'center', lineHeight: 28 }}>{section.label}</Text>
        <Text style={{ fontSize: 13, color: t.textMute, textAlign: 'center', marginTop: 8 }}>Próximamente disponible</Text>
      </View>
    </View>
  );
}
