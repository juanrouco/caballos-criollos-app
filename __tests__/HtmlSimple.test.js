import React from 'react';
import { render } from '@testing-library/react-native';
import HtmlSimple, { parsearHtmlSimple } from '../src/HtmlSimple';
import { getTheme } from '../src/theme';

const t = getTheme('tabaco', 'light');
const textos = (bloques) => bloques.map((b) => b.partes.map((p) => p.texto).join(''));

// El HTML de los textos de pago viene saneado del servidor: ocho etiquetas, sin
// atributos, y todo lo demás escapado. Estos tests fijan las dos mitades del
// contrato: que las ocho se pinten, y que nada fuera de la lista pueda pintar
// algo —la app vuelve a filtrar en vez de confiar en que el otro lado lo hizo.
describe('parsearHtmlSimple', () => {
  test('cada párrafo es un bloque', () => {
    expect(textos(parsearHtmlSimple('<p>Transferí a la cuenta.</p><p>Mandá el comprobante.</p>')))
      .toEqual(['Transferí a la cuenta.', 'Mandá el comprobante.']);
  });

  test('negrita, itálica y subrayado quedan marcados y el texto entero se conserva', () => {
    const [b] = parsearHtmlSimple('<p>Banco <strong>Nación</strong>, cuenta <em>corriente</em> <u>N° 7</u></p>');
    expect(b.partes.map((p) => p.texto).join('')).toBe('Banco Nación, cuenta corriente N° 7');
    expect(b.partes.find((p) => p.texto === 'Nación').negrita).toBe(true);
    expect(b.partes.find((p) => p.texto === 'corriente').italica).toBe(true);
    expect(b.partes.find((p) => p.texto === 'N° 7').subrayada).toBe(true);
  });

  test('un `<br>` es un salto adentro del mismo bloque', () => {
    expect(textos(parsearHtmlSimple('<p>Banco Nación<br>CBU 123</p>'))).toEqual(['Banco Nación\nCBU 123']);
  });

  test('la lista sin orden lleva viñeta; la ordenada, el número', () => {
    const sin = parsearHtmlSimple('<ul><li>CBU 123</li><li>Alias accc</li></ul>');
    expect(sin.map((b) => [b.tipo, b.marca])).toEqual([['li', '•'], ['li', '•']]);
    const con = parsearHtmlSimple('<ol><li>Transferí</li><li>Avisá</li></ol>');
    expect(con.map((b) => b.marca)).toEqual(['1.', '2.']);
    expect(textos(con)).toEqual(['Transferí', 'Avisá']);
  });

  test('dos listas ordenadas numeran cada una desde uno', () => {
    expect(parsearHtmlSimple('<ol><li>a</li><li>b</li></ol><ol><li>c</li></ol>').map((b) => b.marca))
      .toEqual(['1.', '2.', '1.']);
  });

  test('las entidades se decodifican', () => {
    expect(textos(parsearHtmlSimple('<p>Caba&ntilde;a &amp; Co. &quot;La&nbsp;Elena&quot; &#8212; 5&#37;</p>')))
      .toEqual(['Caba&ntilde;a & Co. "La Elena" — 5%']);
  });

  test('un script escapado se lee como texto y no como etiqueta', () => {
    // Así llega lo que el servidor NO autoriza: escapado. Tiene que verse, no
    // ejecutarse ni desaparecer.
    expect(textos(parsearHtmlSimple('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>')))
      .toEqual(['<script>alert(1)</script>']);
  });

  test('una etiqueta que no está en la lista se descarta y su contenido se queda', () => {
    // Defensa en profundidad: si el otro lado dejara pasar un link, acá no
    // pinta un link igual.
    expect(textos(parsearHtmlSimple('<p>Pagá en <a href="http://phishing.example">este sitio</a></p>')))
      .toEqual(['Pagá en este sitio']);
    expect(textos(parsearHtmlSimple('<p>Hola<script>alert(1)</script></p>'))).toEqual(['Holaalert(1)']);
    expect(parsearHtmlSimple('<img src="x">')).toEqual([]);
  });

  test('los espacios del código fuente se colapsan, como en HTML', () => {
    expect(textos(parsearHtmlSimple('<p>\n   Banco    Nación\n</p>'))).toEqual(['Banco Nación']);
  });

  test('las cáscaras vacías del editor no son bloques', () => {
    expect(parsearHtmlSimple('<p>&nbsp;</p><p></p><p> </p>')).toEqual([]);
    expect(parsearHtmlSimple('')).toEqual([]);
    expect(parsearHtmlSimple(null)).toEqual([]);
  });

  test('texto sin párrafo, y HTML roto, no se pierden', () => {
    expect(textos(parsearHtmlSimple('CBU 123'))).toEqual(['CBU 123']);
    expect(textos(parsearHtmlSimple('<p>Banco <strong>Nación</p>'))).toEqual(['Banco Nación']);
    expect(textos(parsearHtmlSimple('</strong>CBU</strong> 123'))).toEqual(['CBU 123']);
  });
});

describe('HtmlSimple', () => {
  test('pinta el texto de cada bloque y la viñeta de la lista', () => {
    const { getByText } = render(
      <HtmlSimple t={t} html={'<p>Transferí a:</p><ul><li>CBU 123</li></ul>'} />,
    );
    getByText('Transferí a:');
    getByText('CBU 123');
    getByText('•');
  });

  test('sin contenido no pinta nada', () => {
    const { toJSON } = render(<HtmlSimple t={t} html={'<p>&nbsp;</p>'} />);
    expect(toJSON()).toBeNull();
  });
});
