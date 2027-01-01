# Museos de Colombia: MinCultura frente a OpenStreetMap

Informe agregado, generado con `scripts/museos/museos.py` y `scripts/museos/resumen.py`. Fecha de consulta de MinCultura: 2027-01-01 (hora de Colombia); informe ejecutado el 2027-01-01.

## Fuentes y licencias

| Fuente | URL | Autor institucional | Fecha | Licencia comprobada | Atribucion |
|---|---|---|---|---|---|
| Espacios de las Artes, las Culturas y los Saberes | https://www.datos.gov.co/d/te39-v28f | Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C. | consulta 2027-01-01; datos actualizados 2027-01-01 | CC BY-SA 4.0 (CC_40_BY_SA), comprobada el 2027-01-01 | Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C. |
| OpenStreetMap, extracto local co.osm.pbf | https://www.openstreetmap.org | © OpenStreetMap contributors | PBF 2026-12-30T21:21:26Z | ODbL 1.0, comprobada el 2027-01-01 | © OpenStreetMap contributors, ODbL 1.0 |

Las dos fuentes se procesan por separado y se publican en archivos distintos por licencia. No se publica una base fusionada ni se redistribuyen registros de OpenStreetMap junto con MinCultura. La comparacion se hace solo en memoria y solo con conteos agregados.

No se consulta el documento de metadatos de datos.gov.co, porque un catalogo puede traer contactos, correos y propietarios. Fuente, licencia y atribucion institucional de MinCultura vienen de la ficha historica del 2027-01-01 conservada en el agregado existente, y la licencia se valida en cada ejecucion sin abrir conexiones (agregado existente mincultura-museos.json, sin red; agregado existente osm-museos.json, sin PBF ni red).

## MinCultura: conteos agregados

Categoria consultada en el servidor: `Museo / Entidad Museal`. Total de registros: 909 en 323 filas de departamento y municipio. Hay 32 valores de departamento, de los cuales 31 son departamentos con nombre y 1 registro queda en "Por regionalizar".

La consulta usa `$select=departamento,municipio,tipo_lugar,count(*) as museos`, `$where=tipo_lugar='Museo / Entidad Museal'` y `$group=departamento,municipio,tipo_lugar`. No se descargan coordenadas, nombres, descripciones, direcciones, DIVIPOLA ni filas de sitios arqueologicos. El archivo original incluye otras categorias, entre ellas sitios arqueologicos, que quedan fuera mediante filtro en el servidor.

| Departamento | Museos |
|---|---|
| Antioquia | 128 |
| Bogotá, D. C. | 106 |
| Valle del Cauca | 67 |
| Boyacá | 61 |
| Caldas | 43 |
| Cundinamarca | 41 |
| Nariño | 41 |
| Bolívar | 36 |
| Santander | 36 |
| Huila | 29 |
| Magdalena | 29 |
| Atlántico | 28 |
| La Guajira | 28 |
| Tolima | 26 |
| Norte de Santander | 23 |
| Risaralda | 23 |
| Quindío | 21 |
| Cauca | 20 |
| Chocó | 20 |
| Amazonas | 17 |
| Sucre | 17 |
| Meta | 16 |
| Córdoba | 14 |
| Casanare | 10 |
| Putumayo | 10 |
| Cesar | 8 |
| Guainía | 4 |
| Caquetá | 3 |
| Arauca | 1 |
| Archipiélago de San Andrés, Providencia y Santa Catalina | 1 |
| Por regionalizar | 1 |
| Vichada | 1 |

Los conteos por municipio estan en `scripts/museos/mincultura-museos.json` con la misma seleccion de campos.

## OpenStreetMap: conteos y faltantes

Elementos con `tourism=museum` o `amenity=museum` en el PBF local del 2026-12-30T21:21:26Z: 394. Por tipo: 216 nodos, 157 vias y 21 relaciones. Por etiqueta: 393 con `tourism=museum` y 1 con `amenity=museum`.

| Falta | Elementos | Presente |
|---|---|---|
| Sin nombre | 31 | 363 |
| Sin tipo de museo (`museum`) | 314 | 80 |
| Sin direccion (`addr:street` o `addr:city`) | 307 | 87 |
| Sin sitio web (`website` o `contact:website`) | 351 | 43 |
| Sin etiqueta de horario (`opening_hours`) | 321 | 73 |
| Sin accesibilidad (`wheelchair`) | 377 | 17 |
| Sin identificador externo (`wikidata` o `wikipedia`) | 348 | 46 |
| Sin operador (`operator`) | 339 | 55 |
| Sin tarifa (`fee`) | 332 | 62 |
| Sin departamento (`addr:state`) | 393 | 1 |

La etiqueta `opening_hours` se cuenta solo por presencia, sin interpretar su valor y sin derivar apertura. No se resuelven geometrias de vias ni relaciones: solo se comprueba ubicacion de nodos (nodos sin ubicacion: 0).

Privacidad: no se leen nombres ni valores de etiquetas; solo el valor de `tourism` y `amenity` para seleccionar elementos y la presencia de las demas claves vigiladas. Por eso no se miden duplicados por nombre ni se agrupan valores en memoria: un mismo museo puede estar mapeado mas de una vez y ese solape no se cuantifica. El conteo es por elemento (nodo, via o relacion).

## Comparacion nacional

MinCultura: 909 registros. OpenStreetMap local: 394 elementos. Diferencia: 515. Razon: 2.31.

Estas cifras no son comparables: MinCultura cuenta registros o entidades museales y OpenStreetMap cuenta elementos del mapa, con fechas y criterios distintos. El issue 171 cita un conteo de Overpass de 385 museos el 2027-01-01; el PBF local es del 2026-12-30T21:21:26Z y da 394 elementos, diferencia que puede deberse a fecha, metodo y duplicados.

Solo 1 de 394 elementos OSM tiene `addr:state`, asi que no se publica comparacion por departamento ni por municipio. Tampoco se usan nombres ni coordenadas de MinCultura para emparejar.

## Limitaciones

- Las fuentes tienen licencias distintas y se publican en archivos separados: MinCultura CC BY-SA 4.0 y OpenStreetMap ODbL 1.0. No se publica una base fusionada.
- Los conteos de MinCultura y de OpenStreetMap no son comparables: registros institucionales frente a elementos del mapa, con fechas y criterios distintos.
- El conteo de Overpass citado en el issue 171 es 385 museos el 2027-01-01, frente a 394 elementos en el PBF local del 2026-12-30; la diferencia puede deberse a fecha, metodo y duplicados.
- Solo 1 de 394 elementos OSM tiene addr:state, asi que no se publica comparacion por departamento; tampoco se usan nombres ni coordenadas de MinCultura para emparejar.
- El departamento "Por regionalizar" agrupa un registro sin departamento asignado; por eso hay 32 valores de departamento y 31 departamentos con nombre.
- No se leen nombres ni valores de etiquetas de OpenStreetMap, asi que no se miden duplicados por nombre. No se consulta el documento de metadatos de MinCultura: la ficha de fuente y licencia es la historica del 2027-01-01. No se deriva apertura ni horario de atencion, no se incluyen obras, imagenes ni derechos de artistas, y no se descargan columnas personales.

## Reproducir

Sin red, desde los agregados existentes y el PBF local:

```sh
python3 scripts/museos/museos.py --solo-osm --pbf co.osm.pbf --salida scripts/museos/osm-museos.json
python3 scripts/museos/museos.py --usar-mincultura scripts/museos/mincultura-museos.json --usar-osm scripts/museos/osm-museos.json --salida scripts/museos/informe.json
python3 scripts/museos/resumen.py --salida scripts/museos/INFORME.md
node --test test/museos.test.mjs
```

El agregado de MinCultura se obtuvo una sola vez el 2027-01-01 con la consulta agregada de arriba (`--solo-mincultura` es la unica consulta en linea y nunca pide metadatos); las regeneraciones siguientes reutilizan ese archivo en el modo estandar, que no abre conexiones y comprueba la presencia de claves sin iterar la lista de etiquetas. Dependencias: Python 3.9 o superior y pyosmium (`pip install osmium`) solo para leer el PBF. Las pruebas no exigen PBF ni red: validan los agregados y usan un ejemplo sintetico si pyosmium esta disponible.

Entradas reproducibles:

- Fecha de consulta de MinCultura: 2027-01-01.
- Campos de MinCultura: `departamento,municipio,tipo_lugar` con `count(*) as museos`.
- SHA256 de las filas agregadas de MinCultura: `fdfd28e7d57f00453e76b166853c504b3588a1bfe81d2c90dd71f23228f2216a`.
- PBF local `co.osm.pbf`, 336672140 bytes, fecha 2026-12-30T21:21:26Z, SHA256 `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`.
