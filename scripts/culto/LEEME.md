# Lugares de culto: conteo nacional desde el PBF local

Conteo reproducible de lugares de culto de Colombia a partir de un archivo local de
OpenStreetMap, para el issue #172. Todo el proceso es offline y de solo lectura. La
salida contiene únicamente agregados nacionales; no publica nombres, coordenadas,
identificadores de OSM ni pares concretos de posibles duplicados.

## Fuentes

| Conjunto | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| OpenStreetMap, archivo local `co.osm.pbf` | https://www.openstreetmap.org | © OpenStreetMap contributors | `2026-12-30T21:21:26Z` en el encabezado del PBF (fecha de corte `2026-12-30`) | ODbL 1.0, licencia de OpenStreetMap indicada en el README y en `docs/ARQUITECTURA.md` del repositorio; no se consultó la red | © OpenStreetMap contributors, ODbL 1.0 |

El PBF de prueba local tiene 336.672.140 bytes y SHA-256 `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`. El script
calcula y guarda esas dos cifras en cada ejecución. La fecha de la fuente es la del
encabezado; `--fecha` solo se usa para fijar una fecha distinta de forma explícita.

## Qué se cuenta

Entra un objeto (nodo, vía o relación) si cumple una de estas condiciones explícitas:

- `amenity=place_of_worship`.
- `building` es uno de: `basilica`, `cathedral`, `chapel`, `church`, `convent`,
  `kingdom_hall`, `monastery`, `mosque`, `place_of_worship`, `prayer_room`, `religious`,
  `shrine`, `synagogue`, `temple`.

Cada objeto se cuenta una sola vez. `porInclusion` separa los que solo tienen
`amenity`, los que solo tienen un edificio explícito de culto y los que tienen ambos.
Los valores de las etiquetas se pasan a minúsculas y se recortan espacios; no se
fusionan variantes ni se traducen. `building=no` se trata como edificio ausente.

La religión sale solo de `religion` y la denominación solo de `denomination`. Nunca se
deducen de `name` ni de `building`. El texto de `name` no se guarda ni se publica: solo
se comprueba si la etiqueta existe y no está vacía para contar los que faltan. Tampoco
se consultan ni copian teléfono, correo, web, operador, propietario ni `contact:*`.

## Categorías fijas y `otros`

En el informe, los valores de `religion`, `denomination` y `building` no se publican tal
cual: aparecen solo como **categorías fijas**, declaradas en `contar.py` y listadas en
`categorias.fijas` del propio JSON. Son los valores documentados de OSM para cada etiqueta
y algunas variantes genéricas en español de una sola palabra (`catolica`, `católica`,
`cristiana`, `protestante`, `gruta`, ...). No se interpretan ni se fusionan: `catolica` y
`christian` son categorías distintas.

Cualquier otro valor (texto libre, nombres de organizaciones, valores compuestos con
comas o espacios, erratas no incluidas) se agrupa en `otros`, sin publicar su texto, porque
una etiqueta libre puede contener un nombre propio. `categorias.otros` informa cuántos
objetos y cuántos valores distintos agrupa cada campo, de modo que la pérdida de detalle
es visible sin exponer nada. Lo mismo se aplica a las claves compuestas de
`porReligionYDenominacion` y a `objetosEnGruposPorReligion`.

Las pruebas comprueban que toda categoría publicada es una sola palabra en minúsculas
(con guiones bajos) incluida en `categorias.fijas` o bien `otros`.

## Información faltante

`faltantes` cuenta objetos sin `religion`, sin `denomination`, sin `building`, sin
`name`, sin religión ni denominación, sin religión ni edificio, sin ninguno de los tres
datos, lugares con `amenity=place_of_worship` sin edificio y lugares con
`amenity=place_of_worship` cuyo `building` existe pero no es un tipo explícito de culto
(por ejemplo `yes`, `house` o `school`).

## Posibles duplicados

Se marcan pares posibles, sin publicarlos, cuando se cumple alguna de estas dos
condiciones:

- Los puntos representativos están a 50 m o menos.
- El punto representativo de un objeto cae dentro del polígono de otro.

Después se aplican las **reglas de exclusión** (`reglasExclusion`), que no son
"conflictos": un par queda fuera cuando los dos objetos tienen `religion` explícita y
distinta, o los dos tienen `denomination` explícita y distinta. Si uno de los dos no
tiene la etiqueta, el par sigue siendo candidato. Las reglas comparan los valores tal
como están, no las categorías publicadas. `paresExcluidos` cuenta cuántos pares cercanos
o contenidos dejó fuera cada regla (un par puede cumplir las dos).

El punto representativo de un polígono es su **centroide**, calculado con la fórmula del
área (shoelace) **recentrada en el primer punto del anillo**. Sin ese recentrado, con
coordenadas de Colombia los productos `x*y` valen cientos y en un polígono de 5 m se
cancelan hasta `1e-8`: el centroide salta decenas o cientos de metros, más que el umbral
de 50 m. Recentrado, el error queda por debajo del milímetro, también en polígonos de
5 y 10 m.

En relaciones multipolígono cada vía miembro cerrada es un anillo: el rol `inner` es un
**hueco** y cualquier otro rol (`outer` o vacío) un anillo exterior. Los huecos restan
en el centroide y excluyen la contención: un punto dentro de un hueco no está contenido
en el polígono. Las pruebas lo cubren con un multipolígono en forma de L.

Con los pares aceptados se arman componentes conexas. La salida solo informa cuántos
pares hay, cuántos grupos y objetos participan, el tamaño de los grupos, el tipo de
objeto de cada par, el criterio (centroide, contención o ambos) y la religión (como
categoría fija) de los objetos agrupados. No se guardan identificadores, coordenadas ni
listas de pares en el JSON. Es una lista de candidatos para revisión: dos lugares
distintos vecinos de la misma religión también pueden quedar juntos.

## Uso

```sh
python scripts/culto/contar.py RUTA/co.osm.pbf --salida scripts/culto/informe.json
node --test test/culto.test.mjs
```

`contar.py` necesita pyosmium. Para no cargar el país en memoria hace hasta tres
pasadas en streaming: la primera recolecta los objetos de culto y las referencias de
nodos necesarias, la segunda recoge solo las ubicaciones de esos nodos y las vías
miembro de relaciones, y la tercera completa los nodos de esas vías si hace falta. No
usa Overpass ni ningún servicio en línea. `--fecha AAAA-MM-DD` permite fijar la fecha
del documento; sin él se usa la fecha del encabezado del archivo.

Las pruebas usan solo `scripts/culto/ejemplo.osm`, un archivo sintético pequeño, y no
necesitan el PBF de Colombia. Las que ejecutan `contar.py` buscan un Python con
pyosmium en `CULTO_PYTHON`, `QUYCA_PYTHON`, el entorno local del proyecto o `python3`;
si ninguno lo tiene, esas pruebas se saltan con aviso. Las que verifican el informe
publicado (`informe.json` y este LEEME) usan solo Node: comprueban metadatos, hash y
tamaño declarados, la coherencia interna de los agregados, las categorías fijas y que el
LEEME reproduce las cifras del JSON. Con `CULTO_PBF=RUTA/co.osm.pbf` comprueban además,
sin pyosmium, que el hash y el tamaño del archivo real coinciden con el informe.

## Resultado del PBF local

Ejecución sobre el PBF local del 30 de diciembre de 2026 (archivo `co.osm.pbf`):

| Medida | Valor |
|---|---:|
| Objetos de culto | 6648 |
| Nodos / vías / relaciones | 2276 / 4297 / 75 |
| Solo `amenity=place_of_worship` | 4761 |
| Solo `building` explícito de culto | 1012 |
| Ambos | 875 |
| Con `amenity=place_of_worship` | 5636 |
| Sin geometría | 0 |
| Relaciones con huecos (rol `inner`) | 24 |
| Relaciones con vía abierta sin coser | 46 |
| Relaciones con subrelación no resuelta | 0 |
| Sin `religion` | 1874 |
| Sin `denomination` | 3529 |
| Sin `building` | 2666 |
| Sin `name` | 1302 |
| Sin religion ni denominación | 1817 |
| Sin religion ni edificio | 660 |
| Sin religion, denominación ni edificio | 645 |
| `amenity=place_of_worship` sin edificio | 2666 |
| `amenity=place_of_worship` con edificio no específico | 2095 |
| Objetos en `otros` (religión / denominación / edificio) | 9 / 42 / 4 |

De las 75 relaciones, 24 tienen huecos (33 anillos interiores en total) y 47 no tienen
ningún anillo exterior cerrado. De esas 47, 46 tienen vías abiertas y una no.
En las 47, el punto representativo es el promedio de sus puntos,
no un centroide exacto, y no sirven para la contención. Ninguna relación anida otra.

Religión explícita (categorías fijas, sin interpretarlas): `christian` 4722, `muslim` 6, `catolica` 5, `jewish` 5, `hindu` 4, `none` 4, `shinto` 3, `bahai` 2, `buddhist` 2, `caodaism` 2, `católica` 2, `spiritualist` 2, `taoist` 2, `evangelica` 1, `multifaith` 1, `no` 1, `sikh` 1; en `otros` quedan 9 objetos con 9 valores distintos (variantes con erratas, valores compuestos o texto libre).

Denominación explícita (categorías fijas): `catholic` 1914, `roman_catholic` 506, `pentecostal` 174, `evangelical` 118, `jehovahs_witness` 112, `protestant` 62, `mormon` 53, `seventh_day_adventist` 38, `quaker` 23, `baptist` 19, `christian` 17, `cristiana` 8, `sunni` 5, `adventist` 4, `anglican` 4, `presbyterian` 4, `mennonite` 3, `cristiano` 2, `greek_orthodox` 2, `protestante` 2, `vaishnavism` 2, `catolica` 1, `católico` 1, `lutheran` 1, `nondenominational` 1, `reformed` 1; en `otros` quedan 42 objetos con 31 valores distintos.

Edificios explícitos (categorías fijas): `yes` 2042, `church` 1435, `chapel` 286, `temple` 64, `cathedral` 60, `house` 29, `religious` 28, `gruta` 5, `monastery` 5, `shrine` 4, `residential` 3, `basilica` 2, `construction` 2, `ruins` 2, `terrace` 2, `apartments` 1, `convent` 1, `garage` 1, `hut` 1, `iglesia` 1, `mosque` 1, `place_of_worship` 1, `roof` 1, `school` 1; en `otros` quedan 4 objetos con 4 valores distintos. `building=synagogue` no aparece como valor en este PBF.

Posibles duplicados: 917 pares en 534 grupos, con 1208 objetos en esos grupos. Los grupos más grandes son dos de 14 objetos; 460 grupos son de 2. Por religión (categoría fija) hay 691 objetos `christian`, 512 sin `religion`, 2 `none` y 1 cada uno en `bahai`, `jewish` y `otros`.
Por tipo de par: `via-via` 406, `nodo-via` 350, `nodo-nodo` 118, `relacion-via` 34, `nodo-relacion` 6, `relacion-relacion` 3.
Por criterio: centroide 913, contención 376, ambos 372.
Pares excluidos por las reglas: 36 (`religion` explícita distinta 4, `denomination` explícita distinta 34).

La salida completa, con licencia, atribución, fecha, hash y las listas de categorías
fijas, está en `scripts/culto/informe.json`.

## Limitaciones

- Este PBF tiene fecha de corte 2026-12-30 y el issue cita conteos de Overpass del
  1 de enero de 2027. Las cifras no tienen que coincidir: el conteo local da 5636
  objetos con `amenity=place_of_worship` frente a los 5586 del issue, y 4722 con
  `religion=christian` frente a 4638. Se informa lo que hay en el archivo local, sin
  ajustar a la cifra publicada.
- Se cuenta todo el extracto `co.osm.pbf`; no se filtra con el polígono de Colombia,
  así que puede incluir fragmentos de frontera si el extracto los trae.
- Los objetos solo con `building` explícito de culto entran aunque no tengan
  `amenity=place_of_worship`; son 1012 y pueden incluir edificios sin uso religioso
  actual o etiquetas poco específicas. `building=temple` también puede ser un templo no
  religioso, pero la etiqueta es explícita y se cuenta como tal.
- Las categorías fijas no se interpretan ni se fusionan: `catolica`, `católica` y
  `christian` se cuentan por separado, y una variante no incluida en la lista cae en
  `otros` aunque sea genérica. Ampliar la lista es un cambio explícito del script, no
  una inferencia.
- 47 de las 75 relaciones no tienen anillo exterior cerrado. De ellas, 46 incluyen
  vías abiertas. Su punto representativo es el promedio
  de los puntos de sus vías, menos preciso que un centroide, y no participan en la
  contención. Ninguna relación anida otra relación en este PBF; si la anidara, no se
  resolvería y `geometria.relacionesConMiembroRelacion` lo contaría.
- Los posibles duplicados son heurísticos y no se revisan a mano. Publicar solo
  agregados impide dar una lista de candidatos con identificadores, conforme a la
  regla de privacidad de esta tarea. Dos lugares distintos a menos de 50 m con la misma
  religión, o sin religión, pueden aparecer como par posible.
- El umbral de 50 m y la rejilla de 0,001 grados son fijos; no se prueba ninguna otra
  distancia.
- No hay desglose por municipio ni por departamento: el encargo pide solo agregados
  nacionales.
