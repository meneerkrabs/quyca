import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Artículo 6 (b y c) de la licencia de Copernicus WorldDEM-30.
for (const ruta of ['README.md', 'data/teselas/indice.json', 'src/index.html']) {
  test(`avisos del relieve de San Andrés y de las teselas en ${ruta}`, () => {
    const texto = readFileSync(ruta, 'utf8');
    assert.ok(texto.includes('produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved'));
    assert.ok(texto.includes('The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30'));
    assert.match(texto, /hoogte.bin/);
    assert.match(texto, /teselas/);
  });
}
