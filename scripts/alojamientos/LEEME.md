# Alojamientos: Registro Nacional de Turismo y OpenStreetMap

Empareja los establecimientos de alojamiento turístico del Registro Nacional de
Turismo (RNT) con los alojamientos de OpenStreetMap. El objetivo es el issue 176:
ubicar cada hotel, hostal, posada o glamping en un objeto del mapa con un grado de
confianza, dejar fuera las viviendas turísticas y enviar a la lista del municipio
todo lo que no tenga una ubicación confiable.

## Fuentes

| Conjunto | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| Registro Nacional de Turismo, recurso `thwd-ivmp` | https://www.datos.gov.co/d/thwd-ivmp | Ministerio de Comercio, Industria y Turismo (MinCIT), Bogotá D.C. | 23 de diciembre de 2026 (`rowsUpdatedAt` de la API de metadatos, consultada el 1 de enero de 2027) | CC BY-SA 4.0 (`licenseId` `CC_40_BY_SA` y enlace a creativecommons.org/licenses/by-sa/4.0/legalcode) | Registro Nacional de Turismo, MinCIT, CC BY-SA 4.0 |
| OpenStreetMap, archivo local `.osm.pbf` de Colombia | https://www.openstreetmap.org | © OpenStreetMap contributors | la del encabezado del archivo; si no la trae, se indica con `--fecha` | ODbL 1.0 (licencia declarada en la salida y en el README del repositorio) | © OpenStreetMap contributors, ODbL 1.0 |

La API de metadatos del recurso (`https://www.datos.gov.co/api/views/thwd-ivmp.json`)
se consultó una sola vez, en la ronda anterior, para conocer nombres y tipos de columna
y la licencia. No se descargó una vista previa ni filas de muestra para elegir columnas.
La ronda de reparación (fincas, claves de compatibilidad y separación de identificadores)
trabajó sin red: todas las pruebas usan filas y objetos sintéticos.

## Privacidad y consulta segura

La privacidad se garantiza eligiendo los campos, nunca filtrando nombres:

- Decisión de Sander (1 de enero de 2027, issue 176): los nombres se usan tal como
  aparecen en la fuente, también cuando son nombres de personas. No hay filtro de
  privacidad para nombres ni detección de nombres de persona. Otros campos solo se
  cargan si el juego los usa.
- Por eso `normalizar.mjs` y `emparejar.mjs` no marcan ni descartan nombres. La
  heurística anterior (`pareceNombrePersonal`, campo `revisarNombre`) se retiró: una
  heurística sobre el nombre no sustituye la selección de columnas.
- El recurso tiene 24 columnas. Solo se piden las 15 columnas no personales que sirven
  para identificar el establecimiento y su lugar: `codigo_rnt`, `cod_dpto`,
  `departamento`, `cod_mun`, `municipio`, `estado_rnt`, `tipo_rnt`,
  `razon_social_establecimiento`, `categoria`, `sub_categoria`,
  `direcci_n_comercial_establecimiento`, `habitaciones`, `camas`, `ano`, `periodo`.
- Nunca se piden, ni siquiera de forma temporal: `nit`, `digito_verificaci_n`,
  `n_m_tel_fono`, `num_celular`, `correo_establecimiento`, `correo_prestador`, ni
  ninguna columna con el nombre del prestador, propietario, titular o representante.
  Tampoco se usan `c_mara_de_comercio`, `tipo_prestador` ni `num_emp1`.
- `scripts/alojamientos/rnt.mjs` arma la consulta con `$select` fijo desde la lista
  blanca, `$where` con la categoría de alojamiento, el estado activo y las
  subcategorías admitidas, `$order=:id` para paginar sin saltos, `$limit` y `$offset`
  acotados. Antes de pedir cada página, `verificarConsulta` revisa la URL completa:
  toda columna de `$select` debe estar en la lista blanca y la URL no puede mencionar
  ninguna columna personal ni palabras de contacto o de propietario (también dentro de
  otro nombre de columna, como `razon_social_prestador`). Si la respuesta trae una
  columna distinta de las permitidas, la descarga se detiene con error.
- `razon_social_establecimiento` es el nombre comercial del establecimiento y se
  conserva tal como viene. El registro no trae coordenadas.
- OpenStreetMap se lee en solo lectura del archivo local y solo se copian estas
  etiquetas: `name`, `tourism`, `addr:street`, `addr:housenumber`, `addr:city`,
  `building` y `rooms`. No se copian teléfono, correo, sitio web, operador,
  propietario ni `contact:*`.

Las pruebas no consultan la red. La única consulta real fue la de verificación de la
ronda anterior (Quindío, 15 columnas permitidas, límite pequeño).

## Exclusión de viviendas turísticas

Las viviendas turísticas quedan fuera porque suelen ser la casa de alguien:

- RNT: se consulta `categoria like 'ESTABLECIMIENTOS DE ALOJAMIENTO%'` y las
  subcategorías `HOTEL`, `HOSTAL`, `APARTAHOTEL`, `GLAMPING`, `CENTRO VACACIONAL`,
  `CAMPAMENTO`, `ALBERGUE`, `REFUGIO` y `FINCA TURISTICA (ALOJAMIENTO RURAL)`.
  La categoría `VIVIENDAS TURISTICAS` queda fuera. Además, `esVivienda` descarta en el
  cliente cualquier fila con "VIVIENDA" en la categoría, una subcategoría de vivienda
  (`APARTAMENTO TURISTICO`, `CASA TURISTICA`, `OTRO TIPO DE VIVIENDA TURISTICA` o
  cualquier otra que diga "vivienda") o `tipo_rnt = INMUEBLE`. Las comparaciones usan
  la clave normalizada (`claveSubCategoria`), así que tildes, paréntesis, espacios
  dobles y la doble codificación de la fuente no esconden una vivienda.
- La finca turística (alojamiento rural) es un establecimiento registrado, no una
  vivienda. En la versión anterior figuraba en las dos listas y `esVivienda` la
  descartaba; ahora `SUBCATEGORIAS` y `SUBCATEGORIAS_VIVIENDA` son disjuntos y una
  prueba lo exige. Una finca registrada bajo `VIVIENDAS TURISTICAS` sigue fuera.
- Solo entran a la lista los registros de una subcategoría admitida
  (`esSubCategoriaAdmitida`); los demás se cuentan en `noAdmitidas`. Lo aplica
  `descargarRnt` y también `emparejar`: un documento dado directamente como JSON (por
  ejemplo, un archivo ya publicado) pasa por el mismo filtro de viviendas y de
  subcategoría admitida, y `informe.json` lleva ambos conteos.
- OpenStreetMap: se excluye `tourism=apartment` (vivienda) y `tourism=motel`
  (los moteles van en el issue 93). Se conservan `hotel`, `hostel`, `guest_house`,
  `camp_site`, `chalet`, `alpine_hut` y `wilderness_hut`; `chalet` es una cabaña o
  casa de alquiler turístico, no la vivienda de alguien, y equivale a la finca o
  cabaña del registro.

## Emparejamiento y confianza

Textos (`normalizar.mjs`): se reparan textos con doble codificación UTF-8 (el
recurso guarda, por ejemplo, `TURÃ` seguido del byte 0x8D y `STICO`, o `SOLEDÃ‰N`),
se quitan tildes y puntuación, se pasan a mayúsculas y se separan palabras. El
núcleo del nombre quita palabras genéricas (hotel, hostal, posada, casa, finca,
cabaña, etc.), conectores y sufijos legales (SA, SAS, LTDA).

Subcategorías: la clave de una subcategoría es siempre `normalizar()` aplicado al
texto (`claveSubCategoria`), tanto para la lista blanca, la de viviendas, la tabla
`COMPATIBILIDAD` y el registro que llega. En la versión anterior la tabla usaba la
clave escrita a mano (`FINCA TURISTICA (ALOJAMIENTO RURAL)`) y la búsqueda usaba la
clave normalizada (`FINCA TURISTICA ALOJAMIENTO RURAL`): ninguna finca encontraba
su tipo, quedaba con tipo incompatible y nunca alcanzaba la unión. Ahora las claves
de `COMPATIBILIDAD` se generan con `claveSubCategoria` y una prueba recorre las nueve
subcategorías con cada tipo compatible y con uno incompatible.

Municipios: se comparan normalizados, con alias para variantes oficiales frecuentes
(Bogotá D.C. a BOGOTA, Cartagena de Indias a CARTAGENA, Santiago de Cali a CALI,
San Juan de Pasto a PASTO, etc.). El municipio del registro es el de la fuente; el
de OpenStreetMap sale de los polígonos `boundary=administrative`, `admin_level=6`
dentro del polígono `admin_level=2` de Colombia, con shapely. Si un objeto de OSM
no cae en ningún municipio, no es candidato y se cuenta en `osmSinMunicipio`.

Direcciones: se separa tipo de vía (CL, CR, AV, DG, TV, CQ, KM, etc.) y números.
Coincidencia de vía, número principal y número secundario: 0,95. Mismo número
principal y secundario distinto: 0,5. Mismo tipo de vía y número principal
distinto: 0,15. Kilómetro igual: 0,95. Sin números comparables: no suma.

Puntaje de nombre: igual normalizado 1,0; núcleo igual 0,85; un núcleo contiene al
otro como palabras con uno o dos términos extra, 0,75 o 0,65; Jaccard 0,6 o 0,45;
sin palabras distintivas en común, 0.

Confianza del par, solo si el municipio coincide y el puntaje de nombre es mayor
que cero:

- Con dirección comparable: 0,60 nombre + 0,30 dirección + 0,10 tipo.
- Sin dirección comparable: 0,78 nombre + 0,22 tipo.

Topes: tipo incompatible entre subcategoría y `tourism` deja la confianza en 0,65
o menos. Dirección comparable con puntaje menor que 0,3 también deja la confianza
en 0,65 o menos. Así un nombre igual con dirección contradictoria o con otro tipo
de alojamiento no produce unión.

Decisiones:

- Unión: un único candidato con confianza mayor o igual que 0,72, o el mejor
  cuando la diferencia con el segundo es de al menos 0,1. En memoria, la unión guarda
  el identificador de OSM (`n`, `w` o `r`), la confianza y el método.
- Empate: dos o más candidatos fuertes sin diferencia suficiente. El registro
  queda en la lista del municipio, con `motivo: "empate"` y, en memoria, los
  identificadores en `ambiguos`, sin puerta ni coordenadas.
- Baja confianza o tipo incompatible: el registro queda en la lista del municipio
  con el mejor candidato como referencia (`candidato`, en memoria) y sin coordenadas.
- Sin candidato: queda en la lista del municipio con `motivo: "sin_candidato"`.
- Duplicados de OSM: objetos con el mismo nombre normalizado, mismo municipio y a
  menos de 60 m se funden en uno (se prefiere vía o relación con edificio y
  habitaciones). El representante anota los demás en `duplicados`.

## Licencias y archivos

Las dos fuentes no se mezclan. El enlace entre un registro del RNT y un objeto de
OSM se calcula en memoria (`emparejar`) y no se escribe en ningún archivo:

- RNT (CC BY-SA 4.0): `rnt/<codDpto>-<departamento>.json`, con `bron`, `licentie`,
  `licencia`, `autor`, `fecha`, `atribucion` y `alcance`. Cada registro lleva solo los
  campos de la fuente más el resultado del emparejamiento sin identificadores:
  `ubicacion` (`union` o `municipio`), `motivo`, y para las uniones `confianza` y
  `metodo`; para los empates el número de `ambiguos` y para los candidatos débiles
  `candidatoConfianza`. Nunca lleva `union.osm`, `duplicados`, `ambiguos` ni
  `candidato` con identificador, ni geometría ni etiquetas de OSM. Si un archivo
  supera 4,5 MB se parte en `-2`, `-3`, etc. La selección de campos es positiva
  (`CAMPOS_FUENTE` en `rnt.mjs`, aplicada por `registroFuente`): de cada registro solo
  salen los 15 campos de la fuente, en ese orden. Cualquier otra clave de la entrada,
  sean enlaces de una corrida anterior, un dato personal o una etiqueta de OSM, se
  queda fuera; la lista de exclusión anterior (`registroLimpio`) se retiró.
  Antes de crear la carpeta, `validarCodDpto` exige que cada registro traiga un
  `codDpto` de exactamente dos dígitos (texto, con el cero a la izquierda: 05
  Antioquia); si uno falla, no se escribe ningún archivo. `rnt.mjs` aplica la misma
  comprobación en `documentoRnt` antes de guardar la descarga.
- OSM (ODbL 1.0): `osm-alojamientos.json`, con objetos, coordenadas redondeadas a
  5 decimales y municipio derivado de los propios polígonos de OSM. Es el archivo
  que produce `osm.py` y conserva sus identificadores porque es la capa ODbL.
- `informe.json`: solo agregados, sin identificadores: totales, porcentaje ubicado
  por departamento y por subcategoría, umbrales y fuentes.

Para reconstruir el enlace, el juego o el coordinador vuelven a ejecutar
`emparejar` en memoria sobre los dos archivos separados; el archivo RNT publicado
sirve de entrada y da el mismo resultado. La descarga intermedia de `rnt.mjs` es un
archivo de trabajo (el país completo pasa de 5 MB): la salida publicable por
departamento la produce `emparejar.mjs`. La decisión de qué resultados son
admisibles al publicar corresponde al coordinador.

## Uso

```sh
# Capa OSM (ODbL 1.0), lectura local del PBF, dos pasadas con índice en memoria.
python scripts/alojamientos/osm.py RUTA/co.osm.pbf --salida salida/osm-alojamientos.json

# Capa RNT (CC BY-SA 4.0). Sin filtro descarga el país; --cod-dpto o --departamento
# acotan. El código Divipola no depende de tildes ni comas.
node scripts/alojamientos/rnt.mjs --salida salida/rnt.json
node scripts/alojamientos/rnt.mjs --cod-dpto 63 --salida salida/rnt-quindio.json

# Unión en memoria, archivos por departamento y agregados.
node scripts/alojamientos/emparejar.mjs --rnt salida/rnt.json --osm salida/osm-alojamientos.json --salida salida/union
```

Pruebas:

```sh
node --test test/alojamientos.test.mjs
python scripts/alojamientos/test_osm.py
```

`test/alojamientos.test.mjs` usa `ALOJAMIENTOS_PYTHON` si está definido y, si no,
`python3`; cuando pyosmium no está disponible, esa prueba se salta con aviso.

## Limitaciones

- El registro no trae coordenadas. Un nombre distinto o inexistente en OSM deja el
  lugar en la lista del municipio, no en una puerta.
- Los nombres exactos de las subcategorías del recurso (`HOTEL`, `HOSTAL`,
  `APARTAHOTEL`, `GLAMPING`, `CENTRO VACACIONAL`, `CAMPAMENTO`, `ALBERGUE`, `REFUGIO`,
  `FINCA TURISTICA (ALOJAMIENTO RURAL)` y las viviendas) no se verificaron contra el
  recurso en la ronda de reparación, que trabajó sin red. Si la fuente escribe una
  subcategoría con otra grafía, la clave normalizada la iguala; si usa otro nombre,
  el registro queda contado en `noAdmitidas` y hay que ampliar la lista.
- Las direcciones del registro son texto libre y las de OSM usan otras
  convenciones; solo se comparan cuando ambas traen números.
- Los alias de municipios cubren las variantes conocidas, no todos los nombres
  oficiales largos de los 1.102 municipios.
- La reparación de textos con doble codificación cubre UTF-8 leído como latin1 o
  Windows-1252; otro tipo de error de la fuente no se corrige.
- Al no haber filtro de nombres, `razon_social_establecimiento` puede ser el nombre
  de una persona cuando el prestador es persona natural. Es la decisión del issue 176;
  los demás datos del prestador nunca se piden.
- El municipio de un objeto de OSM depende de que el PBF traiga los polígonos
  `admin_level=6`; los objetos sin polígono quedan fuera del emparejamiento.
- El extractor de OSM guarda todas las ubicaciones de nodos en un índice
  (`flex_mem` por defecto) durante la segunda pasada; puede cambiarse con
  `--almacen` si se necesita un índice en disco.
