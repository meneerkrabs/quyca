# Centros comerciales en OpenStreetMap

Este directorio contiene el recuento reproducible de elementos `shop=mall` del
extracto local de Colombia. Solo se publican agregados nacionales. No se leen
nombres, contactos, identificadores ni posiciones individuales para la salida.

## Uso

Con el PBF local de solo lectura y las dependencias `osmium` y `shapely`:

```sh
python scripts/centros/contar.py --pbf CO.osm.pbf --salida scripts/centros/resultado.json
```

Sin PBF para las pruebas sinteticas, con biblioteca estandar de Python:

```sh
python scripts/centros/contar.py --entrada prueba.json
node --test test/centros.test.mjs
```

## Fuente y licencia

- Datos: OpenStreetMap, extracto de Colombia de Geofabrik.
- Autor y atribucion: © OpenStreetMap contributors.
- Licencia: ODbL 1.0.
- Fecha de corte del archivo usado: 2026-12-30T21:21:26Z, tomada de la cabecera del PBF.
- SHA-256: `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`.
- Tamano: 336.672.140 bytes.

La salida `resultado.json` repite estos datos en el campo `fuente`. No se mezclan
fuentes externas ni listas de sucursales. No se inventan locales reales.

## Que se mide

- `shop=mall` por tipo de elemento: nodo, via o relacion.
- Presencia de la clave `name`, sin leer ni guardar su valor.
- Contornos: vias cerradas y relaciones `multipolygon` con geometria valida.
- Pisos: `building:levels` numerico positivo en el mismo elemento `shop=mall`.
- Entradas: nodos con `entrance` distinto de `no` o `building=entrance`, dentro
  o sobre el contorno.
- Comercios dentro del contorno: nodos `shop=*` y areas de via cerrada `shop=*`
  distintos de `mall`, `no` y `vacant`. Un local cerrado o vacante no cuenta como
  comercio ni genera senales de duplicado; valores genericos como `yes` o `retail`
  si cuentan.
- Senales de duplicado: senales espaciales sin nombres. Dos nodos del mismo valor
  `shop` a 20 m o menos dentro del mismo contorno, o un nodo `shop` dentro de un
  area `shop` del mismo tipo. Tambien se informa cuantos contornos contienen el
  punto representativo de otro contorno `shop=mall`.

## Como se agregan las cifras

- `sumas_por_contorno` (entradas, comercios, areas comerciales) suma cada elemento
  una vez por cada contorno que lo contiene. No son entradas, comercios ni areas
  unicos: cuando dos contornos `shop=mall` se solapan, el mismo elemento suma en
  ambos y puede haber doble conteo. Los contadores de contornos (por ejemplo
  `con_tiendas_mapeadas`) si cuentan cada contorno una sola vez.
- `senales_de_duplicado` no son duplicados unicos ni confirmados: un mismo nodo
  puede formar varios pares, un nodo dentro de un area tambien puede formar un par
  y, con contornos solapados, un mismo par o nodo suma en cada contorno.
- `otros_contornos_dentro` cuenta puntos representativos de otros contornos dentro
  de cada contorno; indica solape, no duplicados.
- La salida incluye una `nota` dentro de `sumas_por_contorno` y de
  `senales_de_duplicado` con este mismo alcance.

## Cifras del corte

- 1.102 elementos `shop=mall`: 207 nodos, 831 vias y 64 relaciones.
- 967 con clave `name` (87,7 %).
- 890 con contorno: 831 vias cerradas y 59 relaciones multipoligono (80,8 %).
- 114 con `building:levels` (10,3 %); 114 de 890 contornos (12,8 %).
- 149 contornos con al menos una entrada mapeada (16,7 %); 428 entradas como suma
  por contorno (no son entradas unicas).
- 396 contornos con comercios mapeados dentro (44,5 %); 1.280 comercios y 137 areas
  comerciales como suma por contorno (no son comercios ni areas unicos).
- 60 contornos con senales de duplicado (6,7 %): 157 senales en total (suma de 153
  pares de nodos del mismo `shop` a 20 m o menos y 4 nodos dentro de un area del
  mismo tipo). Son senales, no duplicados unicos.
- 56 puntos representativos de otros contornos `shop=mall` dentro de 50 contornos
  (suma por contorno; indica solape).
- 67 nodos y 82 vias cerradas con `shop=no` o `shop=vacant` quedan excluidos de
  comercios y senales; ninguno cae dentro de los 890 contornos en este corte, por
  lo que no cambian las cifras.

## Limitaciones de geometria y alcance

- Los nodos `shop=mall` no tienen contorno y quedan fuera de la cobertura de
  contornos. No se completan areas faltantes.
- Vias abiertas, relaciones `type=site` y geometrias invalidas o incompletas no
  cuentan como contorno.
- Las pruebas punto en poligono usan longitud y latitud sin proyeccion geodesica;
  la frontera cuenta como interior. Los anillos invalidos se reparan con
  `make_valid` y `buffer(0)`, lo que puede variar levemente el area o el borde.
- Las distancias de las senales de duplicado usan una aproximacion equirectangular
  de 111.320 m por grado con coseno de la latitud. El umbral de 20 m es una senal,
  no una confirmacion.
- Solo se cuentan entradas mapeadas como nodos. Entradas en vias o relaciones,
  accesos privados y accesos ausentes no se distinguen. Un contorno sin entrada
  mapeada no significa que el centro no tenga entradas.
- Los pisos no se infieren del edificio vecino ni de otras etiquetas. Un contorno
  sin `building:levels` no significa que sea de un solo piso.
- Los comercios excluyen `shop=no` y `shop=vacant`; valores genericos como `yes`
  o `retail` cuentan y no se distinguen de locales activos.
- Las sumas por contorno no son unicas y pueden contar doble con contornos
  solapados. Las senales de duplicado pueden sobrecontar sucursales o etiquetas
  genericas y subcontar duplicados lejanos o con etiquetas distintas. No confirman
  que dos elementos sean el mismo local real.
- OpenStreetMap puede tener datos incompletos, desactualizados o erroneos. Las
  cifras describen el archivo con el SHA indicado y no la realidad comercial.
- La salida es un resumen agregado de datos ODbL 1.0. No redistribuye elementos
  individuales ni una base de datos fusionada.
