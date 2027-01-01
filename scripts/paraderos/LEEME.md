# Paraderos y estaciones de transporte público (issue 185)

Agregados reproducibles de OpenStreetMap local para paraderos y estaciones de bus, metro,
tranvía, tren y cable en Colombia. No se usa GTFS ni ninguna otra fuente. No se publica una
capa con nombres ni objetos individuales: solo conteos, fuente, fechas, licencia ODbL 1.0 y
sumas de comprobación.

Archivos en `scripts/paraderos/`:

- `osm_paraderos.py`: extractor y agregador desde un PBF local de solo lectura.
- `pruebas_unitarias.py`: pruebas sin PBF de la clasificación, los agregados, la cabecera y la
  lectura de etiquetas.
- `datos/paraderos-osm.json`: agregado real obtenido del PBF local.
- `LEEME.md`: este documento.

Pruebas en `test/paraderos.test.mjs`. No se modificó `data/`, `README.md` ni ningún archivo
común.

## Fuente, licencia y corte

| Conjunto | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| Extracto local OpenStreetMap `co.osm.pbf`, distribuido por Geofabrik | https://www.openstreetmap.org/copyright | © OpenStreetMap contributors | Replicación 2026-12-30T21:21:26Z; archivo del 2026-12-31T18:12:56Z; extracción 2027-01-01T16:53:29Z | ODbL 1.0 | © OpenStreetMap contributors |

El distribuidor del extracto es Geofabrik (https://download.geofabrik.de/south-america/colombia.html);
lo confirma la cabecera del PBF, que apunta a su canal de réplicas
`https://download.geofabrik.de/south-america/colombia/updates` (secuencia 5020).

- PBF leído: `~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf` (ruta local de la
  Mac mini; en otra máquina vale cualquier copia con el mismo SHA-256), 336.672.140 bytes,
  SHA-256 `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`.
- Herramientas del recorrido: Python 3.12.12, pyosmium 4.4.0 (`~/projects/quyca-tools/venv/bin/python`).
- `--espera-sha256` compara el SHA-256 antes de escanear y falla si no coincide. El agregado
  registra `archivo_origen_sha256`, `archivo_origen_bytes`, `fuente`, `fecha_replicacion`,
  `fecha_archivo`, `fecha_extraccion`, `replicacion_secuencia`, `replicacion_url` y
  `pyosmium_version`. La clave de fuente es `fuente` (antes `bron`, en neerlandés).
- `contenido_sha256` hashea los agregados y el filtro con JSON canónico (claves ordenadas, sin
  espacios), por lo que no cambia con la fecha de extracción, la duración, la ruta del PBF ni
  el texto de fuente. Para este corte: `972fbf613c6aa540e4e10a64b9b35daf7d9d0b87c272e6d7aa4ce19f0827c7a6`.

### Las tres fechas

| Campo | Valor de este corte | Origen |
|---|---|---|
| `fecha_replicacion` | 2026-12-30T21:21:26Z | Cabecera del PBF (`osmosis_replication_timestamp`): el estado de OpenStreetMap que contiene el extracto. Va acompañado de `replicacion_secuencia` (5020) y `replicacion_url`, también de la cabecera |
| `fecha_archivo` | 2026-12-31T18:12:56Z | Hora de modificación del archivo en el disco (mtime); depende de cuándo se copió, no de la antigüedad de los datos |
| `fecha_extraccion` | 2027-01-01T16:53:29Z | Reloj UTC real al empezar el recorrido. La CLI no tiene opción para fijarla a mano |

Si una cabecera no trajera algún campo de replicación, el valor queda `null`; el agregado
publicado los trae completos y las pruebas lo exigen.

## Método

`osm_paraderos.py` lee el PBF con `osmium.FileProcessor` y filtros C++ `KeyFilter` y
`EntityFilter`, sin localizaciones ni geometrías y sin cargar el país en memoria. La lista
explícita de claves leídas no incluye `name`, `ref`, `operator`, teléfonos, correos, sitios
web, direcciones ni coordenadas. La salida no tiene campos por objeto, listas de elementos ni
identificadores; las pruebas comprueban que toda clave y todo texto del JSON son agregados o
metadatos permitidos.

Lectura dirigida de etiquetas: el `KeyFilter` deja pasar todo objeto con alguna clave de la
lista, y un objeto así puede traer además `name`, `phone` u otras claves ajenas. Por eso el
extractor nunca recorre la lista de etiquetas del objeto: pide con `get` una a una solo las
claves de `TAG_KEYS` (`leer_etiquetas`), sin copiar los demás valores a objetos de Python ni al informe. La biblioteca procesa el objeto original en su propio búfer.
Un valor que no sea texto se rechaza con `DatoInvalido`, sin repetirlo en el mensaje. Las
pruebas lo comprueban con un doble de la lista de etiquetas que falla si se recorre, si se
indexa o si se pide una clave fuera de la lista, y con un módulo `osmium` de pega para
`escanear`.

Selección de objetos: `highway=bus_stop`, `public_transport` con `station`, `platform` o
`stop_position`, `railway` en `station`, `halt` o `tram_stop`, `amenity=bus_station`,
`aerialway=station`, cualquier `station=*`, y variantes con prefijo `construction:*`,
`disused:*`, `abandoned:*` o `proposed:*` que describan una parada, plataforma o estación
(`highway=bus_stop|platform`, `railway` en `station|halt|tram_stop|platform|stop_position`,
`public_transport` en `station|platform|stop_position`, `aerialway=station`). No se seleccionan
vías de carretera en obra, vías ferroviarias sin marca de estación ni terminales de ferry sin
otra marca de transporte.

Tipo de objeto, en orden de prioridad:

1. `estacion`: `public_transport=station`, `railway=station|halt`, cualquier `station=*`,
   `amenity=bus_station` o `aerialway=station`.
2. `plataforma`: `public_transport=platform` o `railway=platform`; con prefijo de ciclo también
   `highway=platform` (todos también con prefijos).
3. `parada`: `public_transport=stop_position`, `highway=bus_stop` o `railway=tram_stop`.

Sistema, solo con etiquetas explícitas: `bus_paradero` (paradero o plataforma de bus),
`bus_estacion` (terminal o estación de bus), `metro`, `tranvia` (tranvía y tren ligero),
`tren`, `cable`, `funicular`, `monorail`. Si no hay etiqueta de sistema queda `desconocido`;
si hay dos sistemas incompatibles queda `mixto`. No se deduce el sistema por el nombre.

### Estado explícito, sin deducir apertura

| Estado | Únicas señales que lo activan |
|---|---|
| `en_obra` | `construction=*` distinto de `no` y de `false`, `railway=construction`, `aerialway=construction`, `public_transport=construction`, `highway=construction` con `construction=bus_stop|platform`, o claves `construction:railway`, `construction:public_transport`, `construction:highway`, `construction:aerialway` de parada, plataforma o estación |
| `cerrado` | `disused=*` o `abandoned=*` distinto de `no` y de `false`, `railway=disused|abandoned|razed`, `aerialway=disused|abandoned`, `closed=yes`, `operational_status=closed|out_of_use|disused|abandoned`, o claves `disused:*` o `abandoned:*` de parada, plataforma o estación |
| `propuesto` | `railway=proposed`, `aerialway=proposed`, o claves `proposed:*` de parada, plataforma o estación |
| `en_servicio` | solo `operational_status=open|operational|in_use` |
| `en_conflicto` | dos o más señales anteriores a la vez; se cuenta aparte y no se reparte |
| `sin_confirmar` | ninguna señal explícita; es el valor por defecto |

Los cuatro prefijos de ciclo (`construction`, `disused`, `abandoned`, `proposed`) reconocen
exactamente las mismas claves (`marca_de_ciclo`), así que `proposed:highway=platform` es una
señal igual que `disused:highway=platform`. `opening_date` y `start_date` se cuentan aparte en
`fechas_declaradas` y nunca cambian el estado ni prueban apertura. En este corte hay 10 objetos
con `opening_date` y 7 con `start_date`; ninguno se marcó como en servicio por esa razón.
Tampoco se deduce el cierre o la obra por la falta de nombre, de `network` o de `check_date`.

### Agrupación en `stop_area` sin doble conteo

Se leen las relaciones `type=public_transport` con `public_transport=stop_area` y sus miembros
`stop`, `platform`, `station` y otros. Cada plataforma, parada y estación se cuenta una vez en
`por_tipo` y `por_sistema`, aunque comparta `stop_area` con otras. Para los lugares:

- cada relación `stop_area` con al menos un miembro reconocido forma un lugar;
- un elemento miembro de una sola `stop_area` cuenta en ese grupo;
- un elemento miembro de varias `stop_area` se asigna de forma determinista a la de menor
  identificador de relación, se cuenta una vez en `lugares` y se registra en
  `elementos_en_varios_stop_areas`; sus pertenencias extra son `duplicados_agrupados` y no
  crean lugar;
- un elemento sin `stop_area` es un lugar suelto;
- una `stop_area` que contiene a otra `stop_area` como miembro no la reconoce como elemento:
  cada una cuenta como grupo propio y no se propagan miembros.

Así `lugares = grupos_con_miembros + elementos_sueltos`, `elementos_en_stop_area +
elementos_sueltos = elementos`, y `plataformas_en_stop_area + plataformas_sueltas =
plataformas_totales`. `grupos_sin_miembros_reconocidos` son las relaciones que se quedan sin
elementos asignados, bien porque no tienen miembros reconocidos o porque todos se asignaron a
otra `stop_area` de menor id. `miembros_declarados` cuenta miembros distintos por relación; un
miembro con dos roles en la misma relación cuenta una vez como miembro y en cada uno de sus
roles en `miembros_por_rol`. Las plataformas siguen contadas por separado en todos los totales.

`lugares` no cuenta paradas físicas ni paradas abiertas o en servicio: es una cota de objetos
de OpenStreetMap agrupados. Dos plataformas sueltas que en la calle son la misma parada cuentan
como dos lugares; una `stop_area` con varias plataformas cuenta como uno; un elemento sin
`stop_area` cuenta como un lugar aunque comparta sitio con otro; y un lugar puede estar en obra,
cerrado, propuesto o sin confirmar. El estado de cada objeto va aparte, en `por_estado`, y
`lugares` no lo resume ni prueba apertura alguna.

## Resultados reales del corte

Totales: 12.431 objetos (1.533 estaciones, 6.097 plataformas, 4.801 paradas). Por estado:
3 en servicio, 100 en obra, 189 cerrados, 1 propuesto, 0 en conflicto y 12.138 sin confirmar.
La mayoría queda sin confirmar porque OpenStreetMap no etiqueta estado operativo; no se
atribuye servicio ni apertura sin etiqueta explícita.

| Sistema | Total | Estación | Plataforma | Parada | En obra | Cerrado | Sin confirmar |
|---|---:|---:|---:|---:|---:|---:|---:|
| `bus_estacion` | 1.034 | 1.034 | 0 | 0 | 32 | 0 | 999 |
| `bus_paradero` | 10.449 | 0 | 5.752 | 4.697 | 1 | 0 | 10.448 |
| `metro` | 180 | 43 | 81 | 56 | 48 | 0 | 131 |
| `tranvia` | 51 | 28 | 19 | 4 | 18 | 0 | 33 |
| `tren` | 298 | 292 | 6 | 0 | 0 | 187 | 111 |
| `cable` | 75 | 75 | 0 | 0 | 0 | 2 | 73 |
| `funicular` | 2 | 2 | 0 | 0 | 0 | 0 | 2 |
| `monorail` | 3 | 0 | 3 | 0 | 0 | 0 | 3 |
| `desconocido` | 329 | 49 | 236 | 44 | 1 | 0 | 328 |
| `mixto` | 10 | 10 | 0 | 0 | 0 | 0 | 10 |

`bus_estacion` incluye 3 objetos con `operational_status=open`, los únicos en servicio del
conjunto. `metro` con 43 estaciones coincide con el orden de magnitud del issue, pero incluye
objetos sin estado explícito; 48 objetos de metro tienen etiqueta de obra y 1 está propuesto.
`tranvia` incluye tren ligero; 18 objetos tienen etiqueta de obra.

Etiquetas más usadas como comprobación: `highway=bus_stop` 7.453 (el issue cita 7.429 con
Overpass el 1 de enero, que incluye duplicados y omisiones distintas), `amenity=bus_station`
1.034, `aerialway=station` 74, `railway=tram_stop` 12, `station=subway` 45,
`station=light_rail` 18, `public_transport=platform` 6.101,
`public_transport=stop_position` 2.925. La diferencia con el issue en paraderos de bus se
explica porque aquí se cuentan tanto `highway=bus_stop` como plataformas y posiciones de
parada de `public_transport` con `bus=yes`; ambos estilos de mapeo se cuentan por separado en
`por_tipo`.

Agrupación:

| Indicador | Valor |
|---|---:|
| Relaciones `stop_area` | 1.517 |
| Grupos con miembros | 1.506 |
| Grupos sin miembros reconocidos | 11 |
| Lugares (grupos + sueltos) | 10.268 |
| Elementos en algún `stop_area` | 3.669 |
| Elementos sueltos | 8.762 |
| Elementos en varios `stop_area` | 3 |
| Miembros declarados | 3.743 |
| Miembros reconocidos | 3.673 |
| Miembros no reconocidos | 70 |
| Duplicados agrupados | 4 |
| Plataformas totales | 6.097 |
| Plataformas en `stop_area` | 1.485 |
| Plataformas sueltas | 4.612 |
| Grupos mixtos (varios sistemas) | 4 |
| Grupos de 1 / 2 a 3 / 4 a 7 / 8 o más | 29 / 1.271 / 188 / 18 |

Los 70 miembros no reconocidos son 50 con rol distinto de parada, plataforma o estación, 17 con
rol `stop` pero sin etiquetas de parada, plataforma o estación en esta selección, y 3
relaciones no seleccionadas, 2 de ellas otras `stop_area` anidadas. Ninguna de las dos
`stop_area` contenedoras tiene más miembros reconocidos, así que ambas están entre los 11 grupos
sin miembros y la anidación no infla `lugares`. Los 11 grupos sin miembros no tienen ningún
miembro reconocido: en este corte la regla de menor id no vació ningún grupo. Los 3 elementos en
varios `stop_area` (uno en tres y dos en dos) generan los 4 duplicados agrupados y cuentan una
sola vez en `lugares`.

## Reproducir y probar

Las rutas del PBF y del intérprete con pyosmium son locales y se pasan por variables; el script
solo guarda el nombre del archivo (`archivo_origen`) y no contiene rutas absolutas. Todo lo
demás es relativo a la raíz del repositorio.

```sh
# En la Mac mini, primero: . ~/projects/quyca-tools/env.sh (Node 24). En otra máquina, Node 24.
PY="$HOME/projects/quyca-tools/venv/bin/python"        # Python 3.12 con pyosmium 4.4.0
PBF="$HOME/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf"
cd "$(git rev-parse --show-toplevel)"
"$PY" -B scripts/paraderos/osm_paraderos.py "$PBF" \
  scripts/paraderos/datos/paraderos-osm.json \
  --espera-sha256 053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f
"$PY" -B scripts/paraderos/pruebas_unitarias.py
PYTHON="$PY" node --test test/paraderos.test.mjs      # sin PYTHON usa python3 del sistema
```

La extracción tarda unos 20 segundos en el Mac mini. Solo cambian `fecha_extraccion` (reloj
real, sin opción para fijarla), `duracion_segundos` y, si se copia el archivo, `fecha_archivo`;
`contenido_sha256`, los campos de replicación y todos los conteos son estables. Las pruebas no
necesitan el PBF ni red: `pruebas_unitarias.py` usa objetos sintéticos, una cabecera falsa y un
doble de la lista de etiquetas que rechaza cualquier recorrido, y `test/paraderos.test.mjs`
revisa el agregado publicado, recalcula su hash canónico, comprueba que el extractor no recorre
las listas de etiquetas, ejecuta las pruebas de Python y verifica los errores de la CLI con un
archivo temporal falso. Si no hay `python3`, las partes de Python se omiten y las comprobaciones
del JSON siguen ejecutándose; si falta pyosmium, el último caso de la CLI acepta el error
explícito de paquete ausente.

Resultado: 21 de 21 casos Python en verde (20 sin PBF: clasificación, agregados, cabecera,
ayuda y lectura de etiquetas; 1 del archivo real) y 7 de 7 pruebas Node en verde.

Casos de fallo comprobados sin PBF: faltan argumentos (salida 2), carpeta de salida
inexistente, PBF inexistente, `--espera-sha256` con formato inválido o distinto, archivo que no
es un PBF (error al leer la cabecera) y falta de pyosmium (error explícito en `cargar_osmium`);
en todos los casos la CLI devuelve código distinto de cero y no escribe el archivo de salida.

## Convención de nombres y tildes

La prosa de este documento, los docstrings, los mensajes y los títulos de las pruebas llevan
las tildes del español. Las claves del JSON, los valores enumerados y los identificadores de
código (`estacion`, `tranvia`, `sin_confirmar`, `por_estado`, la etiqueta `filtro`, que se
compone con esos mismos nombres) van en minúsculas y sin tilde para que sean identificadores
estables y el hash de contenido no dependa de la ortografía. La clave de fuente es `fuente`.

## Limitaciones

- OpenStreetMap está incompleto y tiene duplicados, etiquetas erróneas y objetos sin sistema
  (`desconocido`, 329) o con etiquetas de dos sistemas (`mixto`, 10). No se corrigen ni se
  completan con otras fuentes.
- La ausencia de etiqueta de estado deja el objeto en `sin_confirmar`; 12.138 de 12.431
  objetos están así. No se puede afirmar que estén en servicio ni que hayan abierto.
- Las fechas declaradas no prueban apertura y pueden ser pasadas, futuras o texto libre; solo
  se cuenta su presencia.
- `lugares` (10.268) no es un conteo de paradas físicas ni de paradas abiertas: agrupa objetos
  de OpenStreetMap por `stop_area` y deja cada elemento sin grupo como lugar propio. No se
  fusionan duplicados ni se deduce servicio; para eso haría falta coordenadas, fuera del alcance
  de solo agregados.
- `tren` mezcla estaciones activas, históricas y cerradas según sus etiquetas; las 187
  cerradas pueden incluir estaciones sin servicio. `metro` y `tranvia` incluyen objetos en
  obra y propuestos sin inferir apertura.
- Un objeto con `railway=platform` sin `public_transport` no se selecciona (1 en este corte):
  la selección documentada solo toma `railway=platform` junto con `public_transport=platform`.
- No hay desglose por departamento ni por ciudad porque exigiría límites administrativos o
  coordenadas, fuera del alcance de solo agregados.
- El límite de 5 MB por archivo se cumple con holgura (el agregado pesa unos 7 KB). El PBF
  no se copia al repositorio.
