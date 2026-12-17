// `expo-image-picker` agrega al manifest los permisos de cámara y micrófono, y
// Android deduce de ellos que el aparato **tiene que** tener esas piezas. Play
// entonces esconde la app de los que no las tienen: con el bundle 18 (3.1.0)
// eran 461 modelos que sí andaban con la 1.0.10, casi todos tablets, y los que
// ya la tenían instalada dejaban de recibir actualizaciones.
//
// La cámara acá es un camino de más, no el único: la foto del DNI del jinete se
// puede elegir de la galería (ver `AltaJineteScreen`), así que la app funciona
// entera sin cámara. Este plugin declara esas funciones como opcionales, que es
// lo que Android pide para no filtrar por ellas.
const { withAndroidManifest } = require('@expo/config-plugins');

const OPCIONALES = [
  'android.hardware.camera',
  'android.hardware.camera.autofocus',
  'android.hardware.camera.any',
  'android.hardware.microphone',
];

// Deja cada función de OPCIONALES con `required="false"`: pisa la que ya esté
// declarada y agrega la que falte. Exportada aparte para poder probarla sin
// levantar todo el pipeline de config-plugins.
function marcarOpcionales(manifest) {
  const raiz = manifest.manifest;
  const funciones = raiz['uses-feature'] || [];
  for (const nombre of OPCIONALES) {
    const ya = funciones.find((f) => f && f.$ && f.$['android:name'] === nombre);
    if (ya) ya.$['android:required'] = 'false';
    else funciones.push({ $: { 'android:name': nombre, 'android:required': 'false' } });
  }
  raiz['uses-feature'] = funciones;
  return manifest;
}

const withCamaraOpcional = (config) =>
  withAndroidManifest(config, (cfg) => {
    cfg.modResults = marcarOpcionales(cfg.modResults);
    return cfg;
  });

module.exports = withCamaraOpcional;
module.exports.marcarOpcionales = marcarOpcionales;
module.exports.OPCIONALES = OPCIONALES;
