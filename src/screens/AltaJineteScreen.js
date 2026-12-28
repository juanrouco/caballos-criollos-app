import React from 'react';
import { View, Text, TouchableOpacity, Image, Alert, ActivityIndicator, Keyboard } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Icon, Card, Field, Boton, FormScroll, F } from '../components';
import { withAlpha } from '../theme';
import { useAuth } from '../AuthContext';
import { useMenu } from '../MenuContext';
import {
  altaJinete, mapJineteCreado, cuitValido, menorDe18, VINCULOS,
  buscarSocios, mapBusquedaSocios, valeBuscar,
} from '../api';
import { errorAltaJinete, errorBuscarSocio } from '../erroresInscripcion';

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
// 5. **Tildar «bonificado» no exime: abre un pedido** (#434 etapa e). El jinete
//    nace sin bonificar y la Asociación resuelve. Por eso el tilde pide además
//    el socio que lo bonifica y el vínculo: los dos, o el pedido queda sin
//    socio y lo tiene que adivinar la Asociación. El cupo y la categoría del
//    socio NO se miran acá — el alta no revela el tipo de nadie, y quien mira
//    el cupo es la Asociación al bonificar.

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
  // El pedido de bonificación: el socio elegido (el objeto, para mostrarlo) y
  // el vínculo. Sólo cuentan con `bonificado`.
  const [socioBonif, setSocioBonif] = React.useState(null);
  const [vinculo, setVinculo] = React.useState(null);
  const [frente, setFrente] = React.useState(null);
  const [dorso, setDorso] = React.useState(null);
  const [enviando, setEnviando] = React.useState(false);
  const [error, setError] = React.useState(null);
  // El alta terminada cuando NO sigue un pago: menor de 13, o pendiente de
  // validación. Ahí la pantalla se queda mostrando en qué quedó.
  const [hecho, setHecho] = React.useState(null);

  // El scroll del formulario, y dónde quedó el campo del socio adentro: con eso
  // se lo sube al enfocarlo, que es lo que deja los resultados a la vista.
  const scrollRef = React.useRef(null);
  const yBuscador = React.useRef(0);
  const subirBuscador = React.useCallback(() => {
    // Un toque de margen arriba, para que no quede pegado al encabezado.
    const ir = () => scrollRef.current?.scrollTo?.({ y: Math.max(yBuscador.current - 12, 0), animated: true });
    // Dos veces a propósito: si el teclado ya estaba abierto (venía de otro
    // campo) no hay evento que esperar, y si recién se abre, iOS sube el campo
    // enfocado lo mínimo al terminar la animación y pisa el scroll anterior.
    ir();
    const sub = Keyboard.addListener('keyboardDidShow', () => { sub.remove(); ir(); });
    setTimeout(() => sub.remove(), 1500);
  }, []);

  const set = (k) => (v) => setCampos((c) => ({ ...c, [k]: v }));
  const err = (k) => error?.campos?.[k] || null;

  const docLimpio = campos.documento.replace(/\D/g, '');
  const iso = fechaISO(campos.fecha);
  // Un jinete menor de 18 sólo puede ir como hijo/a: no se le ofrecen los otros
  // vínculos, y si ya había uno elegido se corrige solo (la fecha se puede
  // cambiar después de elegir el vínculo).
  const menor = menorDe18(iso);
  React.useEffect(() => {
    if (menor && vinculo && vinculo !== 'hijo') setVinculo('hijo');
  }, [menor, vinculo]);

  const completo = !!(
    campos.nombre.trim() && campos.apellido.trim() && campos.telefono.trim()
    && campos.email.trim() && campos.domicilio.trim()
    && cuitValido(docLimpio) && iso && frente && dorso
    // Con el tilde puesto van los dos o ninguno: mandar uno solo es un 422 con
    // las dos fotos ya subidas.
    && (!bonificado || (socioBonif?.id && vinculo))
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
        socioId: socioBonif?.id || null,
        vinculo,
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
        <FormScroll ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }}>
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

          {bonificado && (
            <Bonificacion
              t={t}
              // Los resultados salen ABAJO del campo, así que con el teclado
              // abierto quedarían tapados: al enfocarlo subimos el bloque hasta
              // arriba de todo, y la lista cae en lo que queda a la vista.
              onEnfocarBusqueda={subirBuscador}
              onMedirBusqueda={(y) => { yBuscador.current = y; }}
              menor={menor}
              socio={socioBonif}
              onSocio={setSocioBonif}
              vinculo={vinculo}
              onVinculo={setVinculo}
              errorSocio={err('socio_id')}
              errorVinculo={err('vinculo')}
            />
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
        </FormScroll>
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

// El buscador de socios gasta cupo de la cuenta (60 búsquedas cada 10 minutos
// y 200 por día, contadas junto con las de la web), así que no se busca en cada
// tecla: se espera a que pare de escribir.
export const PAUSA_BUSQUEDA_MS = 400;

// El pedido de bonificación: el socio que lo bonifica y el vínculo. Aparece
// sólo con el tilde puesto, y los dos campos son obligatorios ahí (ver 5 arriba).
function Bonificacion({
  t, menor, socio, onSocio, vinculo, onVinculo, errorSocio, errorVinculo,
  onEnfocarBusqueda, onMedirBusqueda,
}) {
  const [texto, setTexto] = React.useState('');
  const [socios, setSocios] = React.useState([]);
  const [buscando, setBuscando] = React.useState(false);
  const [error, setError] = React.useState(null);

  // Al abrir el bloque, un llamado con el texto vacío: trae los socios de la
  // cuenta (el suyo y los de sus propietarios empadronados) y, cuando hay uno
  // solo, el servidor lo marca en `elegido` y lo dejamos preseleccionado. Es
  // una comodidad: se puede cambiar por cualquier otro.
  React.useEffect(() => {
    let cancelado = false;
    setBuscando(true); setError(null);
    buscarSocios('')
      .then((r) => {
        if (cancelado) return;
        const b = mapBusquedaSocios(r);
        setSocios(b.sugeridos);
        const uno = b.elegido ? b.sugeridos.find((s) => s.id === b.elegido) : null;
        if (uno) onSocio(uno);
      })
      .catch((e) => { if (!cancelado) setError(errorBuscarSocio(e)); })
      .then(() => { if (!cancelado) setBuscando(false); });
    return () => { cancelado = true; };
    // Una sola vez, al montar: lo demás lo dispara lo que escriba el usuario.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    const s = texto.trim();
    // El vacío ya se pidió al abrir; menos de 3 letras el servidor no las
    // busca, así que no se gasta el viaje (ni el cupo).
    if (!s) return undefined;
    if (!valeBuscar(s)) { setSocios([]); return undefined; }
    let cancelado = false;
    const id = setTimeout(() => {
      setBuscando(true); setError(null);
      buscarSocios(s)
        .then((r) => { if (!cancelado) setSocios(mapBusquedaSocios(r).resultados); })
        .catch((e) => { if (!cancelado) setError(errorBuscarSocio(e)); })
        .then(() => { if (!cancelado) setBuscando(false); });
    }, PAUSA_BUSQUEDA_MS);
    return () => { cancelado = true; clearTimeout(id); };
  }, [texto]);

  const opciones = menor ? VINCULOS.filter((v) => v.id === 'hijo') : VINCULOS;

  return (
    <View
      style={{ marginTop: 18 }}
      // Dónde quedó el bloque dentro del formulario: es lo que necesita la
      // pantalla para subirlo cuando se abre el teclado.
      onLayout={(e) => onMedirBusqueda?.(e.nativeEvent.layout.y)}
    >
      {socio ? (
        <>
        {/* El mismo rótulo que trae el campo cuando todavía no hay socio
            elegido: la tarjeta de acá lo reemplaza, no es otra cosa. */}
        <Text style={{ fontSize: 10, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', fontFamily: F.bodyBold, marginBottom: 6 }}>
          Socio que lo bonifica
        </Text>
        <Card t={t} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.display, fontSize: 15, color: t.text }} numberOfLines={1}>{socio.nombre || 'Socio'}</Text>
            {!!socio.numero && (
              <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 3 }}>{`Socio N° ${socio.numero}`}</Text>
            )}
          </View>
          <TouchableOpacity
            onPress={() => { onSocio(null); setTexto(''); }}
            accessibilityRole="button"
            accessibilityLabel="Cambiar el socio que lo bonifica"
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: t.border }}
          >
            <Text style={{ fontFamily: F.bodyBold, fontSize: 12, color: t.text }}>Cambiar</Text>
          </TouchableOpacity>
        </Card>
        </>
      ) : (
        <>
          <Field
            t={t}
            label="Socio que lo bonifica"
            placeholder="Nombre, o número de socio"
            value={texto}
            onChange={setTexto}
            onFocus={onEnfocarBusqueda}
          />
          {buscando && <ActivityIndicator color={t.accent} style={{ marginTop: 12 }} />}
          {!!error && (
            <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 8, lineHeight: 18 }}>{error.texto}</Text>
          )}
          {!buscando && !error && !socios.length && (
            <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, marginTop: 8, lineHeight: 18 }}>
              {/* Tres estados distintos, y decirlos igual confunde: sin texto
                  todavía no se buscó nada (la cuenta puede no tener socios
                  sugeridos, que no es que no exista ninguno). */}
              {!texto.trim()
                ? 'Buscalo por el apellido, o por su número de socio.'
                : valeBuscar(texto)
                  ? 'No encontramos ningún socio con eso. Probá con el apellido, o con el número.'
                  : 'Escribí al menos 3 letras del nombre, o el número de socio.'}
            </Text>
          )}
          <View style={{ gap: 8, marginTop: 10 }}>
            {socios.map((s) => (
              <TouchableOpacity
                key={s.id}
                onPress={() => onSocio(s)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`Elegir a ${s.nombre || 'el socio'}${s.numero ? `, socio N° ${s.numero}` : ''}`}
                style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface }}
              >
                <Text style={{ fontFamily: F.body, fontSize: 14, color: t.text }} numberOfLines={1}>{s.nombre || 'Socio'}</Text>
                {!!s.numero && (
                  <Text style={{ fontFamily: F.body, fontSize: 11.5, color: t.textMute, marginTop: 2 }}>{`Socio N° ${s.numero}`}</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
      {!!errorSocio && (
        <Text style={{ fontFamily: F.body, fontSize: 12, color: t.live, marginTop: 6 }}>{errorSocio}</Text>
      )}

      <Text style={{ fontFamily: F.bodyBold, fontSize: 11, color: t.textMute, letterSpacing: 1.6, textTransform: 'uppercase', marginTop: 22, marginBottom: 6 }}>
        Vínculo con el socio
      </Text>
      {menor && (
        <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, lineHeight: 18, marginBottom: 4 }}>
          Es menor de 18, así que sólo puede ir como hijo o hija.
        </Text>
      )}
      {opciones.map((v) => (
        <Opcion
          key={v.id}
          t={t}
          label={v.label}
          valor={vinculo === v.id}
          onPress={() => onVinculo(v.id)}
          rol="radio"
        />
      ))}
      {!!errorVinculo && (
        <Text style={{ fontFamily: F.body, fontSize: 12, color: t.live, marginTop: 6 }}>{errorVinculo}</Text>
      )}

      <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.textMute, lineHeight: 18, marginTop: 12 }}>
        Queda como pedido: la ACCC mira el cupo del socio y decide. Lo vas a ver en «Mis bonificaciones».
      </Text>
    </View>
  );
}

function Opcion({ t, label, valor, onPress, rol = 'checkbox' }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole={rol}
      accessibilityState={{ checked: valor, selected: valor }}
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}
    >
      <View style={{
        width: 22, height: 22, borderRadius: rol === 'radio' ? 11 : 6, borderWidth: 1,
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
