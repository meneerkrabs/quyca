# Predios agrícolas de Colombia

Conteo agregado a partir del extracto local de OpenStreetMap. No contiene nombres, identificadores, coordenadas, contactos ni datos personales de elementos individuales. Tampoco estima producción, superficie ni número real de fincas.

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

La fecha de replicación se toma de la cabecera del PBF. No se registra fecha de ejecución ni fecha de extracción manual.

## Conteos

| Conjunto | Total | Node | Way | Relation | Way cerrado | Way abierto |
|---|---|---|---|---|---|---|
| Lugares place=farm | 2491 | 2408 | 78 | 5 | 78 | 0 |
| Patios landuse=farmyard | 2649 | 6 | 2623 | 20 | 2623 | 0 |
| Cultivos landuse=farmland | 14627 | 6 | 14444 | 177 | 14436 | 8 |
| Huertos landuse=orchard | 5613 | 116 | 5218 | 279 | 5216 | 2 |
| Edificios agrícolas | 5999 | 237 | 5758 | 4 | 5758 | 0 |

Cada fila cuenta elementos de OpenStreetMap sin deduplicar. Los totales por conjunto no se pueden sumar porque un elemento puede cumplir varios conjuntos a la vez.

## Solapamiento

Elementos únicos que cumplen al menos un conjunto: 31160.

| Conjuntos simultáneos | Elementos |
|---|---|
| 1 | 30941 |
| 2 | 219 |
| 3 | 0 |
| 4 | 0 |
| 5 | 0 |

Al multiplicar cada cantidad de elementos por su número de conjuntos y sumar los resultados se obtiene la suma de los totales por conjunto. Como landuse solo admite aquí un valor literal por elemento, patio, cultivo y huerto se excluyen entre sí.

### Cruces por pares

| Par de conjuntos | Elementos en ambos |
|---|---|
| lugar_finca+patio_finca | 2 |
| lugar_finca+cultivo | 1 |
| lugar_finca+huerto | 0 |
| lugar_finca+edificio_agricola | 100 |
| patio_finca+cultivo | 0 |
| patio_finca+huerto | 0 |
| patio_finca+edificio_agricola | 0 |
| cultivo+huerto | 0 |
| cultivo+edificio_agricola | 0 |
| huerto+edificio_agricola | 116 |

Un cruce por par cuenta elementos que cumplen los dos conjuntos, aunque cumplan también otros. Por eso los pares no suman los elementos con más de un conjunto.

### Combinaciones exactas

| Conjuntos simultáneos exactos | Elementos |
|---|---|
| lugar_finca, patio_finca | 2 |
| lugar_finca, cultivo | 1 |
| lugar_finca, edificio_agricola | 100 |
| huerto, edificio_agricola | 116 |

Cada combinación cuenta elementos que cumplen exactamente ese grupo de conjuntos. La suma de estas filas es igual a los elementos con más de un conjunto.

## Método

- Selección: lugar_finca place=farm; patio_finca landuse=farmyard; cultivo landuse=farmland; huerto landuse=orchard; edificio_agricola building en {farm, barn, cowshed, stable, greenhouse, glasshouse, sty, poultry_house, agricultural}.
- Etiquetas leídas: place, landuse, building.
- Acceso a etiquetas: get directo sobre las claves fijas place, landuse y building; sin iterar, listar ni copiar el resto de etiquetas del elemento.
- Edificios agrícolas: lista cerrada farm, barn, cowshed, stable, greenhouse, glasshouse, sty, poultry_house, agricultural. No se deduce ningún otro valor.
- Solapamiento: cada elemento se cuenta en todos los conjuntos que cumple; los totales por conjunto no se suman entre sí; los elementos únicos, la distribución, los pares y las combinaciones exactas se informan aparte.
- Geometría: para las vías se comprueba en memoria si la lista de nodos cierra (al menos cuatro referencias y primera igual a la última); no se usan coordenadas.
- Privacidad: no se consultan las etiquetas name ni ref, direcciones, contactos, operadores ni coordenadas; solo se publican agregados.
- Reproducibilidad: la salida no incluye fecha de ejecución; con el mismo PBF el JSON es idéntico; el SHA256 se calcula por bloques y la fecha de replicación sale de la cabecera del PBF.

## Limitaciones

- Los conteos corresponden al extracto local de Geofabrik para Colombia y a la fecha de replicación de la cabecera del PBF. Otra fecha, otro extracto u otra consulta pueden dar cifras distintas.
- Los conteos son de elementos de OpenStreetMap sin deduplicar: una misma finca puede estar trazada como nodo, vía y relación, o repetida con geometrías distintas. No se hacen cruces espaciales ni se confirma que dos elementos representen el mismo predio.
- La selección es literal: place=farm, landuse=farmyard, landuse=farmland, landuse=orchard y building con uno de los valores explícitos de edificio agrícola. Quedan fuera building=yes, warehouse, farm_auxiliary y cualquier otro valor, así como los valores compuestos con punto y coma. La lista de edificios es cerrada y no deduce sinónimos ni variantes de escritura.
- Los totales por conjunto no se pueden sumar: un mismo elemento puede cumplir varios conjuntos a la vez. Se publican aparte los elementos únicos, la distribución por número de conjuntos, los cruces por pares y las combinaciones exactas.
- Contar elementos etiquetados en OpenStreetMap no equivale a contar fincas, cultivos, edificios ni hectáreas reales. El informe no verifica propiedad, tenencia, producción, área, rendimiento, ganado, especie cultivada ni estado de actividad.
- Los edificios seleccionados también pueden ser viviendas, por ejemplo con building=farm. La etiqueta no demuestra un uso productivo.
- Solo se consultan place, landuse y building mediante get directo, sin iterar las etiquetas. Las referencias de los nodos extremos de cada vía se comparan solo en memoria para comprobar el cierre. No se guardan ni se publican identificadores ni coordenadas.
- OpenStreetMap está incompleto y puede tener etiquetas erróneas, duplicadas, desactualizadas o ausentes. Las cifras describen el archivo con el SHA256 indicado y no la realidad agrícola del país.
- No se consultan fuentes externas, cifras oficiales, registros cafeteros, ganaderos o catastrales ni listas de empresas. No se mezclan bases con otras licencias y no se redistribuye una base de elementos: solo se publican agregados admisibles bajo ODbL 1.0.
- La salida no registra fecha de ejecución ni fecha de extracción manual. La única fecha es la de replicación de la cabecera del PBF. Con el mismo PBF y la misma versión de pyosmium el JSON es idéntico.
- Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente resultados agregados admisibles bajo esa licencia.

## Reproducir

Versiones usadas para este informe: Python 3.12.12 y pyosmium (`osmium` 4.4.0). Las pruebas se ejecutaron con Node.js 24.24.0 y Python estándar, sin PBF local, sin pyosmium y sin red.

```sh
# Desde la raíz del repositorio
python3 scripts/predios/informe.py --pbf RUTA/co.osm.pbf --salida scripts/predios/informe.json
python3 scripts/predios/resumen.py
node --test test/predios.test.mjs
```

El informe JSON no incluye fecha de ejecución ni ruta local: al repetirlo sobre el mismo PBF y la misma versión de pyosmium, el resultado es idéntico.
