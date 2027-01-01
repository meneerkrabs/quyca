# Estaciones históricas gjy9-tpph y vínculo local con OpenStreetMap

## Alcance

Este trabajo corresponde al alcance parcial de #177 sobre la lista histórica de precios por estación `gjy9-tpph`. No modifica `data/`, no crea una capa publicada ni afirma que una estación siga operando. Todos los candidatos de vínculo quedan en estado `por confirmar` y solo en memoria; los precios son promedios históricos de 2022, no tarifas actuales.

Scripts en `scripts/estaciones/`: `pri_historico.mjs` (consulta agregada del PRI), `osm_estaciones.py` (extracto OSM), `coincidencia.mjs` (validaciones y vínculo en memoria) y `vincular.mjs` (CLI que escribe solo el informe agregado). Pruebas en `test/estaciones.test.mjs`.

## Fuentes y licencias

| Conjunto | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| Precios por estación `gjy9-tpph`, título «precio mes combustible» | https://www.datos.gov.co/d/gjy9-tpph | Ministerio de Minas y Energía - MinEnergía | Consulta 2027-01-01; datos de 2022-02 | CC BY-SA 4.0, comprobada a mano en la página del conjunto (`licenseId` `CC_40_BY_SA`) | Ministerio de Minas y Energía - MinEnergía, datos.gov.co, conjunto gjy9-tpph |
| Extracto local OpenStreetMap `co.osm.pbf` | https://www.openstreetmap.org/copyright | © OpenStreetMap contributors | Archivo del 2026-12-31; extracción 2027-01-01 | ODbL 1.0 | © OpenStreetMap contributors |

Comprobación manual de la licencia: el 2027-01-01 se abrió la página pública del conjunto y se buscó solo la cadena de licencia y la atribución institucional (`licenseId` `CC_40_BY_SA`; «Ministerio de Minas y Energía - MinEnergía, Bogotá D.C.»). Los scripts no consultan la API de metadatos (`/api/views/`) porque incluye nombre y correo de la persona responsable del conjunto, y no descargan filas crudas ni columnas de contacto. La comprobación quedó registrada en `FUENTE_PRI.licencia_comprobada_a_mano`; si la fuente cambia de licencia hay que repetirla a mano. El vínculo exige las licencias y las fuentes exactas (`validarFuentes`) y falla si el PRI no declara `CC BY-SA 4.0` o el extracto no declara `ODbL 1.0`.

Separación: el PRI (CC BY-SA 4.0) va en `estaciones-pri.json` y el extracto OSM (ODbL 1.0) en `estaciones-osm.json`. La comparación se hace en memoria y no se escribe ningún archivo de candidatos ni base fusionada. El único archivo que produce el vínculo es `informe-cobertura.json`, con conteos agregados, sumas de comprobación y la tabla de fuentes, sin nombres ni direcciones de estaciones.

## Consulta acotada por agregación

`pri_historico.mjs` hace un solo GET al endpoint de datos de Socrata con SoQL agregado:

- `$select`: `departamento, codigo_departamento, municipio, codigo_municipio, nombre_comercial, bandera, direccion, producto, periodo, mes, count(*), min(precio), max(precio), avg(precio)`.
- `$where`: `periodo <= 2022`; `$group` por esos mismos campos de estación más producto, periodo y mes; `$order` total sobre todos esos campos agrupados (el mismo conjunto que `$group`, en orden fijo) para que la respuesta y su hash no dependan del orden de la fuente; `$limit` 20000.
- Falla si la respuesta trae 20000 filas (página llena, posible truncado), si trae cero, si no es una lista JSON o si el estado HTTP no es 2xx (`respuesta.ok` y estado entre 200 y 299; por ejemplo 201 se acepta y 300 o 503 se rechazan).
- Registra `respuesta.sha256`, bytes y número de filas de la respuesta tal como la sirvió la fuente.
- Valida cada fila: `codigo_departamento` de dos dígitos, `codigo_municipio` de cinco que empieza por el del departamento (DIVIPOLA), periodo no posterior a 2022, mes de 1 a 12, precios numéricos.

Resultado de la consulta del 2027-01-01: 940 registros agregados que suman 1368 filas originales, 376 estaciones, periodo único 2022-02, solo `BOGOTA D.C.` (11) y municipio `11001`, siete productos y diez banderas históricas (MOBIL 248 registros, TERPEL 214, TEXACO 154, BIOMAX 137, PETROBRAS 105, ESSO 29, PETROMIL 23, OCTANO 14, PUMA 12, ZEUSS 4).

La clave de estación (`claveEstacion`) es `nombre_comercial|direccion|codigo_municipio`. La bandera no entra en la clave porque las marcas cambian de dueño y llevan su fecha; se guarda como `banderas_historicas`. La misma función se usa en el PRI y en el agrupamiento del vínculo, y el agrupamiento falla si una clave no corresponde a sus campos.

## Extracción local de OpenStreetMap

`osm_estaciones.py` lee el PBF local en modo de solo lectura, en dos pasadas (relaciones; luego nodos y vías con coordenadas), y filtra explícitamente `amenity=fuel`. Solo conserva `name`, `alt_name`, `brand`, `operator` y la dirección estructurada; omite teléfonos, correos, sitios web y demás contacto. Las relaciones de combustible se resuelven con un centroide aproximado de sus miembros.

El límite de Bogotá se reconstruye desde la relación OSM 12893646 (`Bogotá, Distrito Capital`), localizada por identificador y no por nombre. El script falla, sin omisiones, si:

- falta `osmium` o `shapely` (antes de escanear el PBF);
- la relación no está en el extracto, no es `boundary=administrative`, no se llama Bogotá o su `wikidata` no es exactamente `Q2841` (si falta o tiene otro valor, falla);
- la relación tiene sub-relaciones, roles no soportados, ninguna vía `outer`, o miembros `inner`: los anillos interiores se rechazan de forma explícita y no se reconstruyen;
- alguna vía `outer` no tiene al menos dos nodos con coordenadas, las vías no forman un polígono cerrado o el polígono no es válido;
- la geometría del límite no es Polygon o MultiPolygon, o alguno de sus polígonos trae anillos interiores (huecos): los huecos se rechazan explícitamente también en Python y en el vínculo de Node;
- el área queda fuera de 1000 a 2500 km² (Bogotá D.C. mide unos 1587 km²) o el nodo `admin_centre` queda fuera del polígono.

Cada estación se valida: `tipo` `node`, `way` o `relation`, identificador entero positivo, coordenadas finas dentro de Colombia (solo una relación puede no tener geometría) y etiquetas en objeto.

Resultado de la extracción (58 s): 4353 estaciones, 662 nodos, 3636 vías y 55 relaciones, todas con geometría; 1771 sin nombre y 492 sin nombre, marca ni operador. Límite: 128 vías `outer`, 3200 vértices tras la simplificación, 1638 km², centro administrativo dentro. Dentro del límite hay 426 estaciones OSM, contadas en Python y recountadas en Node con el mismo polígono; el vínculo falla si los dos conteos difieren. Las estaciones de salida se ordenan de forma total por tipo (`node`, `way`, `relation`) y después por identificador; los puntos de las relaciones de combustible también se ordenan antes de promediar su centroide.

## Vínculo textual y resultado

El vínculo compara nombres normalizados, marcas históricas y números de dirección, sin usar coordenadas de la fuente PRI porque no las trae. Solo admite estaciones históricas con `codigo_municipio` `11001` (Bogotá D.C.): si aparece una estación de otro municipio, falla y no busca ni devuelve coincidencias de ese registro. También exige el límite de la relación 12893646 con `wikidata` exactamente `Q2841` y sin anillos interiores. La confianza relativa es una heurística, no una probabilidad calibrada. Cada par candidato incluye evidencia, advertencias y `estado_confirmacion: por confirmar`, y queda en memoria: `vincularEstaciones()` lo devuelve y la CLI no lo escribe.

| Indicador | Valor |
|---|---:|
| Estaciones históricas PRI | 376 |
| Estaciones OSM dentro del límite de Bogotá | 426 |
| Estaciones con al menos un candidato | 213 |
| Cobertura sobre PRI | 56,6 % |
| Estaciones sin candidato textual | 163 |
| Estaciones ambiguas con más de un candidato | 108 |
| Pares candidatos totales (solo en memoria) | 440 |
| Máximo de candidatos por estación histórica | 6 |
| Mejor candidato con confianza relativa alta | 3 |
| Mejor candidato con confianza relativa media | 21 |
| Mejor candidato con confianza relativa baja | 189 |
| Estaciones con mejor candidato de confianza media o alta | 24 (6,4 %) |

## Incertidumbre y limitaciones

- La fuente gjy9-tpph consultada solo devolvió 376 estaciones de Bogotá D.C. para 2022-02. No se puede afirmar cobertura nacional ni historia anterior con esta respuesta.
- La fuente no trae coordenadas; el vínculo es textual y puede fallar con nombres genéricos, direcciones ausentes o marcas que cambiaron de dueño.
- La confianza alta o media solo cubre 24 estaciones (6,4 %); el resto de los candidatos son indicios débiles que requieren revisión humana.
- Hay 108 estaciones con varios candidatos, en parte por objetos OSM duplicados o por nombres de marca sin nombre comercial distintivo.
- El límite de Bogotá depende de la relación OSM y de la simplificación del polígono; puede omitir estaciones rurales o de borde.
- Ningún candidato confirma apertura actual ni precio actual. Los precios incluidos son históricos de 2022-02.
- La página llena de 20000 filas y la respuesta vacía se prueban con un `fetch` falso en la prueba unitaria; el conjunto real solo tiene 1368 filas y no alcanza ese límite.
- Los archivos temporales del recorrido viven solo en `$TMPDIR/estaciones` del equipo que ejecuta; no se copia nada al repositorio.

## Reproducción

Requisitos: Node 24 o superior y Python 3 con `osmium` y `shapely` (`python3 -m pip install osmium shapely`). En el Mac mini: `~/projects/quyca-tools/venv/bin/python` y el PBF `~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf`. La CLI no tiene rutas fijas: cada script recibe las suyas y responde a `--ayuda` (Node) o `-h` (Python).

```sh
. ~/projects/quyca-tools/env.sh
cd <carpeta-de-trabajo>
mkdir -p "$TMPDIR/estaciones"
node scripts/estaciones/pri_historico.mjs "$TMPDIR/estaciones/estaciones-pri.json"
~/projects/quyca-tools/venv/bin/python -B scripts/estaciones/osm_estaciones.py \
  ~/projects/colombia-3d/analyse/steekproef-terrein/co.osm.pbf \
  "$TMPDIR/estaciones/estaciones-osm.json" \
  --espera-sha256 053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f
node scripts/estaciones/vincular.mjs \
  "$TMPDIR/estaciones/estaciones-pri.json" \
  "$TMPDIR/estaciones/estaciones-osm.json" \
  "$TMPDIR/estaciones/informe-cobertura.json"
node --test test/estaciones.test.mjs
```

Sumas de comprobación del recorrido del 2027-01-01:

| Elemento | Bytes | sha256 |
|---|---:|---|
| `co.osm.pbf` (archivo de 2026-12-31) | 336.672.140 | `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f` |
| Respuesta del PRI (940 filas, `respuesta.sha256`) | 357.833 | `9f58d2bd0c08e891c309a490c80b6a568779655b9100360ffafd6c44e8e4d59a` |
| Contenido de `estaciones-osm.json` (`contenido_sha256`, igual en dos ejecuciones) | 754.554 | `e22483acfa42b3fa2031a4a850b5e4828848b122c6a28ab8b2c9c13f5e6b583e` |

`estaciones-pri.json`, `estaciones-osm.json` e `informe-cobertura.json` cambian de hash entre ejecuciones por `fecha_consulta`, `fecha_extraccion` y `segundos`. Lo reproducible es el hash de la respuesta del PRI (los datos tal como los sirvió la fuente, con `$order` total sobre los campos agrupados) y `contenido_sha256` del extracto OSM, que excluye fecha, duración y la fecha de archivo derivada del mtime del PBF (`fecha_archivo`) y ordena las estaciones de forma total por tipo e identificador antes de hashear; `--espera-sha256` comprueba el PBF antes de escanear. Herramientas del recorrido: Python 3.12.12, osmium 4.4.0, shapely 2.2.0.

## Pruebas

`node --test test/estaciones.test.mjs`: 20 de 20 en verde. Cubren la consulta agregada y su URL sin campos personales, el orden total de la consulta, los estados 2xx (201 acepta; 300 y 503 rechazan), la licencia y la fuente exactas con comprobación manual declarada, el rechazo de periodos posteriores a 2022, los códigos DIVIPOLA, la clave de estación sin bandera, el hash y los errores de la respuesta, la página llena de 20000 filas y la respuesta vacía, la normalización, el punto en polígono, el área del límite, la relación 12893646 con anillos cerrados, `wikidata` exacto `Q2841`, rechazo de anillos interiores en Node y área plausible, las licencias y fuentes exactas de ambas fuentes, el rechazo de estaciones PRI de códigos de municipio distintos de 11001, los identificadores y coordenadas OSM, el vínculo con ambigüedad, la ausencia de candidatos inventados y la CLI que escribe solo el informe agregado. La prueba 20 ejecuta 17 casos `unittest` de Python sobre las validaciones del límite, los miembros y etiquetas de la relación, el rechazo explícito de miembros `inner` y geometrías con huecos, el `wikidata` exacto, las estaciones, el orden total de estaciones, el hash de contenido que ignora fecha, duración y mtime, y el fallo sin shapely (con Python sin shapely se omite solo ese caso).

Comprobaciones de fallo ejecutadas con los scripts reales (todas con código de salida 1 o 2 y sin archivo de salida):

- Python: `--espera-sha256` distinto; `shapely` bloqueado; intérprete del sistema sin `osmium`; `--relacion-bogota 1`; PBF o carpeta de salida inexistentes.
- Node: relación 12893645 en el límite; límite ausente; anillo abierto; conteo dentro de Bogotá alterado a 425; licencia OSM declarada como CC BY-SA 4.0; estación con identificador 0; CLI sin argumentos.
