// El `scheme` de app.json no es configuración suelta: es un contrato con la web.
//
// El checkout de Mercado Pago se abre AFUERA de la app (`Linking.openURL` en
// `PagoJineteScreen`), y la `back_url` de la preferencia es una página del
// sitio (`pago-app.html`) — tiene que ser http(s), así que no puede devolver
// sola al teléfono. Lo único que puede traer al usuario de vuelta es un link
// `caballoscriollos://` en esa página, y ese link sólo funciona si la app
// registra el scheme acá.
//
// Si alguien lo saca, el botón «Volver a la app» de la página queda muerto y
// el socio se queda en Safari sin saber que el pago ya está hecho. De ahí que
// esto se pruebe: el valor es el que la página tiene escrito, no uno cualquiera.

const app = require('../app.json');

describe('app.json', () => {
  test('declara el scheme con el que la página del pago devuelve a la app', () => {
    expect(app.expo.scheme).toBe('caballoscriollos');
  });

  test('sigue registrado el plugin que hace opcional la cámara', () => {
    // Sin él, el permiso de cámara de expo-image-picker vuelve a filtrar en
    // Play a los aparatos que no la tienen. Ver plugins/withCamaraOpcional.js.
    expect(app.expo.plugins).toContain('./plugins/withCamaraOpcional');
  });

  test('el bundle y el package siguen siendo los publicados', () => {
    // Cambiarlos después de publicar rompe la app en los teléfonos que ya la
    // tienen, y en iOS no se puede deshacer.
    expect(app.expo.ios.bundleIdentifier).toBe('com.caballoscriollos.app');
    expect(app.expo.android.package).toBe('com.caballoscriollos.app');
  });
});
