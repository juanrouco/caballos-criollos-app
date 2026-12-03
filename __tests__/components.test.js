import React from 'react';
import { ScrollView, Text } from 'react-native';
import { render } from '@testing-library/react-native';

const { FormScroll } = require('../src/components');

// El teclado de iOS se dibuja ENCIMA del contenido: un ScrollView común no se
// entera de que apareció, así que el campo que se está escribiendo puede quedar
// tapado y no hay forma de subirlo. `FormScroll` es el ScrollView de las
// pantallas con campos, y lo único que tiene de propio son estas props.
describe('FormScroll', () => {
  const scrollDe = (r) => r.UNSAFE_getByType(ScrollView);

  test('le hace lugar al teclado', () => {
    // Sin esto el último campo de un formulario que entra justo en la pantalla
    // —el Renspa del alta, sin ir más lejos— queda abajo del teclado y el
    // socio escribe a ciegas.
    const r = render(<FormScroll><Text>hola</Text></FormScroll>);
    expect(scrollDe(r).props.automaticallyAdjustKeyboardInsets).toBe(true);
  });

  test('el primer toque aprieta el botón en vez de cerrar el teclado', () => {
    const r = render(<FormScroll><Text>hola</Text></FormScroll>);
    expect(scrollDe(r).props.keyboardShouldPersistTaps).toBe('handled');
  });

  test('el teclado se baja arrastrando', () => {
    const r = render(<FormScroll><Text>hola</Text></FormScroll>);
    expect(scrollDe(r).props.keyboardDismissMode).toBe('interactive');
  });

  test('pasa el resto de las props y muestra lo que lleva adentro', () => {
    const r = render(
      <FormScroll contentContainerStyle={{ paddingBottom: 40 }}>
        <Text>un campo</Text>
      </FormScroll>,
    );
    expect(r.getByText('un campo')).toBeTruthy();
    expect(scrollDe(r).props.contentContainerStyle).toEqual({ paddingBottom: 40 });
  });
});
