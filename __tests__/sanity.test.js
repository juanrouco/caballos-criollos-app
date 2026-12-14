test('jest se levanta', () => {
  expect(1 + 1).toBe(2);
});

// El barrel de la API (`src/api/index.js`) re-exporta un archivo por recurso.
// Dos recursos distintos pueden querer el mismo nombre —pasó con `mapPago`,
// que ya era el del pago del jinete— y ahí el bundle no arranca: «has already
// been exported». Ningún test lo veía, porque todos mockean `'../api'` o
// importan el archivo puntual; el error aparecía recién al abrir la app.
test('el barrel de la API no exporta dos veces el mismo nombre', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'api', 'index.js'), 'utf8');
  const nombres = [];
  for (const bloque of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const parte of bloque[1].split(',')) {
      const limpio = parte.replace(/\/\/.*$/gm, '').trim();
      if (!limpio) continue;
      // `a as b` se exporta con el segundo nombre.
      const m = limpio.match(/\bas\s+(\w+)$/);
      nombres.push(m ? m[1] : limpio);
    }
  }
  expect(nombres.length).toBeGreaterThan(20);
  const repetidos = nombres.filter((n, i) => nombres.indexOf(n) !== i);
  expect(repetidos).toEqual([]);
});
