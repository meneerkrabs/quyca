# Bogotá: una vuelta por la Plaza de Bolívar

En una partida en solitario, sin otra actividad que controle al personaje, abre **Menú > Bogotá · Plaza de Bolívar**. La visita empieza al occidente, mirando hacia las torres. Avanza con W o ↑, retrocede con S o ↓ y gira con A y D. Arrastra para mirar, también en pantalla táctil. En el teléfono usa el control de giro y las dos flechas. Con mando usa los dos sticks. Para volver a San Andrés pulsa **Volver**, Esc, E o Y. La simulación de la isla se detiene durante la visita. No se guarda una segunda posición ni se envían coordenadas locales a otros jugadores.

Si cierras el menú durante la carga, se cancela la entrada. No se puede visitar la plaza durante una caída, un préstamo, un viaje de pasajero o una conexión a una sala, aunque aún no haya llegado la identidad de red. El alquiler se conserva. Al cambiar de escena, suelta los controles antes de volver a usarlos.

Camina recto hasta el puesto de empanadas, gira a la izquierda para ver balcones y tejas y cruza al noreste para encontrar a los vecinos. El vendedor y una vecina saludan por proximidad, con gestos y subtítulos, sin grabaciones. Cinco peatones rodean el monumento. Hay colisión con el pedestal, el carrito y la pareja. Los transeúntes no bloquean al jugador.

## Lo medido y lo inventado

- El relieve procede exclusivamente de la sección de alturas de la muestra QTS1 `-741_45` del PR #95. Centro de referencia: 4,5981° N, 74,0721° O. Se pasa de grados a metros nacionales antes de llamar a `altura`, sin descontar el origen de la tesela. En el eje central, de 20 m al oeste a 15 m al este, las cotas del modelo pasan de 2622,06 a 2625,28 m. No es una medición de la pendiente del pavimento. GLO-30 es un modelo de superficie de unos 30 m que puede incluir techos y vegetación.
- `data/bogota/plaza.json` contiene una cuadrícula remuestreada cada 5 m y redondeada al centímetro, no datos nuevos con esa precisión. Las losas y la cámara usan los mismos triángulos. La cámara está a 1,62 m sobre el piso. Las coordenadas de la escena son locales: x al este, z al sur y cota relativa a 2624 m.
- Solo se recorren 48 × 48 m. La escala de los edificios está comprimida. Las torres, la columnata, el monumento y las casas con balcones son interpretaciones propias. La hilera de casas sirve para probar el aspecto de La Candelaria, no reproduce el costado norte real. No se usan plantas de Catastro, alturas por piso, vías de OSM ni capas municipales de #53. Las personas y su ubicación son ficticias.
- No hay salida a las calles, ruta hasta Monserrate, tráfico, audio de calle, basura ni humo. Es una primera parte de #8 y del ambiente de #43, no la integración de teselas contiguas ni una recreación exacta.

## Reproducir el recorte

La compilación normal usa el JSON incluido. El navegador no solicita la tesela. Para regenerarlo desde la raíz con Node 24, teniendo disponible el objeto de Git `5a49c82719df1d30943d498195c760a1e9618bf4` de `origin/issue-18-teselas`:

```sh
muestra=$(mktemp -d)
git archive 5a49c82719df1d30943d498195c760a1e9618bf4 src/teselas.js data/teselas/t-741_45.tesela | tar -x -C "$muestra"
curl -fsSL https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf -o "$muestra/licencia.pdf"
node scripts/data/plaza.mjs "$muestra" "$muestra/licencia.pdf"
git diff --exit-code -- data/bogota/plaza.json
```

El script verifica los SHA-256 de la tesela y la licencia. Solo para regenerar el recorte hace falta `pdftotext` de Poppler. El lector, el binario y el PDF quedan en el directorio temporal, fuera del repositorio.

## Condiciones del relieve

El [recorte](../data/bogota/plaza.json) no se distribuye bajo MIT. Incluye el aviso original para datos modificados (campo `aviso`) y la exención de responsabilidad en español (`exencion`). Ambos se muestran en **Fuentes** del juego. Al redistribuir estos datos, conserva los avisos, no sugieras respaldo oficial y transmite a los siguientes usuarios las obligaciones del [artículo 6 de la licencia de Copernicus WorldDEM-30](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf).

## Pruebas

`npm test` comprueba el aviso distribuido, los controles, la cancelación, las cotas, el contacto con la malla, los límites, los obstáculos y el retorno. Tras compilar, `node test/plaza.browser.mjs` prueba el menú, la subida, la entrada táctil, la cámara, el alquiler y las salidas. Mide junto al puesto las llamadas de dibujo, los triángulos y la memoria JS con buffers tras la recolección de basura. Guarda las vistas de entrada, venta y balcones en `dist/schermen`.
