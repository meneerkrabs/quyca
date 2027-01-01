# Cauces, cascadas y aguas termales de Colombia (issue 193)

Agregados reproducibles de OpenStreetMap local para cauces lineales, cascadas y aguas
termales en Colombia. No se publica una capa con nombres ni objetos individuales: solo
conteos nacionales, disponibilidad de ancho y alto en metros, validez de unidades,
fuente, fechas, licencia ODbL 1.0, atribución y sumas de comprobación. No se usan otras
fuentes.

Archivos en `scripts/cauces/`:

- `osm_cauces.py`: extractor y agregador desde un PBF local de solo lectura.
- `pruebas_unitarias.py`: pruebas sin PBF de la selección, la memoria, las unidades, las
  fechas y los agregados.
- `datos/cauces-osm.json`: agregado real obtenido del PBF local.
- `LEEME.md`: este documento.

Pruebas en `test/cauces.test.mjs`. No se modificó `data/`, `README.md` ni ningún archivo
común.

## Fuente, licencia y corte

| Conjunto | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| Extracto local OpenStreetMap de Colombia, `co.osm.pbf` | https://download.geofabrik.de/south-america/colombia.html | © OpenStreetMap contributors | Replicación 2026-12-30T21:21:26Z; archivo del 2026-12-31T18:12:56Z; extracción 2027-01-01T17:16:06Z | ODbL 1.0 | © OpenStreetMap contributors |

- PBF leído: una copia local del extracto de Colombia de Geofabrik (336.672.140 bytes),
  SHA-256 `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`. En otra
  máquina vale cualquier copia con el mismo SHA-256.
- `co.osm.pbf` en `fuente.archivo` es una etiqueta lógica fija del extracto, no el nombre
  leído del disco. El archivo local puede llamarse de cualquier forma: su nombre y su ruta
  no se guardan en el agregado ni aparecen en los mensajes del extractor. La identidad de la
  fuente la dan el SHA-256, los bytes y la fecha de la cabecera.
- Herramientas de la corrida publicada: Python 3.12.12 y pyosmium 4.4.0. Cualquier Python 3
  con pyosmium (`pip install osmium`) sirve.
- `--espera-sha256` compara el SHA-256 antes de escanear y falla si no coincide. El
  agregado registra `fuente.sha256`, `fuente.bytes`, `fuente.fecha`, `fuente.archivo` y
  `fuente.pyosmium_version`.
- `contenido_sha256` hashea la fuente estable, el método, los agregados y las limitaciones
  con JSON canónico (claves ordenadas, sin espacios). No cambia con la fecha de extracción,
  la duración ni la ruta del PBF. Para este corte:
  `3a5f6beedb0791d3fe1f87a7636d56014cfd0c00f2b28e836b0d3a6f8effc7d5`.

### Las tres fechas

| Campo | Valor de este corte | Origen |
|---|---|---|
| `fuente.fecha` | 2026-12-30T21:21:26Z | Cabecera del PBF (`osmosis_replication_timestamp`, réplica 5020 de Geofabrik): el estado de OpenStreetMap que contiene el extracto. Nunca sale del reloj local |
| `fecha_archivo` | 2026-12-31T18:12:56Z | Hora de modificación del archivo en disco (mtime); depende de cuándo se copió, no de la antigüedad de los datos |
| `fecha_extraccion` | 2027-01-01T17:16:06Z | Reloj UTC real del sistema al empezar el recorrido. La CLI no tiene opción para fijarla a mano; las pruebas comprueban que no quede en el futuro ni antes del archivo |

`duracion_segundos` es el tiempo real de esta corrida (5,6 s con el PBF en disco local). Las
pruebas exigen `fuente.fecha <= fecha_archivo < fecha_extraccion <= ahora`.

## Método

`osm_cauces.py` lee el PBF con `osmium.FileProcessor`, filtros C++ `KeyFilter` y
`EntityFilter`, sin localizaciones ni geometrías y sin cargar el país en memoria. La lista
explícita de claves del filtro es `waterway`, `natural`, `width` y `height`. No incluye
`name`, `ref`, `operator`, teléfonos, correos, sitios web, direcciones, coordenadas ni
etiquetas de navegación o uso del agua.

De cada elemento que pasa el filtro solo se copia a memoria lo siguiente:

- los valores de `waterway` y `natural` que están en la lista fija de selección
  (`river`, `stream`, `waterfall`, `hot_spring`); cualquier otro valor, por ejemplo un
  nombre escrito en la etiqueta, se descarta sin copiarse;
- únicamente si el elemento tiene alguna señal de categoría, sus valores de `width` y
  `height`, para clasificar la unidad. Un valor no numérico (por ejemplo un nombre en el
  campo de ancho) se clasifica como `formato_invalido` y nunca se publica.

La lista de etiquetas nunca se itera: cada clave de selección se consulta directamente con
`get`, y `width` y `height` solo se consultan cuando el elemento ya tiene alguna señal. Así
el ancho o el alto de un elemento sin señal tampoco pasa por memoria. Las pruebas usan un
doble de la lista que anota iteraciones y consultas, y comprueban que no hay ninguna
iteración, que sin señal solo se consultan `waterway` y `natural`, que una clave repetida
deja un solo valor y que un valor de selección con espacios, mayúsculas o valores combinados
se rechaza.

Los 71.136 elementos del corte que tienen ancho o alto pero ninguna señal de categoría (por
ejemplo carreteras o edificios) pasan el filtro C++ y se descartan sin copiar ningún valor.
La salida no tiene campos por objeto, listas de elementos ni identificadores; las pruebas
comprueban que toda clave y todo texto del JSON son agregados o metadatos permitidos y que
ningún conteo alcanza el tamaño de un identificador de OSM.

Selección y categorías, con asignación exclusiva por elemento y en este orden de prioridad:

1. `rio`: elemento con `waterway=river`.
2. `arroyo`: elemento con `waterway=stream`.
3. `cascada`: elemento con `waterway=waterfall`.
4. `agua_termal`: elemento con `natural=hot_spring`.

Los cauces se cuentan como segmentos lineales: cada vía de río o arroyo suma uno, sin medir
longitud ni unir tramos. Los nodos y relaciones con `waterway=river` o `waterway=stream` no
son segmentos: se excluyen y se cuentan en `ignorados` (137 en este corte: 27 nodos y 98
relaciones de río, 2 nodos y 10 relaciones de arroyo). Las cascadas y las aguas termales se
cuentan por elemento y se desglosan por nodo, vía y relación.

### Solapes

Un elemento con dos o más señales (solo es posible combinar `hot_spring` con un valor de
`waterway`) se asigna una sola vez, a la primera categoría del orden, y se cuenta en
`totales.solapes`, también si luego se ignora por ser nodo o relación de río o arroyo. Sus
dimensiones se cuentan una sola vez, en la categoría asignada. En este corte `solapes` es 0:
las 36 aguas termales no tienen etiqueta `waterway`. Un sondeo independiente del mismo PBF
(`osmium.SimpleHandler`, sin filtros, recorriendo los 48.916.871 nodos, 5.378.314 vías y
38.719 relaciones) reprodujo exactamente los mismos conteos por categoría y tipo y no
encontró ningún elemento con dos señales.

Valores que existen en el corte y no se cuentan, por no estar en la selección:

- `waterway`: `canal` 1.839, `ditch` 1.591, `drain` 1.429, `rapids` 135, `dam` 125,
  `dock` 109, `weir` 73, `tidal_channel` 66, `pressurised` 27, `milestone` 29 y otras
  señales de infraestructura o de puntos (astilleros, puertas de esclusa, amarraderos,
  confluencias), más un valor de texto libre que no se copia.
- `natural`: `spring` 324 (manantiales no termales), `water` 43.194, `wetland` 8.232 y un
  valor combinado `water;hot_spring`, que no cuenta como agua termal.
- `natural=waterfall` 2: ambos elementos llevan también `waterway=waterfall` y se cuentan
  una sola vez como cascada; la variante de `natural` por sí sola no suma.

### Ancho, alto y validez de unidades

Para `width` y `height` se publica solo el estado del valor, nunca el valor bruto. Estados:

- `ausente`: no hay etiqueta.
- `vacio`: etiqueta presente sin texto.
- `valido_metros`: número positivo sin unidad, con `m`, `metro` o `metros`. Sin unidad se
  interpreta como metros, como en OpenStreetMap.
- `valido_unidad_convertible`: número positivo con unidad reconocida distinta de metro
  (`km`, `cm`, `mm`, `ft`, `in`, `yd`, `mi` y sus alias en español), convertida a metros.
- `unidad_no_reconocida`: número válido con una unidad que no está en la lista; se
  comprueba antes del signo, así que un cero con unidad desconocida cae aquí.
- `formato_invalido`: rangos, listas separadas por punto y coma, texto, signos, más de un
  separador decimal o decimal y punto a la vez, símbolos como `30'` o espacios de miles.
  También cualquier carácter no ASCII que no sea un espacio o una letra del español: el
  menos tipográfico (U+2212), las rayas de rango (U+2013, U+2014), superíndices, fracciones,
  cifras de otros alfabetos o caracteres invisibles.
- `no_positivo`: cero.

Ningún carácter se elimina ni se sustituye antes de validar: `2 m` precedido de U+2212 no se
convierte en 2 metros, ni `2` y `5` separados por U+2013 en 25. Las tildes solo se aceptan en
los alias escritos en la lista (`kilómetros`, `centímetros`, `milímetros` y sus singulares).

Se admite punto o coma como separador decimal, pero no ambos. Los negativos, rangos y
listas quedan en `formato_invalido`. `disponibilidad` resume cuántos elementos tienen un
valor válido en metros para ancho y alto y cuántos no tienen etiqueta. No se deduce
navegabilidad, caudal, uso del agua ni calidad.

## Resultados reales del corte

Totales: 80.494 segmentos (15.344 de río y 65.150 de arroyo), 784 cascadas y 36 aguas
termales. En total 81.314 elementos agregados, 137 objetos de río o arroyo ignorados por ser
nodos o relaciones y 0 solapes.

| Categoría | Total | Nodo | Vía | Relación |
|---|---:|---:|---:|---:|
| `rio` (segmentos) | 15.344 | 0 | 15.344 | 0 |
| `arroyo` (segmentos) | 65.150 | 0 | 65.150 | 0 |
| `cascada` | 784 | 772 | 11 | 1 |
| `agua_termal` | 36 | 24 | 12 | 0 |

Del total de segmentos de río, 2 vías son cerradas; de arroyo, ninguna.

| Categoría | Total | Ancho ausente | Ancho válido en m | Ancho inválido | Alto ausente | Alto válido en m | Alto inválido |
|---|---:|---:|---:|---:|---:|---:|---:|
| `rio` | 15.344 | 13.174 | 2.166 | 4 | 15.344 | 0 | 0 |
| `arroyo` | 65.150 | 64.036 | 1.105 | 9 | 65.149 | 1 | 0 |
| `cascada` | 784 | 755 | 28 | 1 | 743 | 41 | 0 |
| `agua_termal` | 36 | 36 | 0 | 0 | 36 | 0 | 0 |

El ancho solo está disponible en el 14,1 por ciento de los ríos, el 1,7 por ciento de los
arroyos, el 3,6 por ciento de las cascadas y el 0 por ciento de las aguas termales. El alto
solo aparece en 41 cascadas (5,2 por ciento) y en 1 arroyo.

Comprobación de unidades sobre los valores crudos del corte, hecha en un sondeo local que no
se publica:

- Válidos con algo más que un número plano: 7 arroyos con coma decimal, 1 arroyo con la
  palabra `metros`, 1 arroyo y 4 ríos con la unidad `m` escrita (uno de ellos con
  decimales, `38.79 m`). Sin la normalización de coma y unidad esos 13 valores habrían
  quedado como formato inválido.
- Inválidos: 2 ríos y 1 cascada con rangos o listas (`a;b;c`, `a - b`), 2 ríos y 6 arroyos
  con ancho `0`, y 3 arroyos con texto libre en el campo de ancho (un nombre de quebrada);
  el texto se clasifica y no se publica.
- No hay en este corte ninguna unidad desconocida ni ninguna unidad convertible (ni pies ni
  kilómetros).

## Reproducir y probar

Las rutas del PBF y del intérprete con pyosmium son locales y se pasan por variables; el
script no guarda ni imprime rutas ni nombres de archivo. Todo lo demás es relativo a la raíz
del repositorio.

```sh
PY=python3                                   # cualquier Python 3 con pyosmium; esta corrida: 3.12.12 y 4.4.0
PBF="$HOME/ruta/local/co.osm.pbf"            # cualquier copia del extracto con el SHA-256 de arriba
cd "$(git rev-parse --show-toplevel)"
"$PY" -B scripts/cauces/osm_cauces.py "$PBF" \
  scripts/cauces/datos/cauces-osm.json \
  --espera-sha256 053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f
"$PY" -B scripts/cauces/pruebas_unitarias.py
PYTHON="$PY" node --test test/cauces.test.mjs   # sin PYTHON usa python3 del sistema
```

La extracción tarda unos 6 segundos con el PBF en disco local. Solo cambian
`fecha_extraccion` (reloj UTC real al empezar, sin opción para fijarla), `duracion_segundos`
y, si se copia el archivo, `fecha_archivo`; `contenido_sha256` y todos los conteos son
estables entre ejecuciones con el mismo PBF.

### Protección de la fuente

El PBF solo se abre para lectura. Antes de leerlo, el extractor resuelve los enlaces de la
salida y la rechaza (salida 1) si es el mismo archivo que la fuente por ruta, enlace
simbólico, carpeta enlazada o enlace duro; lo repite justo antes de escribir. El JSON se
escribe en un temporal de la misma carpeta y reemplaza el destino de forma atómica, así que
un fallo a medias conserva la salida anterior. Si la salida es un enlace a otro archivo, se
actualiza ese archivo y el enlace se mantiene. Una salida que existe y no es un archivo
normal también se rechaza.

Las pruebas no necesitan el PBF ni red: `pruebas_unitarias.py` usa objetos sintéticos, una
cabecera falsa y archivos temporales para la fecha de modificación y la protección de la
fuente, y comprueba que el extractor no importa ningún módulo de red; `test/cauces.test.mjs`
compara los metadatos del agregado publicado con valores fijos escritos en la prueba,
recalcula su hash canónico, ejecuta las pruebas de Python y comprueba los errores
de la CLI con un archivo temporal falso. Si no hay `python3`, las partes de Python se
omiten y las comprobaciones del JSON siguen ejecutándose; si falta pyosmium, el último caso
de la CLI acepta el error explícito de paquete ausente.

Resultado: 25 de 25 casos Python en verde y 7 de 7 pruebas Node en verde.

Casos de fallo comprobados sin PBF: faltan argumentos (salida 2), fecha de extracción
escrita a mano (rechazada por la CLI, salida 2), carpeta de salida inexistente, PBF
inexistente, salida que es la propia fuente o una carpeta, `--espera-sha256` con formato
inválido o distinto, archivo que no es un PBF
(error al leer la cabecera) y falta de pyosmium (error explícito en `cargar_osmium`); en
todos los casos la CLI devuelve código distinto de cero y no escribe el archivo de salida.

## Convención de nombres y tildes

La prosa de este documento, los docstrings, los mensajes y las claves descriptivas del JSON
(`fecha_extraccion`, `ancho_valido_en_metros`) llevan las tildes del español. Los valores
enumerados y los identificadores de código (`rio`, `via`, `relacion`, `valido_metros`,
`formato_invalido`, `agua_termal`) van en minúsculas y sin tilde para que sean identificadores
estables y el hash de contenido no dependa de la ortografía. Las pruebas comprueban que la
prosa del agregado lleva tildes, que ningún identificador las lleva y que no hay rayas largas.

## Limitaciones

- OpenStreetMap está incompleto y tiene duplicados, etiquetas erróneas y objetos sin
  dimensiones. Las cifras describen el archivo con el SHA indicado y no la realidad
  hidrológica.
- Los segmentos son vías de OSM, no tramos hidrológicos continuos: un río puede estar
  partido en muchas vías y una vía puede incluir varios tramos. No se mide longitud ni
  superficie.
- La selección solo usa los valores exactos descritos arriba. Canales, zanjas, drenajes,
  raudales, manantiales no termales y valores combinados no se cuentan; no se corrigen ni
  se completan con otras fuentes.
- La disponibilidad de ancho y alto es baja y no se infiere por tipo de cauce, por ubicación
  ni por otras etiquetas. Un valor ausente no significa que el dato no exista en la realidad.
- Los valores con coma decimal y alias en español se aceptan de forma explícita; los
  valores con varios números, rangos o texto quedan como no válidos y no se corrigen.
- No hay desglose por departamento ni por ciudad porque exigiría límites administrativos o
  coordenadas, fuera del alcance de solo agregados.
- El límite de 5 MB por archivo se cumple con holgura (el agregado pesa unos 6 KB). El PBF
  no se copia al repositorio.
