import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Icon, Card, Field, Boton, F } from '../components';
import { withAlpha } from '../theme';
import { useAuth } from '../AuthContext';
import { useMenu } from '../MenuContext';
import { altaJinete, mapJineteCreado, cuitValido } from '../api';
import { errorAltaJinete } from '../erroresInscripcion';

// Dar de alta un jinete nuevo, igual que `expositores_jinetes_add.php` en la
// web. Contrato en docs/README.md §`POST /jinetes/alta`.
//
// Cuatro cosas de acá que no son estéticas:
//
// 1. **Lo que sigue al alta lo decide el servidor**, en `siguiente`: `pagar`
//    (lo normal), `nada` (menor de 13) o `esperar_validacion` (declaró socio o
//    bonificado, y queda sin validar). La app no reimplementa esa regla — la
//    muestra. Por eso el alta no encadena el pago por su cuenta: avisa con
//    `onCreado` y quien la abrió decide a dónde va.
// 2. **El 409 `jinete_existente` no es un fracaso.** Ese CUIT ya tiene un
//    jinete validado, y el contrato devuelve cuál justamente para ir derecho a
//    pagarle. Mandarlo a buscarlo de nuevo sería hacerle repetir el camino.
// 3. **El documento es el CUIT/CUIL**, no el DNI: once dígitos con verificador.
//    Es el error más fácil del formulario, así que se valida mientras escribe.
// 4. **Las dos fotos del DNI son obligatorias** y van en el mismo pedido. Un
//    400 con las fotos ya subidas es caro, así que todo lo que se pueda mirar
//    sin el servidor se mira antes de mandar.

const VACIO = {
  nombre: '', apellido: '', telefono: '', email: '', domicilio: '',
  documento: '', fecha: '', observaciones: '',
};

// La fecha se teclea como DDMMAAAA con el teclado numérico y se muestra
// DD/MM/AAAA: un selector de fecha sería un módulo nativo más para un campo, y
// acá se escriben fechas de nacimiento (año lejano), donde teclear gana.
export function formatFecha(valor) {
  const d = String(valor ?? '').replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

// DD/MM/AAAA → YYYY-MM-DD, o null si no es una fecha real. El contrato pide
// entre 1900-01-01 y hoy; el servidor lo vuelve a mirar.
export function fechaISO(valor) {
  const d = String(valor ?? '').replace(/\D/g, '');
  if (d.length !== 8) return null;
  const dia = d.slice(0, 2);
  const mes = d.slice(2, 4);
  const anio = d.slice(4);
  const iso = `${anio}-${mes}-${dia}`;
  const f = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(f.getTime())) return null;
  // Rechaza 31/02: el Date lo corre al mes siguiente y deja de coincidir.
  if (f.getDate() !== Number(dia) || f.getMonth() + 1 !== Number(mes)) return null;
  const hoy = new Date().toISOString().slice(0, 10);
  if (iso < '1900-01-01' || iso > hoy) return null;
  return iso;
}

const nombreJinete = (j) => [j?.nombre, j?.apellido].filter(Boolean).join(' ').trim() || 'El jinete';

export default function AltaJineteScreen({ t, topInset, onBack, onCreado }) {
  const { status } = useAuth();
  const { openSection } = useMenu();
  const [campos, setCampos] = React.useState(VACIO);
  const [socio, setSocio] = React.useState(false);
  const [bonificado, setBonificado] = React.useState(false);
  const [frente, setFrente] = React.useState(null);
  const [dorso, setDorso] = React.useState(null);
  const [enviando, setEnviando] = React.useState(false);
  const [error, setError] = React.useState(null);
  // El alta terminada cuando NO sigue un pago: menor de 13, o pendiente de
  // validación. Ahí la pantalla se queda mostrando en qué quedó.
  const [hecho, setHecho] = React.useState(null);

  const set = (k) => (v) => setCampos((c) => ({ ...c, [k]: v }));
  const err = (k) => error?.campos?.[k] || null;

  const docLimpio = campos.documento.replace(/\D/g, '');
  const iso = fechaISO(campos.fecha);
  const completo = !!(
    campos.nombre.trim() && campos.apellido.trim() && campos.telefono.trim()
    && campos.email.trim() && campos.domicilio.trim()
    && cuitValido(docLimpio) && iso && frente && dorso
  );

  const elegirFoto = async (cual) => {
    const poner = cual === 'frente' ? setFrente : setDorso;
    const tomar = async (desdeCamara) => {
      // La cámara SÍ necesita permiso. La galería NO: el selector del sistema
      // corre fuera de la app y devuelve sólo lo que el socio elige, así que
      // pedirlo primero no suma y, si el sistema no lo concede (en el
      // simulador ni siquiera lo pregunta), lo dejaba sin poder elegir nada.
      if (desdeCamara) {
        const permiso = await ImagePicker.requestCameraPermissionsAsync();
        if (!permiso.granted) {
          Alert.alert('Falta el permiso', 'Para sacar la foto hay que darle permiso a la cámara desde Ajustes.');
          return;
        }
      }
      const opciones = { mediaTypes: ['images'], quality: 0.8, allowsEditing: false };
      try {
        const r = desdeCamara
          ? await ImagePicker.launchCameraAsync(opciones)
          : await ImagePicker.launchImageLibraryAsync(opciones);
        if (!r.canceled && r.assets?.[0]) poner(r.assets[0]);
      } catch {
        Alert.alert(
          'No pudimos abrir las fotos',
          desdeCamara
            ? 'Probá de nuevo, o elegí una foto que ya tengas.'
            : 'Revisá en Ajustes que la app pueda ver tus fotos.',
        );
      }
    };
    Alert.alert(
      cual === 'frente' ? 'Frente del DNI' : 'Dorso del DNI',
      'Sacale una foto o elegí una que ya tengas.',
      [
        { text: 'Sacar una foto', onPress: () => tomar(true) },
        { text: 'Elegir de las fotos', onPress: () => tomar(false) },
        { text: 'Cancelar', style: 'cancel' },
      ],
    );
  };

  const enviar = async () => {
    setEnviando(true); setError(null);
    try {
      const r = mapJineteCreado(await altaJinete({
        nombre: campos.nombre,
        apellido: campos.apellido,
        telefono: campos.telefono,
        email: campos.email,
        domicilio: campos.domicilio,
        documento: docLimpio,
        fechaNacimiento: iso,
        socio,
        bonificado,
        observaciones: campos.observaciones,
        dniFrente: frente,
        dniDorso: dorso,
      }));
      if (r.siguiente === 'pagar' && r.id) { onCreado?.(r); return; }
      setHecho(r);
    } catch (e) {
      // Ese CUIT ya tiene un jinete validado: el contrato lo devuelve para ir
      // derecho a pagarle, que es lo que el socio venía a hacer. Pero NO en
      // silencio: apretó «Dar de alta» y aparecer en una pantalla de pago sin
      // explicación parece que el alta hizo otra cosa. Se le dice quién es y
      // recién ahí se encadena.
      if (e?.code === 'jinete_existente' && e?.jinete?.id) {
        Alert.alert(
          'Ese jinete ya está registrado',
          `${nombreJinete(e.jinete)} ya figura con ese CUIT/CUIL, así que no hace falta darlo de alta. Te llevamos a pagarle la cuota.`,
          [{ text: 'Ir a pagar', onPress: () => onCreado?.({ ...e.jinete, siguiente: 'pagar', yaEstaba: true }) }],
        );
        return;
      }
      setError(errorAltaJinete(e));
    } finally {
      setEnviando(false);
    }
  };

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
        <Text style={{ fontFamily: F.display, fontSize: 24, color: t.text, flex: 1 }} numberOfLines={1}>Nuevo jinete</Text>
      </View>

      {status === 'out' ? (
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: t.textMute, lineHeight: 21 }}>
            El alta queda a nombre de tu cuenta, así que hay que entrar para hacerla.
          </Text>
          <Boton t={t} label="Ingresar" onPress={() => openSection('cuenta')} style={{ marginTop: 18 }} />
        </View>
      ) : hecho ? (
        <PasoHecho t={t} jinete={hecho} onBack={onBack} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={{ fontFamily: F.body, fontSize: 13.5, color: t.textMute, lineHeight: 20, marginBottom: 18 }}>
            Los mismos datos que pide la web. Después del alta vas a poder pagarle la cuota.
          </Text>

          <View style={{ gap: 14 }}>
            <Campo t={t} label="Nombre" placeholder="Nombre" value={campos.nombre} onChange={set('nombre')} error={err('nombre')} />
            <Campo t={t} label="Apellido" placeholder="Apellido" value={campos.apellido} onChange={set('apellido')} error={err('apellido')} />
            <Campo
              t={t}
              label="CUIT/CUIL"
              placeholder="11 dígitos, sin guiones"
              value={campos.documento}
              onChange={(v) => set('documento')(v.replace(/\D/g, '').slice(0, 11))}
              keyboardType="number-pad"
              // El verificador se avisa mientras escribe y no después de subir
              // las fotos: es el campo que más se equivoca.
              error={err('documento') || (docLimpio.length === 11 && !cuitValido(docLimpio)
                ? 'Ese CUIT/CUIL no es válido. Revisá el número.'
                : null)}
            />
            <Campo
              t={t}
              label="Fecha de nacimiento"
              placeholder="DD/MM/AAAA"
              value={formatFecha(campos.fecha)}
              onChange={(v) => set('fecha')(v.replace(/\D/g, '').slice(0, 8))}
              keyboardType="number-pad"
              error={err('fecha_nacimiento') || (campos.fecha.replace(/\D/g, '').length === 8 && !iso
                ? 'Esa fecha no existe, o no está entre 1900 y hoy.'
                : null)}
            />
            <Campo t={t} label="Teléfono" placeholder="Teléfono" value={campos.telefono} onChange={set('telefono')} keyboardType="phone-pad" error={err('telefono')} />
            <Campo t={t} label="Email" placeholder="correo@ejemplo.com" value={campos.email} onChange={set('email')} keyboardType="email-address" error={err('email')} />
            <Campo t={t} label="Domicilio" placeholder="Calle, número, localidad" value={campos.domicilio} onChange={set('domicilio')} error={err('domicilio')} />
            <Campo t={t} label="Observaciones" placeholder="Opcional" value={campos.observaciones} onChange={set('observaciones')} error={err('observaciones')} />
          </View>

          <Text style={{ fontFamily: F.bodyBold, fontSize: 11, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', marginTop: 26, marginBottom: 10 }}>
            Foto del DNI
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Foto t={t} titulo="Frente" imagen={frente} onPress={() => elegirFoto('frente')} error={err('dni_frente')} />
            <Foto t={t} titulo="Dorso" imagen={dorso} onPress={() => elegirFoto('dorso')} error={err('dni_dorso')} />
          </View>

          <Text style={{ fontFamily: F.bodyBold, fontSize: 11, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', marginTop: 26, marginBottom: 10 }}>
            Condición
          </Text>
          {/* Declarar socio o bonificado NO lo exime solo: deja el alta pendiente
              de que la ACCC lo valide, y hasta entonces no se le puede pagar.
              Se dice acá y no después, porque cambia lo que pasa al confirmar. */}
          <Opcion t={t} label="Es socio de la ACCC" valor={socio} onPress={() => setSocio((v) => !v)} />
          <Opcion t={t} label="Está bonificado" valor={bonificado} onPress={() => setBonificado((v) => !v)} />
          {(socio || bonificado) && (
            <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, lineHeight: 18, marginTop: 10 }}>
              Si lo declarás socio o bonificado, el alta queda pendiente de que la ACCC lo valide. Hasta entonces no vas a poder pagarle la cuota ni elegirlo en una inscripción.
            </Text>
          )}

          {error && (
            <Card t={t} style={{ padding: 14, marginTop: 20, borderColor: withAlpha(t.live, 0.45) }}>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, lineHeight: 19 }}>{error.texto}</Text>
            </Card>
          )}

          <Boton
            t={t}
            label="Dar de alta"
            onPress={enviar}
            disabled={!completo || enviando}
            loading={enviando}
            style={{ marginTop: 22 }}
          />
          {!completo && (
            <Text style={{ fontFamily: F.body, fontSize: 12, color: t.textMute, marginTop: 10, textAlign: 'center' }}>
              Faltan datos: todo menos las observaciones es obligatorio, las dos fotos incluidas.
            </Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}

// Un Field con su error abajo. El error va pegado al campo y no en un cartel de
// arriba porque el 400 del alta puede traer varios de una.
function Campo({ t, error, ...props }) {
  return (
    <View>
      <Field t={t} {...props} />
      {error && (
        <Text style={{ fontFamily: F.body, fontSize: 12, color: t.live, marginTop: 5 }}>{error}</Text>
      )}
    </View>
  );
}

function Foto({ t, titulo, imagen, onPress, error }) {
  return (
    <View style={{ flex: 1 }}>
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={imagen ? `Cambiar la foto del ${titulo.toLowerCase()} del DNI` : `Agregar la foto del ${titulo.toLowerCase()} del DNI`}
        style={{
          height: 120, borderRadius: 12, borderWidth: 1, overflow: 'hidden',
          borderColor: error ? t.live : imagen ? t.accent : t.border,
          backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center',
        }}
      >
        {imagen ? (
          <Image source={{ uri: imagen.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <>
            <Icon name="camera" size={20} color={t.textMute} />
            <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 6 }}>{titulo}</Text>
          </>
        )}
      </TouchableOpacity>
      {imagen && (
        <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 5, textAlign: 'center' }}>
          {titulo} · tocá para cambiarla
        </Text>
      )}
      {error && (
        <Text style={{ fontFamily: F.body, fontSize: 12, color: t.live, marginTop: 5 }}>{error}</Text>
      )}
    </View>
  );
}

function Opcion({ t, label, valor, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: valor }}
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}
    >
      <View style={{
        width: 22, height: 22, borderRadius: 6, borderWidth: 1,
        borderColor: valor ? t.accent : t.border,
        backgroundColor: valor ? t.accent : 'transparent',
        alignItems: 'center', justifyContent: 'center',
      }}>
        {valor && <Icon name="check" size={13} color={t.bg} />}
      </View>
      <Text style={{ fontFamily: F.body, fontSize: 14, color: t.text }}>{label}</Text>
    </TouchableOpacity>
  );
}

// El alta que NO sigue en un pago. Son los dos casos que decide el servidor, y
// cada uno deja al socio en un lugar distinto, así que se dicen distinto.
function PasoHecho({ t, jinete, onBack }) {
  const esperando = jinete.siguiente === 'esperar_validacion';
  return (
    <View style={{ paddingHorizontal: 20 }}>
      <Card t={t} style={{ padding: 18, borderColor: withAlpha(t.accent, 0.5) }}>
        <Text style={{ fontFamily: F.display, fontSize: 17, color: t.text }}>
          {esperando ? 'Queda pendiente de validación' : 'Jinete dado de alta'}
        </Text>
        <Text style={{ fontFamily: F.body, fontSize: 13, color: t.textMute, marginTop: 8, lineHeight: 19 }}>
          {esperando
            ? `${nombreJinete(jinete)} quedó registrado, pero como lo declaraste socio o bonificado la ACCC tiene que validarlo. Hasta entonces no se le puede pagar la cuota ni elegirlo en una inscripción.`
            : `${nombreJinete(jinete)} quedó registrado. Por la edad no paga cuota, así que ya se lo puede elegir en una inscripción.`}
        </Text>
      </Card>
      <Boton t={t} label="Listo" onPress={onBack} style={{ marginTop: 20 }} />
    </View>
  );
}
