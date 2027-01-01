# Recintos y parques con tourism=zoo o tourism=aquarium en Colombia

Análisis agregado a partir del extracto local de OpenStreetMap. No contiene nombres, contactos, especies, horarios, coordenadas individuales ni identificadores de elementos. El objetivo es separar candidatos que parecen parques completos de candidatos que parecen recintos sueltos de un mismo lugar, con márgenes de incertidumbre publicados.

## Fuentes y licencias

| Fuente | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| OpenStreetMap, extracto local co.osm.pbf | https://download.geofabrik.de/south-america/colombia.html | © OpenStreetMap contributors | replicación 2026-12-30T21:21:26Z en la cabecera del PBF | ODbL 1.0, verificada en https://www.openstreetmap.org/copyright y en la documentación del repositorio | © OpenStreetMap contributors, ODbL 1.0 |

Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente agregados; no se redistribuye una base de elementos ni se mezcla con otras licencias.

## Entrada

| Campo | Valor |
|---|---|
| Archivo | co.osm.pbf (lectura local, solo lectura; no se copia al repositorio) |
| Bytes | 336672140 |
| SHA256 | `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f` |
| Fecha de replicación en la cabecera del PBF | 2026-12-30T21:21:26Z |
| Generador del PBF | osmium/1.16.0 |

## Conteos

| Grupo | Total | Node | Way | Relation |
|---|---|---|---|---|
| Candidatos | 104 | 35 | 63 | 6 |
| tourism=zoo | 77 | 11 | 61 | 5 |
| tourism=aquarium | 27 | 24 | 2 | 1 |

La suma de zoo y aquarium es 104. El issue cita 77 puntos de zoológico en Overpass del 1 de enero de 2027; el extracto local se informa tal como está, sin ajustar cifras.

### Subtipos explícitos

| Clase de subtipo | Candidatos |
|---|---|
| recinto | 8 |
| parque | 12 |
| otro | 0 |
| sin_subtipo | 84 |

| Subtipo declarado en zoo= | Candidatos zoo |
|---|---|
| (sin subtipo) | 57 |
| aviary | 2 |
| butterfly | 1 |
| enclosure | 4 |
| petting_zoo | 4 |
| reptile | 1 |
| wildlife_park | 8 |

| Subtipo declarado en aquarium= | Candidatos aquarium |
|---|---|
| (sin subtipo) | 27 |

Solo se publican subtipos de la lista admitida, normalizados a minúsculas. Los demás se agrupan como otro sin mostrar el texto libre. La ausencia de subtipo no significa que el objeto sea un parque o un recinto.

## Geometría y área

| Medida | Valor |
|---|---|
| Candidatos | 104 |
| Con polígono | 68 |
| Sin polígono, con punto representativo | 36 |
| Sin geometría utilizable | 0 |

| Banda de área | Candidatos |
|---|---|
| sin_poligono | 36 |
| menos_1000 | 36 |
| 1000_a_10000 | 12 |
| 10000_a_100000 | 16 |
| 100000_o_mas | 4 |

Polígonos con área menor que el umbral (margen de sensibilidad):

| Umbral (m2) | Polígonos |
|---|---|
| 500 | 27 |
| 1000 | 36 |
| 2000 | 44 |
| 5000 | 48 |
| 10000 | 48 |
| 20000 | 55 |
| 50000 | 58 |
| 100000 | 64 |
| 200000 | 64 |
| 500000 | 66 |
| 1000000 | 67 |

El área es una aproximación plana local de los anillos exteriores; los huecos interiores no se restan. Las bandas y los umbrales alternativos son márgenes de sensibilidad, no una separación real entre parque y recinto.

## Contención entre candidatos

| Medida | Valor |
|---|---|
| Pares dirigidos de contención | 8 |
| Elementos dentro de otro polígono | 8 |
| Elementos que contienen otro candidato | 4 |
| Elementos que contienen y están contenidos a la vez | 0 |

| Tipo de par de contención (contenedor_contenido) | Pares |
|---|---|
| way_node | 2 |
| way_way | 6 |

La contención se mide con el punto representativo dentro de algún anillo exterior. Los huecos interiores no se descuentan y el borde cuenta como dentro. Un solapamiento parcial sin punto representativo dentro no se detecta.

## Relaciones explícitas

| Medida | Valor |
|---|---|
| Candidatos que son relación OSM | 6 |
| Relaciones que tienen candidatos como miembros | 0 |
| Candidatos que son miembros de alguna relación | 0 |
| Relaciones que agrupan varios candidatos | 0 |
| Candidatos agrupados por relación explícita | 0 |

Tipos de relación candidata: multipolygon 5, site 1.

Una relación explícita agrupa candidatos solo cuando enumera varios de ellos como miembros. Los multipolígono y los site candidatos cuentan como un elemento cada uno; su geometría se reconstruye con las vías miembro cuando forman anillos cerrados.

## Grupos candidatos y margen geométrico

| Radio (m) | Pares | Proximidad | Contención | Relación explícita | Grupos | Elementos en grupos | Exceso | Sitios candidatos |
|---|---|---|---|---|---|---|---|---|
| 100 | 91 | 88 | 8 | 0 | 9 | 46 | 37 | 67 |
| 250 | 252 | 250 | 8 | 0 | 11 | 54 | 43 | 61 |
| 500 | 417 | 415 | 8 | 0 | 12 | 59 | 47 | 57 |

Tamaño de los grupos con dos o más elementos:

| Radio (m) | Tamaños (elementos: grupos) |
|---|---|
| 100 | 2: 3, 3: 3, 4: 1, 8: 1, 19: 1 |
| 250 | 2: 6, 3: 2, 4: 2, 28: 1 |
| 500 | 2: 8, 3: 2, 4: 1, 33: 1 |

Sitios candidatos = elementos sueltos + grupos. Es una estimación por geometría: 54 elementos en 11 grupos dejan 61 sitios candidatos en el radio base, frente a 104 elementos sin agrupar; el rango según los radios publicados va de 57 a 67 sitios.

Componentes conexas de candidatos por relación explícita, contención del punto representativo o proximidad de puntos representativos dentro del radio. Los pares son no dirigidos y únicos; un par con contención mutua cuenta una vez. Es una lista de candidatos para revisión, no una confirmación de que sean el mismo sitio.

## Papel candidato: parque o recinto

| Papel candidato | 100 m | 250 m | 500 m |
|---|---|---|---|
| recinto_explicito | 8 | 8 | 8 |
| parque_explicito | 12 | 12 | 12 |
| parque_por_contencion | 3 | 3 | 3 |
| parque_por_tamano | 3 | 3 | 3 |
| poligono_solapado | 0 | 0 | 0 |
| recinto_por_contencion | 2 | 2 | 2 |
| recinto_por_grupo | 33 | 39 | 44 |
| poligono_mediano | 7 | 7 | 7 |
| poligono_pequeno | 10 | 7 | 6 |
| punto_suelto | 26 | 23 | 19 |
| sin_geometria | 0 | 0 | 0 |

| Clase candidata | 100 m | 250 m | 500 m |
|---|---|---|---|
| parque_candidato | 18 | 18 | 18 |
| recinto_candidato | 43 | 49 | 54 |
| indeterminado | 43 | 37 | 32 |
| sin_geometria | 0 | 0 | 0 |

Por turismo en el radio base:

| Clase candidata | zoo | aquarium |
|---|---|---|
| parque_candidato | 18 | 0 |
| recinto_candidato | 43 | 6 |
| indeterminado | 16 | 21 |
| sin_geometria | 0 | 0 |

Reglas de papel, en orden de precedencia: sin geometría; recinto con subtipo explícito; parque con subtipo explícito; polígono que contiene otro candidato sin estar contenido; polígono que se contiene y está contenido a la vez; polígono de 100000 m2 o más sin evidencia previa; punto representativo dentro de otro polígono; miembro de un grupo con polígono ausente o menor de 10000 m2; polígono mediano; polígono pequeño; punto suelto.

Parque candidato reúne parque_explicito, parque_por_contencion y parque_por_tamano. Recinto candidato reúne recinto_explicito, recinto_por_contencion y recinto_por_grupo. Indeterminado reúne poligono_solapado, poligono_mediano, poligono_pequeno y punto_suelto. Es una separación de candidatos para revisión, no una confirmación de campo.

## Lectura de los resultados

- En el radio base de 250 m hay 11 grupos con 54 elementos; quedan 61 sitios candidatos frente a 104 candidatos sin agrupar.
- En el radio base hay 18 candidatos de parque, 49 de recinto, 37 indeterminados y 0 sin geometría.
- El margen de agrupación entre 100 y 500 m cambia el número de sitios candidatos entre 57 y 67; el margen de área se publica con umbrales alternativos en la tabla de geometría.
- Los grupos, la contención y los papeles son candidatos; no se inventan especies, horarios de apertura, nombres de parques ni animales. Ningún nombre real de parque se publica en este informe.
- El total de 104 candidatos con tourism=zoo o tourism=aquarium no es una lista de parques: incluye puntos sueltos, polígonos pequeños, recintos y relaciones.

## Método

- Selección: tourism=zoo o tourism=aquarium en node, way o relation.
- Etiquetas leídas: tourism, zoo, aquarium. En relaciones se lee además type y la estructura de miembros. Nunca se leen nombres, operadores, direcciones, teléfonos, correos, sitios web, opening_hours, species, wikidata ni identificadores en la salida.
- Punto representativo: centroide de área de los anillos exteriores, calculado en coordenadas locales relativas al primer punto de cada anillo para no perder precisión con grados absolutos, para way y relation con polígono; coordenada para node; media de los puntos disponibles para una relación sin anillo cerrado.
- Contención: punto representativo de un candidato dentro de algún anillo exterior de otro candidato; los huecos interiores no se descuentan y el borde cuenta como dentro.
- Área: área plana local de los anillos exteriores; los huecos no se restan; bandas sin_poligono, menos_1000, 1000_a_10000, 10000_a_100000, 100000_o_mas; umbrales de sensibilidad en metros cuadrados: 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000.
- Grupos: componentes conexas de candidatos unidos por relación explícita, contención del punto representativo en el polígono de otro candidato o distancia entre puntos representativos dentro del radio indicado; la contención y la relación explícita no dependen del radio. Radios evaluados: 100, 250, 500 m; radio base: 250 m.
- Papel candidato: recinto explícito si subtipo explícito zoo= o aquarium= en: enclosure, aviary, reptile, butterfly; parque explícito si subtipo explícito zoo= o aquarium= en: wildlife_park, petting_zoo; parque por contención si polígono que contiene el punto representativo de otro candidato y no está dentro de otro polígono; parque por tamaño si polígono de 100000 m2 o más sin evidencia previa; polígono solapado si se contiene y está contenido a la vez; queda como indeterminado; recinto por contención si punto representativo dentro del polígono de otro candidato sin evidencia previa; recinto por grupo si en un grupo de dos o más candidatos en el radio de análisis y sin polígono o con polígono menor de 10000 m2, sin evidencia previa; polígono mediano si polígono entre 10000 y 100000 m2 sin otra evidencia; polígono pequeño si polígono menor de 10000 m2 sin otra evidencia; punto suelto si sin polígono, con punto, sin grupo ni contención ni subtipo explícito; sin geometría si sin punto ni polígono utilizables.
- Privacidad: solo se leen tourism, zoo, aquarium y type en relaciones; no se leen ni escriben nombres, operador, direcciones, teléfonos, correos, sitios web, opening_hours, species, wikidata, identificadores de elementos, coordenadas individuales ni datos personales.
- Sin inferencia: no se deducen ni inventan especies, horarios de apertura, nombres de parques ni animales a partir de nombres o etiquetas; los subtipos y papeles son candidatos, no afirmaciones sobre el sitio.
- Reproducibilidad: la salida no incluye fecha de ejecución; con el mismo PBF y la misma versión de pyosmium el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF.

## Limitaciones

- Los conteos corresponden al extracto local de Colombia y a su fecha de replicación. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas; el issue cita conteos de Overpass del 1 de enero de 2027 y aquí no se ajusta ninguna cifra a esa referencia.
- La separación entre parque y recinto es una clasificación de candidatos por etiquetas explícitas y geometría, no una revisión de campo. Un polígono grande puede ser un recinto grande y un polígono pequeño puede ser un sitio completo; las etiquetas zoo= o aquarium= también pueden estar ausentes o equivocadas.
- Los grupos son componentes conexas por relación explícita, contención o proximidad de puntos representativos. Una cadena de elementos cercanos puede unir dos sitios distintos, y un mismo sitio con recintos muy separados puede quedar dividido. Los radios de 100, 250 y 500 m y los umbrales de área publicados son márgenes de sensibilidad, no límites reales.
- La contención usa el punto representativo y los anillos exteriores. Un centroide de área puede caer fuera de un polígono cóncavo, los huecos interiores no se descuentan y un solapamiento parcial sin contención del punto representativo no se detecta.
- Solo se cuentan elementos con tourism=zoo o tourism=aquarium. Recintos, senderos, edificios o acuarios sin esa etiqueta no entran en el total, y un objeto con ambas etiquetas se cuenta una vez con el valor de tourism.
- Las relaciones explícitas solo agrupan cuando una relación enumera varios candidatos como miembros. Los multipolígono y site candidatos cuentan como un solo elemento y su geometría se reconstruye con sus vías miembro; en este extracto ninguna relación agrupa varios candidatos.
- No se leen ni publican nombres, operadores, direcciones, teléfonos, correos, sitios web, horarios, species ni identificadores. Tampoco se publican coordenadas individuales ni pares concretos de candidatos, solo agregados nacionales.
- No se inventan especies, horarios de apertura, nombres de parques ni animales. El análisis no confirma qué especies hay, si un lugar abre o si un grupo corresponde a un parque real; eso exige revisión y fuentes propias de cada sitio.
- No se mezclan licencias. Los datos de © OpenStreetMap contributors se usan bajo ODbL 1.0 y se publican únicamente agregados; no se redistribuye una base de elementos ni se fusiona con otras fuentes.
- No hay desglose por departamento ni municipio: el extracto no trae esa división utilizable en esta selección y el encargo pide solo agregados nacionales.

## Reproducir

Dependencia para leer el PBF: Python 3.9 o superior y pyosmium (`pip install osmium`). La prueba de Node usa solo Python 3 estándar, sin PBF local, sin pyosmium y sin red; la prueba opcional con ejemplo.osm usa pyosmium si está disponible. En los comandos siguientes se usa el Python del entorno local si existe.

```sh
# Desde la raíz del repositorio
~/projects/quyca-tools/venv/bin/python scripts/recintos/informe.py --pbf ~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf --salida scripts/recintos/informe.json
~/projects/quyca-tools/venv/bin/python scripts/recintos/resumen.py
node --test test/recintos.test.mjs
```

El informe JSON no incluye fecha de ejecución: al repetirlo sobre el mismo PBF y la misma versión de pyosmium, el resultado es idéntico.
