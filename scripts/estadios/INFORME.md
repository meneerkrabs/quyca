# Estadios y canchas de todos los deportes en Colombia

Conteo agregado a partir del extracto local de OpenStreetMap. No contiene nombres, clubes, contactos ni datos personales de elementos individuales.

## Fuentes y licencias

| Fuente | URL | Autor institucional | Fecha | Licencia | Atribución |
|---|---|---|---|---|---|
| OpenStreetMap, extracto local co.osm.pbf | https://download.geofabrik.de/south-america/colombia.html | © OpenStreetMap contributors | replicación 2026-12-30T21:21:26Z | ODbL 1.0, verificada en https://www.openstreetmap.org/copyright | © OpenStreetMap contributors, ODbL 1.0 |

Los datos de OpenStreetMap se publican solo como agregados. No se redistribuye una base de elementos ni se mezcla con otras licencias.

## Entrada

| Campo | Valor |
|---|---|
| Archivo | co.osm.pbf (lectura local, solo lectura; no se copia al repositorio) |
| Bytes | 336672140 |
| SHA256 | `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f` |
| Fecha de replicación en la cabecera del PBF | 2026-12-30T21:21:26Z |
| Generador del PBF | osmium/1.16.0 |

## Conteos

| Elemento | Total | Node | Way | Relation | Fútbol | Desconocido | Otros | Fútbol con otros deportes | Sin geometría |
|---|---|---|---|---|---|---|---|---|---|
| Estadios | 416 | 51 | 342 | 23 | 109 | 243 | 64 | 18 | 2 |
| Canchas | 20751 | 410 | 20318 | 23 | 6320 | 5789 | 8642 | 520 | 0 |

Fútbol reúne los tokens sport soccer, football, futbol y fútbol. Desconocido es un elemento sin sport o con sport vacío. Otros es un sport declarado sin ningún token de fútbol (por ejemplo multi, futsal, microfútbol o variantes). Fútbol con otros deportes se cuenta dentro de fútbol y se muestra aparte. Sin geometría indica que el elemento no tiene coordenada o anillo utilizable y queda fuera de los cruces espaciales.

## Capacidad de los estadios

| Estado | Estadios |
|---|---|
| Con capacidad válida | 0 |
| Sin etiqueta capacity o vacía | 416 |
| Capacidad inválida | 0 |

Ningún estadio del extracto tiene una etiqueta capacity válida. La ausencia del dato en OpenStreetMap no significa que el estadio no tenga aforo real.

## Relaciones espaciales

### Canchas dentro de un estadio

- Canchas cuyo punto representativo cae dentro del anillo exterior de un estadio con polígono: 167 (fútbol 118, desconocido 17, otros 32).
- Estadios con al menos una cancha dentro: 145 de 363 estadios con polígono.
- De esas canchas, 18 también forman parte de un posible duplicado de cancha.
- Los huecos interiores de un multipolígono no se descuentan, para que la cancha del campo cuente como dentro del estadio. Los estadios representados solo como nodo no tienen polígono y no entran aquí.

### Canchas cerca de un estadio representado como nodo

- Canchas fuera de polígonos de estadio a 150 m o menos de un estadio nodo: 51 (fútbol 25, desconocido 5, otros 21), entre 51 estadios nodo.
- Es una aproximación por cercanía, no una prueba de que la cancha esté dentro del estadio.

### Posibles duplicados

| Tipo | Grupos | Elementos | Exceso | Pares | Pares por proximidad | Pares por contención | Radio (m) |
|---|---|---|---|---|---|---|---|
| Estadios | 13 | 26 | 13 | 13 | 13 | 11 | 50 |
| Canchas | 170 | 383 | 213 | 219 | 133 | 184 | 10 |

Un posible duplicado es del mismo tipo de elemento: estadio con estadio o cancha con cancha. Dos elementos del mismo tipo se agrupan si sus puntos representativos quedan dentro del radio indicado o si un punto representativo cae dentro del anillo exterior del otro. Una cancha dentro de un estadio no se cuenta como duplicado porque es otro tipo de elemento. Grupos, elementos y exceso son de posible duplicado, no una confirmación.

## Método

- Selección: estadios por leisure=stadium y canchas por leisure=pitch.
- Etiquetas leídas: leisure, sport, capacity. En relaciones se lee además type y los miembros para reconstruir la geometría; nunca nombres, clubes, operadores, direcciones, teléfonos, correos, sitios web ni identificadores en la salida.
- Punto representativo: centroide de área de los anillos exteriores para way y relation; coordenada para node.
- Clasificación de deporte: tres clases (futbol, desconocido, otros). Fútbol: algún token de sport en: soccer, football, futbol, fútbol. Desconocido: sin etiqueta sport o sport vacío. Otros: sport presente sin ningún token explícito de fútbol; incluye multi, futsal, microfútbol y variantes.
- Capacidad: entero positivo estricto con dígitos; vacío o ausente cuenta como ausente; cualquier otro texto como inválida.
- Duplicados: mismo tipo de elemento (estadio con estadio, cancha con cancha) y distancia de puntos representativos dentro del radio, o un punto representativo dentro de un anillo exterior del otro elemento del mismo tipo. Radios: estadios 50 m, canchas 10 m.
- Canchas dentro de estadio: punto representativo de la cancha dentro de algún anillo exterior de un estadio con polígono; los huecos interiores no se descuentan.
- Reproducibilidad: la salida no incluye fecha de ejecución; con el mismo PBF el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF.

## Limitaciones

- Los conteos corresponden al extracto local de Colombia y a su fecha de replicación. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas.
- El extracto no trae departamento ni municipio utilizables en este análisis, así que solo se publican conteos nacionales.
- La selección cubre todos los deportes y solo usa leisure=stadium y leisure=pitch. Un edificio etiquetado únicamente como building=stadium, sin etiqueta leisure, queda fuera de la selección y no se cuenta en ningún total.
- Sin etiqueta sport, o con sport vacío, el elemento queda en desconocido y no se suma a fútbol. Fútbol agrupa los tokens soccer, football, futbol y fútbol; futsal, microfútbol, five-a-side, multi y variantes con errores quedan en otros, aunque en la práctica puedan usarse para fútbol o para varios deportes.
- La capacidad solo se mide en estadios y exige un entero positivo estricto. Un estadio sin capacity puede tener aforo real; el dato simplemente no está en OpenStreetMap.
- Los posibles duplicados son una señal conservadora: mismo tipo de elemento con puntos representativos a menos del radio indicado o con un punto representativo dentro de un anillo exterior del otro. No detecta solapamientos parciales con centroides lejanos ni elementos sin geometría, y no confirma que sean duplicados reales.
- Una cancha dentro de un estadio no se cuenta como duplicado: es otro tipo de elemento y se informa en una categoría separada. Los anillos interiores de un multipolígono no se descuentan, de modo que la cancha del campo, situada en el hueco entre tribunas, cuenta como dentro del estadio.
- Los estadios representados solo como nodo no tienen polígono; la cercanía a 150 m es solo una aproximación y se publica aparte, sin afirmar que la cancha esté dentro.
- Las relaciones de estadio que no son multipolígono y los elementos sin geometría suficiente se cuentan en los totales, pero quedan fuera de los cruces espaciales.
- No se leen ni publican nombres, clubes, operadores, direcciones, contactos, identificadores de elementos ni datos personales. Solo se leen leisure, sport y capacity, además de type y los miembros en relaciones para reconstruir la geometría.
- Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente agregados; no se redistribuye una base de elementos.

## Reproducir

Dependencia para leer el PBF: Python 3.9 o superior y pyosmium (`pip install osmium`). La prueba de Node usa solo Python 3 estándar, sin PBF local, sin pyosmium y sin red.

```sh
# Desde la raíz del repositorio
python3 scripts/estadios/informe.py --pbf ~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf --salida scripts/estadios/informe.json
python3 scripts/estadios/resumen.py
node --test test/estadios.test.mjs
```

El informe JSON no incluye fecha de ejecución: al repetirlo sobre el mismo PBF y la misma versión de pyosmium, el resultado es idéntico.
