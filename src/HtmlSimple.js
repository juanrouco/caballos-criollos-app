import React from 'react';
import { View, Text } from 'react-native';
import { F } from './components';

// Render del HTML **saneado** de los textos de pago (`mensaje_html` y
// `datos_bancarios_html` de la API). El servidor deja pasar sólo ocho
// etiquetas, sin ningún atributo, y escapa todo el resto: lo que no es de la
// lista llega como texto (`&lt;script&gt;`).
//
// No va por `HtmlBody`, que es un WebView: el contrato lo prohíbe para estos
// textos (N-8 del plan del backend) y un WebView acá sería además un navegador
// entero para dos párrafos, con su alto medido a mano, sin poder seleccionar el
// CBU y sin que VoiceOver lea nada. Esto es un parser chico a `<Text>` nativo.
//
// La defensa no se delega: aunque el HTML venga saneado, acá se vuelve a
// filtrar por la misma lista. Una etiqueta que no esté se descarta y su
// contenido se conserva como texto, así un `<a href>` que alguien agregue del
// otro lado no pinta un link.

const PERMITIDAS = new Set(['p', 'br', 'strong', 'em', 'u', 'ul', 'ol', 'li']);

const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
};

function decodificar(s) {
  return String(s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (todo, e) => {
    if (e[0] === '#') {
      const hex = e[1] === 'x' || e[1] === 'X';
      const n = parseInt(hex ? e.slice(2) : e.slice(1), hex ? 16 : 10);
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : todo;
    }
    const k = e.toLowerCase();
    return k in ENTIDADES ? ENTIDADES[k] : todo;
  });
}

// El HTML colapsa los espacios y los saltos de línea del código fuente (un
// `<p>` indentado en el admin no es un salto); el único salto que es contenido
// es el `<br>`. Para distinguirlos, el `<br>` entra como un marcador que no es
// espacio y recién al final se vuelve '\n'.
const SALTO = '\u0000';
const colapsar = (s) => s.replace(/\s+/g, ' ').replace(/ ?\u0000 ?/g, '\n');

/**
 * El HTML saneado a una lista de bloques:
 *   { tipo: 'p' | 'li', marca: string | null, partes: [{ texto, negrita, italica, subrayada }] }
 * `marca` es la viñeta o el número del ítem de lista. Los bloques vacíos (las
 * cáscaras `<p>&nbsp;</p>` que deja el editor del admin) no salen.
 */
export function parsearHtmlSimple(html) {
  if (!html) return [];
  const bloques = [];
  let actual = null;
  const listas = [];           // anidadas: { ordenada, n }
  const estilo = { negrita: 0, italica: 0, subrayada: 0 };

  const cerrar = () => {
    if (actual) {
      const partes = actual.partes
        .map((p) => ({ ...p, texto: colapsar(p.texto) }))
        .filter((p) => p.texto !== '');
      if (partes.some((p) => p.texto.trim() !== '')) {
        // Los espacios de los bordes del bloque no son contenido.
        partes[0].texto = partes[0].texto.replace(/^ +/, '');
        const u = partes[partes.length - 1];
        u.texto = u.texto.replace(/ +$/, '');
        bloques.push({ ...actual, partes });
      }
      actual = null;
    }
  };

  const abrir = (tipo, marca) => { cerrar(); actual = { tipo, marca: marca ?? null, partes: [] }; };

  const agregar = (txt) => {
    if (txt === '') return;
    if (!actual) actual = { tipo: 'p', marca: null, partes: [] };
    const parte = {
      texto: txt,
      negrita: estilo.negrita > 0,
      italica: estilo.italica > 0,
      subrayada: estilo.subrayada > 0,
    };
    const ult = actual.partes[actual.partes.length - 1];
    if (ult && ult.negrita === parte.negrita && ult.italica === parte.italica && ult.subrayada === parte.subrayada) {
      ult.texto += txt;
    } else {
      actual.partes.push(parte);
    }
  };

  const marcar = (etiqueta, delta) => {
    if (etiqueta === 'strong') estilo.negrita += delta;
    else if (etiqueta === 'em') estilo.italica += delta;
    else if (etiqueta === 'u') estilo.subrayada += delta;
  };

  const re = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g;
  let pos = 0;
  let m;
  while ((m = re.exec(String(html))) !== null) {
    agregar(decodificar(String(html).slice(pos, m.index)));
    pos = m.index + m[0].length;
    const cierra = m[1] === '/';
    const etiqueta = m[2].toLowerCase();
    // Una etiqueta que no está en la lista se descarta y su contenido queda
    // como texto: nunca se pinta lo que el servidor no autorizó.
    if (!PERMITIDAS.has(etiqueta)) continue;
    if (etiqueta === 'br') { agregar(SALTO); continue; }
    if (etiqueta === 'p') { cierra ? cerrar() : abrir('p'); continue; }
    if (etiqueta === 'ul' || etiqueta === 'ol') {
      cerrar();
      if (cierra) listas.pop();
      else listas.push({ ordenada: etiqueta === 'ol', n: 0 });
      continue;
    }
    if (etiqueta === 'li') {
      if (cierra) { cerrar(); continue; }
      const l = listas[listas.length - 1];
      if (l) l.n += 1;
      abrir('li', l?.ordenada ? `${l.n}.` : '•');
      continue;
    }
    marcar(etiqueta, cierra ? -1 : 1);
    if (cierra) {
      // Un cierre de más (HTML roto) no deja el estilo en negativo.
      if (estilo.negrita < 0) estilo.negrita = 0;
      if (estilo.italica < 0) estilo.italica = 0;
      if (estilo.subrayada < 0) estilo.subrayada = 0;
    }
  }
  agregar(decodificar(String(html).slice(pos)));
  cerrar();
  return bloques;
}

// Un bloque = una línea de texto. Los ítems de lista llevan su viñeta en una
// columna propia para que la segunda línea quede alineada con la primera.
export default function HtmlSimple({ html, t, estilo }) {
  const bloques = React.useMemo(() => parsearHtmlSimple(html), [html]);
  if (bloques.length === 0) return null;
  const base = { fontFamily: F.body, fontSize: 13, color: t.text, lineHeight: 20, ...(estilo || {}) };
  return (
    <View>
      {bloques.map((b, i) => {
        const partes = b.partes.map((p, j) => (
          <Text
            key={j}
            style={{
              fontFamily: p.negrita ? F.bodyBold : base.fontFamily,
              fontStyle: p.italica ? 'italic' : 'normal',
              textDecorationLine: p.subrayada ? 'underline' : 'none',
            }}
          >
            {p.texto}
          </Text>
        ));
        if (b.tipo === 'li') {
          return (
            <View key={i} style={{ flexDirection: 'row', marginTop: i === 0 ? 0 : 4 }}>
              <Text style={{ ...base, width: 20 }}>{b.marca}</Text>
              <Text style={{ ...base, flex: 1 }}>{partes}</Text>
            </View>
          );
        }
        return <Text key={i} style={{ ...base, marginTop: i === 0 ? 0 : 8 }}>{partes}</Text>;
      })}
    </View>
  );
}
