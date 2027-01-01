# Rasante por tramo (#19)

Prueba aislada, todavía sin conectar al juego. No demuestra que se pueda cruzar La Línea ni Letras. La altura es una aproximación para el juego, no una medición de la calzada.

## Contrato con el continente (#130)

- Entregar a `rasante(road, world.height)` una vía de `vectores` en el mismo marco métrico que el relieve. Antes hay que reunir los fragmentos de una misma obra cortada por teselas: un borde de tesela no es una boca de túnel ni un apoyo de puente. No deducir conexiones por proximidad.
- El eje conserva cada giro. A cielo abierto se filtran cotas a distancias simétricas de hasta 8 m, sin mover los extremos. Entre apoyos o bocas se interpola por distancia acumulada sin consultar el relieve interior. Si faltan cotas necesarias o se invierte un triángulo, el resultado es `null`.
- `pose(m, dir)` recibe metros en planta desde la entrada en el sentido elegido (`1` o `-1`). Devuelve posición, rumbo, pendiente y tramo, o `null` fuera de la vía o en sentido prohibido. `piso(x, z, tramo)` interpola los triángulos del tramo activo y sus vecinos para las ruedas. Fuera devuelve `null`, no la montaña ni otra calzada. Para dibujar, restar el origen local a `vertices` antes de convertirlos a float32 y usar `indices`.
- `transitable(dir, listo)` comprueba las muestras del eje y bordes, incluida la salida. El cargador debe proporcionar la disponibilidad de suelo, dibujo y colisión, no solo del DEM. No sustituye a `limitar` ni comprueba el espacio entre las muestras. Quedan pendientes el frenado integrado, recortar el terreno, representar las estructuras, enlazar los tramos reales y medir el presupuesto móvil.

## Pruebas

`node --test test/rasante.test.mjs` y, tras compilar, `node test/rasante.browser.mjs`. La prueba del navegador compara las ruedas con rayos contra la malla de Three.js en ambos sentidos y deja vistas de diagnóstico. Las tres muestras independientes son la curva de la vía OSM 1422834500 (vértices 20 a 27 desde cero, `-756_46`), el puente 867332526 y el túnel de servicio 1567953511 (`-741_45`). Se usan las teselas QTS1 v2 del repositorio, no descargas. Versiones y huellas en `data/teselas/indice.json`; atribuciones de OpenStreetMap y Copernicus en [Fuentes](../README.md#fuentes).
