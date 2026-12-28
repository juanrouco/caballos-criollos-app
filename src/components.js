import React from 'react';
import { View, Text, Image, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import Svg, { Path, Circle, Rect, G } from 'react-native-svg';
import { withAlpha, HORSE_HEAD, fonts } from './theme';

// ── Icon: stroked line icons via react-native-svg ───────────────
export function Icon({ name, size = 20, color = '#000', stroke = 1.8 }) {
  const p = {
    width: size, height: size, viewBox: '0 0 24 24',
    fill: 'none', stroke: color, strokeWidth: stroke,
    strokeLinecap: 'round', strokeLinejoin: 'round',
  };
  switch (name) {
    case 'search': return <Svg {...p}><Circle cx="11" cy="11" r="7" /><Path d="m20 20-3.5-3.5" /></Svg>;
    case 'bell': return <Svg {...p}><Path d="M6 8a6 6 0 0 1 12 0c0 6 2 8 2 8H4s2-2 2-8z" /><Path d="M10 21a2 2 0 0 0 4 0" /></Svg>;
    case 'arrow': return <Svg {...p}><Path d="M9 6l6 6-6 6" /></Svg>;
    case 'arrowL': return <Svg {...p}><Path d="M15 6l-6 6 6 6" /></Svg>;
    case 'arrowUR': return <Svg {...p}><Path d="M7 17 17 7M9 7h8v8" /></Svg>;
    case 'chevronDown': return <Svg {...p}><Path d="M6 9l6 6 6-6" /></Svg>;
    case 'chevronUp': return <Svg {...p}><Path d="M6 15l6-6 6 6" /></Svg>;
    case 'pdf': return <Svg {...p}><Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><Path d="M14 3v6h6" /><Path d="M9 13h6M9 17h4" /></Svg>;
    case 'calendar': return <Svg {...p}><Rect x="3" y="5" width="18" height="16" rx="2" /><Path d="M3 10h18M8 3v4M16 3v4" /></Svg>;
    case 'pin': return <Svg {...p}><Path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" /><Circle cx="12" cy="9" r="2.5" /></Svg>;
    case 'trophy': return <Svg {...p}><Path d="M8 4h8v6a4 4 0 0 1-8 0z" /><Path d="M16 6h3v2a3 3 0 0 1-3 3M8 6H5v2a3 3 0 0 0 3 3" /><Path d="M10 14h4v3h2v3H8v-3h2z" /></Svg>;
    case 'home': return <Svg {...p}><Path d="M3 11l9-7 9 7v9a2 2 0 0 1-2 2h-4v-7h-6v7H5a2 2 0 0 1-2-2z" /></Svg>;
    case 'tree': return <Svg {...p}><Circle cx="6" cy="6" r="2" /><Circle cx="6" cy="18" r="2" /><Circle cx="18" cy="12" r="2" /><Path d="M8 6h4a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8" /><Path d="M16 12h-4" /></Svg>;
    case 'rank': return <Svg {...p}><Path d="M4 20h16M7 20V10M12 20V4M17 20v-6" /></Svg>;
    case 'play': return <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}><Path d="M8 5v14l11-7z" /></Svg>;
    case 'x': return <Svg {...p}><Path d="M6 6l12 12M18 6L6 18" /></Svg>;
    case 'check': return <Svg {...p}><Path d="M5 12l5 5L20 7" /></Svg>;
    case 'tv': return <Svg {...p}><Rect x="3" y="5" width="18" height="13" rx="2" /><Path d="M8 21h8M12 18v3" /></Svg>;
    case 'wifiOff': return <Svg {...p}><Path d="M2 2l20 20" /><Path d="M16.7 11.1A11 11 0 0 1 19 12.6M5 12.6a11 11 0 0 1 5.2-2.4M10.7 5.1A16 16 0 0 1 22.6 9M1.4 9a16 16 0 0 1 4.7-2.9M8.5 16.1a6 6 0 0 1 7 0" /><Path d="M12 20h.01" /></Svg>;
    case 'filter': return <Svg {...p}><Path d="M3 5h18M6 12h12M10 19h4" /></Svg>;
    case 'refresh': return <Svg {...p}><Path d="M20 12a8 8 0 1 1-2.3-5.6" /><Path d="M20 4v3.4h-3.4" /></Svg>;
    case 'menu': return <Svg {...p}><Path d="M4 7h16M4 12h16M4 17h16" /></Svg>;
    case 'building': return <Svg {...p}><Path d="M3 21h18M5 21V6l7-3 7 3v15" /><Path d="M9 21v-5h6v5M9 9h.01M15 9h.01M9 13h.01M15 13h.01" /></Svg>;
    case 'user': return <Svg {...p}><Circle cx="12" cy="8" r="4" /><Path d="M4 21a8 8 0 0 1 16 0" /></Svg>;
    case 'mail': return <Svg {...p}><Rect x="3" y="5" width="18" height="14" rx="2" /><Path d="m3 7 9 6 9-6" /></Svg>;
    case 'list': return <Svg {...p}><Rect x="5" y="3" width="14" height="18" rx="2" /><Path d="M9 3.5h6a1 1 0 0 1 1 1V6H8V4.5a1 1 0 0 1 1-1z" /><Path d="M9 11h6M9 15h4" /></Svg>;
    case 'plus': return <Svg {...p}><Path d="M12 5v14M5 12h14" /></Svg>;
    // Carnet: la tarjeta apaisada, la foto a la izquierda y dos renglones.
    case 'carnet': return <Svg {...p}><Rect x="2" y="5" width="20" height="14" rx="2" /><Circle cx="8" cy="11" r="2" /><Path d="M5 16c.6-1.3 1.7-2 3-2s2.4.7 3 2" /><Path d="M15 10h4M15 14h3" /></Svg>;
    case 'logout': return <Svg {...p}><Path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" /><Path d="m16 17 5-5-5-5" /><Path d="M21 12H9" /></Svg>;
    // El ojo de ver/ocultar la clave. El tachado es el MISMO ojo con la barra
    // encima y los párpados cortados donde ella pasa: si fuera otro dibujo, el
    // botón parecería cambiar de función en vez de cambiar de estado.
    case 'eye': return <Svg {...p}><Path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z" /><Circle cx="12" cy="12" r="3" /></Svg>;
    case 'eyeOff': return <Svg {...p}><Path d="M3 3l18 18" /><Path d="M10.7 6.2A10.6 10.6 0 0 1 12 6c6.4 0 10 6 10 6a18.4 18.4 0 0 1-3.2 3.8" /><Path d="M6.7 8A18.4 18.4 0 0 0 2 12s3.6 6 10 6a10.3 10.3 0 0 0 4-.8" /><Path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Svg>;
    // Pagos: el billete apaisado con la moneda en el medio.
    case 'pago': return <Svg {...p}><Rect x="2" y="6" width="20" height="12" rx="2" /><Circle cx="12" cy="12" r="2.5" /><Path d="M6 12h.01M18 12h.01" /></Svg>;
    // Cámara: el cuerpo con la pestaña del visor y el lente.
    case 'camera': return <Svg {...p}><Path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /><Circle cx="12" cy="12.5" r="3.5" /></Svg>;
    default: return null;
  }
}

// ── Crest: circular badge with tinted horse-head PNG, or initials ──
export function Crest({ size = 36, color, bg, ring, horse = false, label = 'Cc' }) {
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: bg, borderWidth: 1, borderColor: ring,
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    }}>
      {horse ? (
        <Image source={HORSE_HEAD} style={{ width: size * 0.72, height: size * 0.72, tintColor: color }} resizeMode="contain" />
      ) : (
        <Text style={{ color, fontFamily: fonts.displayMed, fontSize: size * 0.42 }}>{label}</Text>
      )}
    </View>
  );
}

// ── Card ─────────────────────────────────────────────────────────
export function Card({ children, t, style }) {
  return (
    <View style={[{
      backgroundColor: t.surface, borderRadius: 14,
      borderWidth: 1, borderColor: t.border, overflow: 'hidden',
    }, style]}>
      {children}
    </View>
  );
}

// ── Medal: gold seal with check ──────────────────────────────────
export function Medal({ size = 22, t }) {
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center',
    }}>
      <Icon name="check" size={size * 0.55} color={t.bg} stroke={3} />
    </View>
  );
}

// ── Cucarda ──────────────────────────────────────────────────────
// La escarapela del premio, al lado del resultado. `c` es lo que devuelven los
// resolvedores de `src/cucardas.js`; con `null` no dibuja nada, que es el caso
// de un resultado sin premio.
//
// No es accesible a propósito: el renglón de al lado ya dice el premio con
// todas las letras, así que anunciarla de nuevo sería repetir. El `testID`
// queda para los tests, que son los únicos que necesitan agarrarla.
//
// `reservado` deja el hueco cuando no hay cucarda, para las listas donde
// conviven premiados y no premiados (los méritos, el detalle de Solanet): sin
// eso las filas sin premio arrancan corridas a la izquierda.
export function Cucarda({ c, size = 20, style, reservado = false }) {
  if (!c) return reservado ? <View style={{ width: size, height: size }} /> : null;
  return (
    <Image
      source={c.src}
      accessible={false}
      testID={`cucarda-${c.slug}`}
      resizeMode="contain"
      style={[{ width: size, height: size }, style]}
    />
  );
}

// ── Divider ──────────────────────────────────────────────────────
export function Divider({ t, style }) {
  return <View style={[{ height: 1, backgroundColor: t.border }, style]} />;
}

// ── SectionLabel ─────────────────────────────────────────────────
export function SectionLabel({ children, t, style }) {
  return (
    <Text style={[{
      fontFamily: fonts.bodyBold, fontSize: 11, color: t.textMute,
      letterSpacing: 1.6, textTransform: 'uppercase',
      paddingHorizontal: 20, marginBottom: 12,
    }, style]}>
      {children}
    </Text>
  );
}

// ── Primitivas de formulario ─────────────────────────────────────
// Compartidas por las pantallas con formulario (cuenta, alta de inscripción).
// El `accessibilityLabel` del input es su label: es por donde los tests lo
// encuentran, y por donde un lector de pantalla lo anuncia.
export function Field({ t, label, placeholder, value, onChange, secureTextEntry, autoComplete, keyboardType, onSubmitEditing, onFocus }) {
  const filled = !!String(value ?? '').trim();
  // Ver lo que se escribió en una clave. Se tipea a ciegas, en un teléfono y
  // con autocorrector apagado: sin esto, errarle una letra se paga volviendo a
  // escribir todo. Arranca siempre oculto, y el estado es de ESTE campo: en
  // «Cambiar la clave» hay tres, y destapar uno no destapa los otros.
  const [visible, setVisible] = React.useState(false);
  return (
    <View>
      <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', fontFamily: fonts.bodyBold, marginBottom: 6 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: t.surface, borderWidth: 1, borderColor: filled ? t.accent : t.border }}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={t.textDim}
          secureTextEntry={secureTextEntry && !visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          keyboardType={keyboardType}
          onSubmitEditing={onSubmitEditing}
          // Quien necesite subir el campo cuando aparece el teclado (el
          // buscador de socios, que muestra los resultados ABAJO del campo y
          // quedarían tapados) se engancha acá.
          onFocus={onFocus}
          returnKeyType={onSubmitEditing ? 'go' : 'next'}
          accessibilityLabel={label}
          style={{ flex: 1, paddingVertical: 11, color: t.text, fontFamily: fonts.body, fontSize: 14 }}
        />
        {/* El label va en el accessibilityLabel porque en «Cambiar la clave»
            hay tres de estos botones juntos y «Ver la clave» a secas no diría
            cuál. En minúscula para que se lea como una frase. */}
        {!!secureTextEntry && (
          <TouchableOpacity
            onPress={() => setVisible((v) => !v)}
            accessibilityLabel={`${visible ? 'Ocultar' : 'Ver'} ${String(label ?? '').toLowerCase()}`}
            accessibilityRole="button"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{ paddingVertical: 11 }}
          >
            <Icon name={visible ? 'eyeOff' : 'eye'} size={18} color={t.textMute} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// El ScrollView de una pantalla con campos. Sin esto el teclado se dibuja
// ENCIMA del contenido: en iOS un ScrollView no se entera de que apareció, así
// que el campo que se está escribiendo puede quedar tapado y no hay forma de
// subirlo. `automaticallyAdjustKeyboardInsets` le suma al final el alto del
// teclado, y con ese espacio iOS sube solo el campo enfocado. (En Android no
// hace falta: el `resize` por defecto de Expo achica la ventana y el scroll
// queda igual de alto que acá.)
//
// Los otros dos son de la misma familia: `keyboardShouldPersistTaps="handled"`
// hace que el primer toque ya apriete el botón en vez de gastarse en cerrar el
// teclado, y `keyboardDismissMode="interactive"` lo baja arrastrando.
export const FormScroll = React.forwardRef(function FormScroll({ children, ...rest }, ref) {
  return (
    <ScrollView
      ref={ref}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      showsVerticalScrollIndicator={false}
      {...rest}
    >
      {children}
    </ScrollView>
  );
});

export function Boton({ t, label, onPress, disabled, loading, style, accessibilityLabel }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      // Dos botones pueden decir lo mismo en pantalla (los dos «Aceptar» de los
      // avisos) y aun así ser acciones distintas: ahí el label los separa.
      accessibilityLabel={accessibilityLabel || label}
      style={{ padding: 15, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: disabled ? t.surface2 : t.accent, borderWidth: 1, borderColor: disabled ? t.border : t.accent, ...style }}
    >
      {loading
        ? <ActivityIndicator color={disabled ? t.textMute : t.bg} />
        : <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14.5, color: disabled ? t.textDim : t.bg, letterSpacing: 0.3 }}>{label}</Text>}
    </TouchableOpacity>
  );
}

export const F = fonts;
