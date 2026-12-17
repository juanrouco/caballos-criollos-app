// Lo que se prueba acá es por qué existe el plugin: que ninguna de las
// funciones que `expo-image-picker` arrastra quede como obligatoria. Si alguna
// lo queda, Play vuelve a esconder la app de los aparatos sin cámara —461
// modelos la última vez— y los que ya la tienen dejan de recibir updates.
const { marcarOpcionales, OPCIONALES } = require('../../plugins/withCamaraOpcional');

const funcionesDe = (manifest) =>
  Object.fromEntries(
    (manifest.manifest['uses-feature'] || []).map((f) => [f.$['android:name'], f.$['android:required']])
  );

describe('marcarOpcionales', () => {
  test('agrega las funciones que el manifest no declara', () => {
    const manifest = { manifest: {} };
    expect(funcionesDe(marcarOpcionales(manifest))).toEqual({
      'android.hardware.camera': 'false',
      'android.hardware.camera.autofocus': 'false',
      'android.hardware.camera.any': 'false',
      'android.hardware.microphone': 'false',
    });
  });

  test('pisa la que venga como obligatoria', () => {
    // Éste es el caso real: el permiso de cámara hace que Android la declare
    // obligatoria, y el plugin corre después para bajarla a opcional.
    const manifest = {
      manifest: {
        'uses-feature': [{ $: { 'android:name': 'android.hardware.camera', 'android:required': 'true' } }],
      },
    };
    expect(funcionesDe(marcarOpcionales(manifest))['android.hardware.camera']).toBe('false');
  });

  test('no duplica ni pisa lo que no es suyo', () => {
    const manifest = {
      manifest: {
        'uses-feature': [
          { $: { 'android:name': 'android.hardware.camera', 'android:required': 'true' } },
          { $: { 'android:name': 'android.hardware.wifi', 'android:required': 'true' } },
        ],
      },
    };
    const funciones = marcarOpcionales(manifest).manifest['uses-feature'];
    expect(funciones).toHaveLength(OPCIONALES.length + 1);
    expect(funcionesDe(manifest)['android.hardware.wifi']).toBe('true');
  });

  test('correrlo dos veces deja el mismo manifest', () => {
    const manifest = { manifest: {} };
    marcarOpcionales(manifest);
    const despuesDeUna = JSON.stringify(manifest);
    marcarOpcionales(manifest);
    expect(JSON.stringify(manifest)).toBe(despuesDeUna);
  });
});
