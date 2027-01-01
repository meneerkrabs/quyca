# Espacios culturales: MinCultura frente a OpenStreetMap

Informe agregado, generado con `scripts/cultura/informe.py` y `scripts/cultura/resumen.py`. Fecha de consulta de MinCultura: 2027-01-01 (hora de Colombia); informe ejecutado el 2027-01-01 sin red, con la caché temporal de esa consulta.

## Fuentes y licencias

| Fuente | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| Espacios de las Artes, las Culturas y los Saberes | https://www.datos.gov.co/d/te39-v28f | Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C. | consulta 2027-01-01; datos actualizados 2027-01-01; licencia determinada manualmente el 2027-01-01 | CC BY-SA 4.0 (CC_40_BY_SA) | Ministerio de las Culturas, las Artes y los Saberes - MinCultura, Bogotá D.C. |
| OpenStreetMap, extracto local co.osm.pbf | https://download.geofabrik.de/south-america/colombia.html | © OpenStreetMap contributors | replicación 2026-12-30T21:21:26Z; licencia comprobada desde la caché el 2027-01-01 | ODbL 1.0 | © OpenStreetMap contributors, ODbL 1.0 |

La fuente, la licencia y la atribución de MinCultura son una determinación manual histórica del 2027-01-01 tomada de la lista blanca verificada en el informe o la caché; no se consultó el documento completo de metadatos ni se hace una comprobación actual automática.
Las dos fuentes se procesan por separado. No se publica una base fusionada ni se redistribuyen registros de OpenStreetMap junto con MinCultura.
La comparación se hace en memoria y solo se publican conteos, distancias y clasificaciones agregadas.
La fuente, la licencia y la atribución de MinCultura se toman de una lista blanca histórica verificada en el informe existente o en la caché, con fecha 2027-01-01 y como determinación manual. No se consulta el documento completo de metadatos de datos.gov.co ni se hace una comprobación actual automática; nunca se conservan contactos, correos ni propietarios.

## Conteos de MinCultura

Total de los cuatro tipos consultados: 2846 registros con coordenadas válidas (0 sin coordenadas).

| Tipo | MinCultura | OpenStreetMap |
|---|---|---|
| Biblioteca | 1568 | 682 |
| Casa de Cultura | 818 | 285 |
| Sala de Cine | 267 | 173 |
| Espacio para las Artes Escénicas | 193 | 396 |

OpenStreetMap se cuenta por elemento y por categoría: `amenity=library`, `theatre`, `cinema`, `arts_centre` y Casa de Cultura por nombre (cualquier elemento). Un mismo elemento puede aparecer en dos categorías, por eso las sumas por categoría no equivalen al total de elementos únicos. Centro cultural (`arts_centre`) suma 188 elementos.

La cifra de bibliotecas de MinCultura coincide con las 1568 bibliotecas públicas del Plan Nacional de Lectura 2026-2031. Ambas cifras pueden compartir origen en el registro del ministerio, así que no es una validación independiente de ubicaciones.
El conteo de Salas de Cine tiene un problema de nombres: 267 de 267 registros se llaman genéricamente `Sala de Cine`, lo que impide comparar por nombre.

## Puntos repetidos y posibles centros municipales

- Igualdad exacta de coordenadas: 1 grupo y 2 filas (el resto tiene ruido de precisión float32).
- Tolerancia de 25 m: 252 grupos, 547 filas, 295 filas en exceso.
- Tolerancia de 50 m: 277 grupos, 601 filas, 324 filas en exceso; diámetro mediano 3.2 m y tamaño máximo 9.
- Tolerancia de 100 m: 372 grupos, 797 filas, 425 filas en exceso.
- Mezcla más frecuente a 50 m: Biblioteca + Casa de Cultura en 226 grupos.

De los 277 grupos a 50 m, 163 grupos (344 filas) están a 250 m o menos de la sede municipal deducida de OpenStreetMap. Sede emparejada en 1077 de 1108 municipios: 1045 por nombre exacto, 32 aproximados por contención de palabras y 9 ambiguos; 31 sin sede. Sin la prioridad de nombre exacto, 2 sedes serían otras.

Clasificación conservadora por fila:

| Clase | Filas | Significado |
|---|---|---|
| sospecha_centro_municipal | 275 | punto compartido a 50 m con otro tipo, cerca de la sede municipal, sin coincidencia de nombre y tipo a 150 m ni lugar OSM del mismo tipo a 100 m |
| referencia_osm | 283 | nombre compatible y mismo tipo a 150 m o menos en OpenStreetMap |
| punto_compartido | 276 | comparte un punto a 50 m con otro registro, sin cumplir la regla anterior |
| resto | 2012 | cerca del mismo tipo (150 m), lejos (hasta 500 m) o sin referencia OSM cercana |

## Comparación de distancias por tipo

| Tipo | MC | OSM | Nombre y tipo <=150 m | Mismo tipo <=50 m | <=100 m | <=250 m | <=500 m | Mediana distancia (m) |
|---|---|---|---|---|---|---|---|---|
| Biblioteca | 1568 | 682 | 160 | 136 | 200 | 301 | 373 | 8950.9 |
| Casa de Cultura | 818 | 285 | 99 | 64 | 98 | 137 | 166 | 14076.7 |
| Sala de Cine | 267 | 173 | 1 | 22 | 51 | 104 | 124 | 697.6 |
| Espacio para las Artes Escénicas | 193 | 396 | 23 | 40 | 53 | 69 | 93 | 540.7 |

La ausencia de un lugar en OpenStreetMap no demuestra que no exista, y la distancia grande puede deberse a coordenadas de MinCultura en el centro del municipio o a la falta de cobertura OSM. Elementos de OpenStreetMap a 100 m o menos de un registro de MinCultura: biblioteca 216 de 682, casa de cultura 105 de 285, sala de cine 53 de 173, espacio para las artes escénicas 50 de 396.

## Conteos por departamento (MinCultura)

| Departamento | Biblioteca | Casa de Cultura | Sala de Cine | Artes escénicas | Total |
|---|---|---|---|---|---|
| Antioquia | 184 | 123 | 43 | 54 | 404 |
| Cundinamarca | 156 | 92 | 17 | 9 | 274 |
| Boyacá | 127 | 78 | 6 | 6 | 217 |
| Valle del Cauca | 124 | 41 | 27 | 21 | 213 |
| Santander | 98 | 62 | 13 | 3 | 176 |
| Bogotá, D. C. | 26 | 0 | 61 | 44 | 131 |
| Nariño | 84 | 34 | 6 | 2 | 126 |
| Tolima | 76 | 31 | 9 | 3 | 119 |
| Norte de Santander | 60 | 36 | 5 | 7 | 108 |
| Bolívar | 71 | 25 | 8 | 3 | 107 |
| Cauca | 67 | 28 | 2 | 1 | 98 |
| Caldas | 42 | 27 | 7 | 7 | 83 |
| Huila | 39 | 29 | 7 | 4 | 79 |
| Meta | 38 | 23 | 7 | 1 | 69 |
| Atlántico | 33 | 14 | 14 | 6 | 67 |
| Magdalena | 38 | 21 | 4 | 3 | 66 |
| Cesar | 38 | 19 | 6 | 2 | 65 |
| Córdoba | 39 | 18 | 6 | 2 | 65 |
| Chocó | 38 | 16 | 1 | 1 | 56 |
| Sucre | 33 | 15 | 2 | 0 | 50 |
| Risaralda | 18 | 13 | 6 | 5 | 42 |
| Casanare | 22 | 15 | 4 | 0 | 41 |
| La Guajira | 27 | 11 | 2 | 1 | 41 |
| Caquetá | 19 | 14 | 1 | 0 | 34 |
| Putumayo | 20 | 9 | 2 | 0 | 31 |
| Quindío | 13 | 10 | 0 | 7 | 30 |
| Arauca | 8 | 6 | 0 | 1 | 15 |
| Guaviare | 8 | 3 | 1 | 0 | 12 |
| Amazonas | 7 | 1 | 0 | 0 | 8 |
| Vichada | 5 | 3 | 0 | 0 | 8 |
| Archipiélago de San Andrés, Providencia y Santa Catalina | 3 | 1 | 0 | 0 | 4 |
| Vaupés | 4 | 0 | 0 | 0 | 4 |
| Guainía | 3 | 0 | 0 | 0 | 3 |

OpenStreetMap no tiene campo de departamento en el extracto; no se publica un desglose departamental de OSM para no inventar la asignación.

## Muestra de 100 lugares y márgenes de error

Muestra aleatoria simple sin reemplazo de los 2846 registros de MinCultura, semilla 1862027. Composición: Biblioteca 51, Casa de Cultura 31, Espacio para las Artes Escénicas 5, Sala de Cine 13.

| Estado en la comparación | k | p | IC 95 % Wilson | Margen (pp) | Margen con población finita (pp) |
|---|---|---|---|---|---|
| sospecha_centro_municipal | 8 | 8.0 | [0.041, 0.150] | 5.4 | 5.3 |
| coincidencia_corroborada | 7 | 7.0 | [0.034, 0.137] | 5.2 | 5.1 |
| punto_compartido | 12 | 12.0 | [0.070, 0.198] | 6.4 | 6.3 |
| cerca_mismo_tipo | 8 | 8.0 | [0.041, 0.150] | 5.4 | 5.3 |
| lejos_mismo_tipo | 7 | 7.0 | [0.034, 0.137] | 5.2 | 5.1 |
| sin_referencia | 58 | 58.0 | [0.482, 0.672] | 9.5 | 9.3 |

Distancias de la muestra al mismo tipo en OSM (m): p25 374.7, mediana 7520.5, p75 24262.6, p90 62447.1. El porcentaje de `sin_referencia` (58 %) refleja a la vez la cobertura desigual de OSM y las coordenadas de municipio de MinCultura; no es solo un error de MinCultura.

## Lugares prioritarios

El nombre se busca en todas las categorías y tipos, pero la distancia entre fuentes y el estado usan solo los registros del mismo tipo en las dos fuentes: un parque o un edificio con el mismo nombre no cuentan como biblioteca, teatro o cine.

| Lugar | MinCultura (mismo tipo) | MinCultura (otro tipo) | OpenStreetMap (mismo tipo) | OpenStreetMap (otro tipo) | Distancia entre fuentes (m) | Estado |
|---|---|---|---|---|---|---|
| Biblioteca Virgilio Barco | sí | no | sí | no | 458.8 | en_mincultura_y_openstreetmap |
| Biblioteca España | sí | no | sí | no | 301.8 | en_mincultura_y_openstreetmap |
| Teatro Colón | no | no | sí | no | sin dato | solo_en_openstreetmap |
| Teatro Heredia | no | no | sí | no | sin dato | solo_en_openstreetmap |
| Teatro Jorge Eliécer Gaitán | no | no | sí | no | sin dato | solo_en_openstreetmap |
| Cinemateca de Bogotá | no | no | sí | no | sin dato | solo_en_openstreetmap |

Hallazgo: con el nombre y el tipo buscados, 2 aparecen en las dos fuentes: Biblioteca Virgilio Barco, Biblioteca España; 4 solo en OpenStreetMap: Teatro Colón, Teatro Heredia, Teatro Jorge Eliécer Gaitán, Cinemateca de Bogotá; 0 solo en MinCultura: ninguno; 0 en ninguna: ninguno. Para modelar hay que revisar además el estado físico y los cierres, que no se deducen de estos datos.

## Limitaciones

- OpenStreetMap no trae un campo de departamento; se publican conteos nacionales de OSM y conteos por departamento solo de MinCultura. La asignación territorial de OSM requeriría polígonos administrativos que no se cargan en RAM.
- La ausencia de un lugar en OpenStreetMap no prueba que no exista: OSM tiene cobertura desigual. La coincidencia de nombre es más difícil en Salas de Cine: 267 de 267 registros de MinCultura se llaman genéricamente Sala de Cine.
- Las coordenadas de MinCultura tienen ruido de precisión float32; los duplicados se detectan por tolerancia de 50 m y no solo por igualdad exacta.
- La sede municipal se deduce del nodo place de OpenStreetMap con el nombre del municipio más cercano al centro de sus registros, con prioridad de nombre exacto (1077 de 1108 municipios; 32 aproximados por contención de palabras, 9 ambiguos y 2 cambiarían sin la prioridad). El centro de los registros puede estar lejos de la cabecera cuando el municipio tiene sedes rurales: la sede queda a más de 1 km en 142 municipios. Un nombre exacto puede ser un homónimo, así que la regla no confirma la cabecera municipal ni la dirección exacta de cada lugar.
- La sospecha de centro municipal es una regla conservadora basada en cercanía a la sede deducida y puntos compartidos; no confirma la dirección exacta de cada lugar.
- El estado actual de daños o cierres, en particular tras el terremoto de agosto de 2026, no se puede deducir de estos dos conjuntos de datos.
- Los conteos de OpenStreetMap pueden variar respecto de consultas Overpass hechas en otra fecha o con otro filtro; aquí corresponden al extracto local con fecha de replicación 2026-12-30T21:21:26Z (SHA256 en entradas.pbf).
- La licencia de OpenStreetMap se comprobó desde la caché el 2027-01-01; una comprobación en caché corresponde a esa fecha y no a la de esta ejecución.
- La fuente y la licencia de MinCultura son una determinación manual histórica del 2027-01-01 tomada de la lista blanca verificada en el informe o la caché; no se consultó el documento completo de metadatos ni se hace una comprobación actual automática.

## Reproducir

Desde la raíz del repositorio. Dependencias: Python 3.9 o superior; pyosmium 4.4.0 (`pip install osmium`) para leer el PBF, porque el resto es biblioteca estándar; Node 24 solo para la prueba. La caché temporal queda fuera del repositorio, por defecto en `$TMPDIR/cultura-186/cache`, y contiene solo las columnas seleccionadas y las licencias, nunca contactos.

```sh
# En línea: consulta las filas de MinCultura con selección explícita, guarda la caché y lee el PBF local (unos tres minutos). La licencia de MinCultura es una determinación manual histórica.
python3 scripts/cultura/informe.py --pbf ruta/a/co.osm.pbf --salida scripts/cultura/informe.json
python3 scripts/cultura/resumen.py --informe scripts/cultura/informe.json --salida scripts/cultura/INFORME.md
node --test test/cultura.test.mjs

# Solo las entradas: consulta las filas de MinCultura, guarda la caché e imprime los SHA256.
python3 scripts/cultura/informe.py --solo-entradas

# Sin red: reutiliza la caché de la consulta del 2027-01-01 y comprueba su SHA256 antes de analizar.
python3 scripts/cultura/informe.py --offline --pbf ruta/a/co.osm.pbf --salida scripts/cultura/informe.json
python3 scripts/cultura/resumen.py
```

### Entradas de esta ejecución

| Entrada | Valor |
|---|---|
| Columnas seleccionadas de MinCultura | tipo_lugar, divipola, departamento, municipio, nombre_del_lugar, latitud, longitud, fuente |
| Filas consultadas | 2846 |
| SHA256 de las columnas seleccionadas | `38ae2891c38f3a9e4a198f9f445efc825f3843fdabd303354a1c3383b7efc5b0` |
| Fecha de consulta (hora de Colombia) | 2027-01-01 |
| Archivo PBF | co.osm.pbf, 336672140 bytes, replicación 2026-12-30T21:21:26Z |
| SHA256 del PBF | `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f` |
| Modo | sin red, desde la caché |
| Fecha de ejecución | 2027-01-01 |

El script valida la licencia CC BY-SA 4.0 y la atribución institucional en la lista blanca histórica de MinCultura, con fecha de determinación manual, y comprueba ODbL en la página de derechos de OpenStreetMap antes de escribir; en modo offline usa la comprobación guardada con su fecha. SHA256 del texto canónico de las filas consultadas: solo los campos seleccionados, nulos como cadena vacía, claves en orden alfabético, JSON compacto por fila, filas ordenadas por puntos de código Unicode y unidas con un salto de línea. Dos consultas con el mismo hash usaron las mismas filas. En otra ejecución, compare los dos SHA256: si coinciden, las entradas fueron las mismas; en modo offline el script rechaza una caché cuyo SHA256 no corresponda a sus filas. Los temporales no se guardan en el repositorio y la comparación se hace en memoria.
