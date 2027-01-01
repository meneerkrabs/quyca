# Cimas, volcanes, glaciares, pasos y miradores de Colombia

Conteo agregado a partir del extracto local de OpenStreetMap. No contiene nombres, identificadores, coordenadas, contactos ni datos personales de elementos individuales. Tampoco emite juicios de acceso ni afirma nada sobre el hielo actual.

## Fuentes y licencias

| Fuente | URL | Autor institucional | Fecha | Licencia | Atribución |
|---|---|---|---|---|---|
| OpenStreetMap, extracto de Geofabrik co.osm.pbf | https://download.geofabrik.de/south-america/colombia.html | © OpenStreetMap contributors | replicación 2026-12-30T21:21:26Z | ODbL 1.0, verificada en https://www.openstreetmap.org/copyright | © OpenStreetMap contributors, ODbL 1.0 |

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

| Conjunto | Total | Node | Way | Relation | Con nombre | Sin nombre | ele válida | ele ausente | ele inválida | Nombre y ele válida |
|---|---|---|---|---|---|---|---|---|---|---|
| Cimas | 7163 | 7163 | 0 | 0 | 6690 | 473 | 2434 | 4728 | 1 | 2140 |
| Volcanes | 64 | 64 | 0 | 0 | 64 | 0 | 50 | 14 | 0 | 50 |
| Glaciares | 122 | 0 | 118 | 4 | 43 | 79 | 0 | 122 | 0 | 0 |
| Pasos | 133 | 132 | 1 | 0 | 106 | 27 | 126 | 7 | 0 | 103 |
| Miradores | 1056 | 1021 | 35 | 0 | 624 | 432 | 31 | 1025 | 0 | 28 |

Cada fila cuenta elementos de OpenStreetMap sin deduplicar. Un elemento puede aparecer en más de un conjunto si cumple varios selectores; los totales de cada fila son independientes.

## Contornos de glaciar

| Forma | Contornos |
|---|---|
| Way cerrado | 118 |
| Way abierto | 0 |
| Relación multipolígono | 4 |
| Otra relación | 0 |
| Node | 0 |

Los contornos son la geometría mapeada con natural=glacier. Este informe no mide el hielo actual, no confirma que el hielo exista hoy y no calcula área, volumen ni retroceso.

## Método

- Selección: cimas natural=peak; volcanes natural=volcano; glaciares natural=glacier; pasos mountain_pass=yes; miradores tourism=viewpoint.
- Etiquetas leídas: natural, tourism, mountain_pass, ele. En relaciones de glaciar se lee además type para distinguir multipolígono. Nunca se leen coordenadas, direcciones, teléfonos, correos ni sitios web, y ningún identificador de elemento llega a la salida.
- Nombre: presencia de la clave name con el operador de pertenencia, sin leer ni guardar su valor; no se distingue el contenido ni el idioma.
- Altura: número no negativo en metros, con o sin sufijo m; vacío o ausente cuenta como ausente; el resto como inválida. Un dígito inicial con punto y tres cifras (1.331 m) se toma como separador de miles (1331 m) y con más de un dígito antes del punto (12.345) como decimal. La lectura de miles o decimal solo cambia el valor numérico, que no se publica: en ambas la etiqueta cuenta como válida, así que la ambigüedad de 1.331 m no cambia ningún conteo.
- Contornos: para way se comprueba en memoria si el contorno cierra (al menos cuatro referencias y primera igual a la última, con is_closed de pyosmium); para relation se distingue multipolygon de otra; node se cuenta aparte. Las referencias de nodo se usan solo para esa comprobación y no se guardan ni se publican.
- Privacidad: no se lee ni escribe el valor de name; solo se comprueba su presencia con el operador de pertenencia. Las referencias de nodo de los ways de glaciar se comparan solo en memoria para comprobar el cierre del contorno; no se guardan ni se publican y ningún identificador de elemento llega a la salida. No se leen ni escriben coordenadas, direcciones, contactos ni otros datos personales.
- Reproducibilidad: la salida no incluye fecha de ejecución ni la ruta local del PBF, solo el nombre del archivo; con el mismo PBF el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF.

## Limitaciones

- Los conteos corresponden al extracto local de Geofabrik para Colombia y a la fecha de replicación de la cabecera del PBF. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas.
- Los conteos son de elementos de OpenStreetMap sin deduplicar: incluyen duplicados, nodos superpuestos y tramos sueltos si existen. No se hacen cruces espaciales ni se confirma que dos elementos sean el mismo lugar.
- La selección de cimas es natural=peak, la de volcanes natural=volcano, la de glaciares natural=glacier, la de pasos mountain_pass=yes y la de miradores tourism=viewpoint. Un elemento natural=saddle sin mountain_pass=yes queda fuera de pasos; un elemento puede entrar en más de un conjunto si cumple varios selectores.
- La presencia de name solo indica que la clave existe en el elemento, sin leer ni guardar su valor. No se valida que el valor tenga texto útil, no se distingue idioma ni se revisan etiquetas alternativas como name:es o alt_name.
- ele es una etiqueta de OpenStreetMap, no una medición propia ni una altura verificada. válida significa que el texto se puede interpretar como un número no negativo en metros, con o sin sufijo m. Un valor ausente o inválido no implica que el lugar no tenga altura real.
- Un valor ele con un único dígito inicial, punto y tres cifras, como 1.331 m, es ambiguo: puede ser 1331 m con punto de miles o 1,331 m con punto decimal. Se toma como separador de miles, una convención observada en el extracto local; con más de un dígito antes del punto, como 12.345, se toma como decimal. Esa ambigüedad no cambia ningún conteo: en ambas lecturas la etiqueta cuenta como válida y el valor numérico no se publica.
- Los contornos de glaciar son la geometría mapeada en OpenStreetMap con natural=glacier en la fecha del extracto. El informe no mide el hielo actual, no confirma que el hielo exista hoy, no calcula área, volumen ni retroceso y puede incluir contornos de hielo desaparecido o faltar glaciares.
- Los pasos y miradores son solo elementos etiquetados así en OpenStreetMap. El informe no evalúa accesibilidad, permisos, cierres, propiedad del terreno ni condiciones de visita, y no emite juicios de acceso.
- No se leen ni publican nombres, coordenadas, direcciones, teléfonos, correos, sitios web, operadores ni otros datos personales. Las referencias de nodo de los ways de glaciar se comparan solo en memoria para comprobar si el contorno cierra: no se guardan, no se publican y ningún identificador de elemento aparece en la salida. No se usan otras fuentes distintas del PBF local de OpenStreetMap.
- Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente agregados; no se redistribuye una base de elementos ni se mezcla con otras licencias.

## Reproducir

Dependencia para leer el PBF: Python 3.9 o superior y pyosmium (`pip install osmium`). La prueba de Node usa solo Python 3 estándar, sin PBF local, sin pyosmium y sin red.

La ruta del PBF no está fijada en el repositorio: se pasa con `--pbf` o con la variable `CIMAS_PBF`, y el informe solo guarda el nombre del archivo, nunca la ruta local. RUTA es la carpeta local con el extracto `co.osm.pbf` descargado de Geofabrik.

```sh
# Desde la raíz del repositorio
python3 scripts/cimas/informe.py --pbf RUTA/co.osm.pbf --salida scripts/cimas/informe.json
# o bien, sin repetir la ruta en cada orden:
CIMAS_PBF=RUTA/co.osm.pbf python3 scripts/cimas/informe.py --salida scripts/cimas/informe.json
python3 scripts/cimas/resumen.py
node --test test/cimas.test.mjs
```

El informe JSON no incluye fecha de ejecución: al repetirlo sobre el mismo PBF y la misma versión de pyosmium, el resultado es idéntico.
