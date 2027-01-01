# Avisos de altura de `quyca-vias` vias/v1

Revisión uno por uno de los 416 registros de
[`galibos.json`](https://meneerkrabs.github.io/quyca-vias/vias/v1/galibos.json)
de la capa publicada `vias/v1` (mapa `v2026-12-30`), sin modificar nada de
quyca-vias, del mapa ni de este juego.

El resultado está en `informe-galibos.md` (resumen, método, fuentes y tabla) e
`informe-galibos.json` (un registro por aviso con los hechos medidos, la
evidencia de OpenStreetMap y la clasificación). `galibos-v1.json` es la copia
exacta de la lista publicada; su SHA-256 es
`21a254276a15c65811c9451719e0232aa8e0ddd4b7fe7fbf09953c5f53187c20`.

## Cifras

| Clase | Registros |
|---|---:|
| `galibo_bajo`: la rasante deja menos separación de la que exige la vía inferior o la bóveda del túnel queda al descubierto | 162 |
| `error_de_datos`: la topología o el trazado de OSM contradicen el paso a desnivel | 17 |
| `sin_problema`: cumple la referencia real o no afecta a ningún vehículo | 237 |

## Archivos

| Archivo | Qué hace |
|---|---|
| `fuentes.mjs` | Descarga con suma SHA-256 la lista, los índices y las teselas necesarias; caché en `$TMPDIR/quyca-galibos`. |
| `tesela.mjs` | Lector de las teselas QTS1: relieve, nombres y sección 2 de vías con su id de OSM. |
| `qv1.mjs` | Lector de los perfiles QV1 publicados y repetición de la detección de cruces de quyca-vias. |
| `reconstruir.mjs` | Recalcula cada cruce de las 96 teselas y lo empareja con su registro publicado. |
| `clasificar.mjs` | Reglas de clasificación y evidencia de OSM (puro, sin red). |
| `evidencia_osm.py` | Tres pasadas acotadas sobre el extracto PBF local con pyosmium. |
| `informe.mjs` | Orquesta todo y escribe los dos archivos del informe. |
| `galibos-v1.json` | Copia de la lista publicada que usa la prueba. |
| `informe-galibos.json`, `informe-galibos.md` | Resultado. |

## Reproducir

```sh
node scripts/galibos/informe.mjs --pbf RUTA/colombia-261230.osm.pbf --python RUTA/python
node --test test/galibos.test.mjs
```

`informe.mjs` necesita red para bajar la capa publicada y el mapa (unos 25 MB),
y `pyosmium` en el Python indicado para leer el extracto local. Tarda unos tres
minutos. La prueba no necesita red ni el extracto: cubre los lectores, la
detección de cruces, las reglas de clasificación y la coherencia del informe
publicado.

## Reglas

Están explicadas en `informe-galibos.md` y en los comentarios de
`clasificar.mjs`. En resumen: nodo compartido o atajo en el cruce, o trazado
paralelo (menos de 10 grados), es `error_de_datos`; en túneles se compara la
cobertura con la bóveda de 5,8 m del render y con el relieve; en puentes, la
altura libre se compara con el `maxheight` de OSM o con 4,5 m (2,5 m si la vía
inferior es peatonal). El umbral de la lista (6,4 m: 5,5 m libres más 0,9 m de
tablero) es el objetivo del modelo, no una referencia de la vía inferior.

La bóveda de 5,8 m es una hipótesis del juego (la altura que dibuja el render),
no una medición de campo. Los registros 107 y 375 se clasifican como túneles
enterrados solo con el DEM aproximado de 30 m; esa clasificación es una
hipótesis del juego, no una medición de campo.

## Fuentes y licencias

- © OpenStreetMap contributors, ODbL 1.0 (extracto Geofabrik del 30 de
  diciembre de 2026, vías y topología; el extracto local `colombia-261230.osm.pbf`
  es el mismo que declara el mapa, SHA-256 `053f64b8…`).
- Capa `quyca-vias vias/v1` y mapa `quyca-mapa v2026-12-30`: rasantes derivadas
  de Copernicus GLO-30, © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH
  2014-2018, suministrado en el marco de COPERNICUS por la Unión Europea y la
  ESA, condiciones del artículo 6, sin aval oficial.
- Licencias separadas: ODbL para vectores y costa; condiciones de Copernicus
  para el relieve derivado. Nada de lo descargado se redistribuye.
