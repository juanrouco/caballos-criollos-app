import React from 'react';
import { ScrollView, Text, TextInput } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';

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

// El ojo de ver/ocultar la clave. Una clave se tipea a ciegas, en un teléfono
// y con el autocorrector apagado: errarle una letra se paga volviendo a
// escribir todo. El botón vive en `Field`, así que lo tienen de una las cuatro
// claves de la app (la de ingresar y las tres de «Cambiar la clave»).
describe('Field — el ojo de la clave', () => {
  const { Field } = require('../src/components');
  const { T } = require('./helpers');

  const campo = (props = {}) => render(
    <Field t={T} label="Clave" value="" onChange={() => {}} secureTextEntry {...props} />,
  );
  const inputDe = (r) => r.UNSAFE_getByType(TextInput);

  test('arranca tapada', () => {
    const r = campo();
    expect(inputDe(r).props.secureTextEntry).toBe(true);
    expect(r.getByLabelText('Ver clave')).toBeTruthy();
  });

  test('el ojo la destapa, y volver a tocarlo la tapa', () => {
    const r = campo();
    fireEvent.press(r.getByLabelText('Ver clave'));
    expect(inputDe(r).props.secureTextEntry).toBe(false);
    // El botón pasa a ofrecer lo contrario: es un interruptor, no un «mostrar»
    // de una sola vez.
    fireEvent.press(r.getByLabelText('Ocultar clave'));
    expect(inputDe(r).props.secureTextEntry).toBe(true);
  });

  test('destapada se sigue escribiendo igual', () => {
    const onChange = jest.fn();
    const r = campo({ onChange });
    fireEvent.press(r.getByLabelText('Ver clave'));
    fireEvent.changeText(inputDe(r), 'tropilla');
    expect(onChange).toHaveBeenCalledWith('tropilla');
  });

  test('un campo común no lleva ojo', () => {
    // Nada que tapar: el ojo ahí sería un botón que no hace nada.
    const r = render(<Field t={T} label="Usuario o email" value="" onChange={() => {}} />);
    expect(r.queryByLabelText('Ver usuario o email')).toBeNull();
    expect(inputDe(r).props.secureTextEntry).toBeFalsy();
  });

  test('el ojo dice de qué campo es', () => {
    // En «Cambiar la clave» hay tres juntos; «Ver la clave» a secas no diría
    // cuál, ni para un lector de pantalla ni para un test.
    const r = render(
      <>
        <Field t={T} label="Clave actual" value="" onChange={() => {}} secureTextEntry />
        <Field t={T} label="Repetir clave nueva" value="" onChange={() => {}} secureTextEntry />
      </>,
    );
    expect(r.getByLabelText('Ver clave actual')).toBeTruthy();
    expect(r.getByLabelText('Ver repetir clave nueva')).toBeTruthy();
  });

  test('destapar uno no destapa a los de al lado', () => {
    const r = render(
      <>
        <Field t={T} label="Clave actual" value="" onChange={() => {}} secureTextEntry />
        <Field t={T} label="Clave nueva" value="" onChange={() => {}} secureTextEntry />
      </>,
    );
    fireEvent.press(r.getByLabelText('Ver clave actual'));
    const [actual, nueva] = r.UNSAFE_getAllByType(TextInput);
    expect(actual.props.secureTextEntry).toBe(false);
    expect(nueva.props.secureTextEntry).toBe(true);
  });
});
