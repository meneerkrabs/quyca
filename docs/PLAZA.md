# Bogotá: una vuelta por la Plaza de Bolívar

En una partida en solitario, sin otra actividad que controle al personaje, abre **Menú > Bogotá · Plaza de Bolívar**. La visita empieza al occidente, mirando hacia las torres. Avanza con W o ↑, retrocede con S o ↓ y gira con A y D. Arrastra para mirar, también en pantalla táctil. En el teléfono usa el control de giro y las dos flechas. Con mando usa los dos sticks. Para volver a San Andrés pulsa **Volver**, Esc, E o Y. La simulación de la isla se detiene durante la visita. No se guarda una segunda posición ni se envían coordenadas locales a otros jugadores.

Si cierras el menú durante la carga, se cancela la entrada. No se puede visitar la plaza durante una caída, un préstamo, un viaje de pasajero o una conexión a una sala, aunque aún no haya llegado la identidad de red. El alquiler se conserva. Al cambiar de escena, suelta los controles antes de volver a usarlos.

Camina recto hasta el puesto de empanadas, gira a la izquierda para ver balcones y tejas y cruza al noreste para encontrar a los vecinos. El vendedor y una vecina saludan por proximidad, con gestos y subtítulos, sin grabaciones. Cinco peatones rodean el monumento. Hay colisión con el pedestal, el carrito y la pareja. Los transeúntes no bloquean al jugador.

## Vuelo desde San Andrés

En el primer trabajo de taxi, recoge a Lina y llévala a salidas. Habla con ella, alinea los picos de sonido y guarda el expediente SJ-17. Elige Bogotá y pulsa **Abordar vuelo a Bogotá**. Si ya tienes el tiquete, abre **Menú > La cinta de equipaje** y vuelve a ADZ. No se cobra otro pasaje ni se repite el acertijo. La visita directa sigue disponible sin resolver la misión.

Viajas como pasajero en el asiento 12A. El ala, las pistas, la isla y los cerros son ilustraciones propias, no una ruta simulada. La carga de la plaza comienza entre nubes. Si tarda, el avión da vueltas de seis segundos hasta poder descender. **Saltar** (F o X del mando) adelanta la fase, pero no evita la carga ni el guardado. Usa **Reintentar** si algo falla o **Volver a San Andrés** (Esc, E o Y) para cancelar. Se respeta la preferencia del dispositivo de reducir el movimiento. Tras aterrizar se pasa directamente a la maqueta, sin aeropuerto transitable.

El campo opcional `vuelo` de la partida v2 guarda el asiento o la llegada sin cambiar `story` de 4. Al recargar en vuelo, elige **Reanudar vuelo** en la misión para volver a la ventanilla entre las nubes. El tiquete se conserva. Tras compilar, `node test/vuelo.browser.mjs` recorre la misión, retrasa la carga, prueba errores y guarda imágenes en los dos perfiles.

Si pasan 30 segundos sin que esté lista la plaza, puedes reintentar la carga o volver. El resultado del intento vencido se descarta. Si no se puede guardar la cancelación, sigues en el asiento: libera espacio y pulsa **Reintentar** para confirmar el regreso. Al abordar, reanudar el vuelo o entrar directamente a la plaza, el vehículo se estaciona y se cancela la conducción automática. Para volver a conducir, suelta los controles y vuelve a pulsarlos.

## Monserrate

En la plaza elige **Ir al pie de Monserrate** (F o X). Es un traslado directo a una maqueta lateral en dos dimensiones. Elige teleférico, funicular o sendero, tanto para subir como para bajar. En los vehículos puedes hacer una pausa o cambiar de sentido. En el sendero mantén W o ↑ para avanzar y S o ↓ para retroceder, o pulsa **Caminar** y **Descansar**. Hay dos bancos entre los tramos de escaleras. Con mando, elige con el stick izquierdo horizontal y confirma con X. Esc, E o Y te devuelven a la misma posición de la plaza; desde allí puedes volver a la isla.

En la cumbre, junto al santuario, prueba el chocolate con almojábana y guarda una postal gratuita. Queda una sola entrada en el álbum de la partida. En el mirador occidental transcurren doce segundos del atardecer a la noche, sin adelantar el reloj de la isla. Si el dispositivo pide reducir el movimiento, los vehículos llegan sin animación, el sendero indica el progreso en porcentaje y las luces se encienden solo al pulsar el botón.

Los perfiles, la silueta de Bogotá, el santuario, el puesto y los vehículos son dibujos originales del juego en Canvas 2D. Las distancias y pendientes están comprimidas. No se usaron trazados de OpenStreetMap, datos de altura del cerro ni imágenes externas. No es una guía geográfica. Tras compilar, `node test/monserrate.browser.mjs` prueba ambas direcciones y guarda imágenes en `dist/schermen`.

## Lo medido y lo inventado

- El relieve procede exclusivamente de la sección de alturas de la muestra QTS1 `-741_45` del PR #95. Centro de referencia: 4,5981° N, 74,0721° O. Se pasa de grados a metros nacionales antes de llamar a `altura`, sin descontar el origen de la tesela. En el eje central, de 20 m al oeste a 15 m al este, las cotas del modelo pasan de 2622,07 a 2625,29 m. No es una medición de la pendiente del pavimento. GLO-30 es un modelo de superficie de unos 30 m que puede incluir techos y vegetación.
- `data/bogota/plaza.json` contiene una cuadrícula remuestreada cada 5 m y redondeada al centímetro, no datos nuevos con esa precisión. Las losas y la cámara usan los mismos triángulos. La cámara está a 1,62 m sobre el piso. Las coordenadas de la escena son locales: x al este, z al sur y cota relativa a 2624 m.
- Solo se recorren 48 × 48 m. La escala de los edificios está comprimida. Las torres, la columnata, el monumento y las casas con balcones son interpretaciones propias. La hilera de casas sirve para probar el aspecto de La Candelaria, no reproduce el costado norte real. No se usan plantas de Catastro, alturas por piso, vías de OSM ni capas municipales de #53. Las personas y su ubicación son ficticias.
- No hay salida a las calles, camino continuo hasta Monserrate, tráfico, audio de calle, basura ni humo. Es una primera parte de #8 y del ambiente de #43, no la integración de teselas contiguas ni una recreación exacta.

## Reproducir el recorte

La compilación normal usa el JSON incluido. El navegador no solicita la tesela para esta visita. Para regenerarlo desde la raíz con Node 24, sin descargas:

```sh
node scripts/data/plaza.mjs
git diff --exit-code -- data/bogota/plaza.json
```

El script consulta `data/teselas/indice.json`, verifica el SHA-256 de la tesela y usa el lector QTS1 versión 2 de `src/teselas.js`. Del índice también toma el marco de coordenadas y el aviso original del relieve. La prueba contrasta cada muestra del recorte con la tesela distribuida.

## Condiciones del relieve

El [recorte](../data/bogota/plaza.json) no se distribuye bajo MIT. Incluye el aviso original para datos modificados (campo `aviso`) y la exención de responsabilidad en español (`exencion`). Ambos se muestran en **Fuentes** del juego. Al redistribuir estos datos, conserva los avisos, no sugieras respaldo oficial y transmite a los siguientes usuarios las obligaciones del [artículo 6 de la licencia de Copernicus WorldDEM-30](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf).

## Pruebas

`npm test` comprueba el aviso distribuido, los controles, la cancelación, las cotas, el contacto con la malla, los límites, los obstáculos y el retorno. Tras compilar, `node test/plaza.browser.mjs` prueba el menú, la subida, la entrada táctil, la cámara, el alquiler y las salidas. Mide junto al puesto las llamadas de dibujo, los triángulos y la memoria JS con buffers tras la recolección de basura. Guarda las vistas de entrada, venta y balcones en `dist/schermen`.
