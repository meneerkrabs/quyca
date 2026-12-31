# Bogotá: una vuelta por la Plaza de Bolívar

En una partida en solitario, sin otra actividad que controle al personaje, abre **Menú > Bogotá · Plaza de Bolívar**. La visita empieza al occidente, mirando hacia las torres. Avanza con W o ↑, retrocede con S o ↓ y gira con A y D. Arrastra para mirar, también en pantalla táctil. En el teléfono usa el control de giro y las dos flechas. Con mando usa los dos sticks. Para volver a San Andrés pulsa **Volver**, Esc, E o Y. La simulación de la isla se detiene durante la visita. No se guarda una segunda posición ni se envían coordenadas locales a otros jugadores.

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
node scripts/data/plaza.mjs "$muestra"
git diff --exit-code -- data/bogota/plaza.json
```

El script verifica el SHA-256 de la tesela. Tanto el lector como el binario quedan en el directorio temporal, fuera del repositorio. La atribución de Copernicus figura en **Fuentes** del README.

`npm test` comprueba cotas, contacto con la malla, límites, obstáculos y retorno. Tras compilar, `node test/plaza.browser.mjs` prueba el menú, el desplazamiento, la subida y la salida en escritorio y teléfono. Guarda las vistas de entrada, venta y balcones en `dist/schermen`.
