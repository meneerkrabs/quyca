# Comidas en OpenStreetMap

Conteo agregado de restaurantes, cafés, comida rápida y panaderías del extracto
local de Colombia. Solo se leen `amenity`, `shop` y `cuisine`. No se publican
nombres, marcas, operadores, direcciones, contactos, horarios, coordenadas
individuales ni identificadores. No se infiere sucursal, cadena ni apertura.

## Uso

Para el extracto se necesita Python 3 con pyosmium. Indica en `PBF` la ruta al archivo de Colombia.

```sh
python3 scripts/comidas/informe.py \
  --pbf "${PBF:?Indica la ruta al extracto de Colombia}" \
  --salida scripts/comidas/informe.json
node test/comidas.test.mjs
```

`--metodo` imprime fuente y método sin leer datos. `--osm ejemplo.osm` usa el
lector XML de la biblioteca estándar. Las pruebas son sintéticas y no necesitan
el PBF ni la red.

## Fuente y licencia

- Fuente: OpenStreetMap, extracto local de Colombia en `co.osm.pbf`, solo lectura.
- URL de referencia: https://download.geofabrik.de/south-america/colombia.html
- Autor institucional: OpenStreetMap contributors.
- Licencia: ODbL 1.0, https://www.openstreetmap.org/copyright
- Atribución: © OpenStreetMap contributors, ODbL 1.0
- Fecha de la cabecera del extracto: 2026-12-30T21:21:26Z
- Archivo: 336.672.140 bytes, SHA256 `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`
- Generador de la cabecera: osmium/1.16.0

## Cifras del informe

| Categoría | Elementos |
|---|---:|
| Restaurantes (`amenity=restaurant`) | 14.973 |
| Cafés (`amenity=cafe`) | 4.209 |
| Comida rápida (`amenity=fast_food`) | 4.405 |
| Panaderías (`shop=bakery`) | 4.015 |

- Elementos únicos: 27.564. Suma por categoría: 27.602.
- Solapamiento: 38 elementos cumplen más de una categoría. Panadería con café:
  28; con restaurante: 6; con comida rápida: 4. Ninguna otra pareja aparece.
- Geometría: 27.539 elementos con punto representativo y 25 sin él (las relaciones).
- Cobertura de `cuisine`: 7.552 de 27.564 elementos, 27,4 %.
  - Restaurantes: 29,6 % (4.425 de 14.973).
  - Cafés: 23,2 % (976 de 4.209).
  - Comida rápida: 48,4 % (2.132 de 4.405).
  - Panaderías: 0,8 % (32 de 4.015).
- Valores de `cuisine` distintos tras normalizar: 397. El informe publica solo
  los veinte más frecuentes; el mayor es `regional` con 1.584 elementos.

Las cifras de OSM citadas en el issue 175 son de Overpass del 1 de enero de 2027
y estas son del extracto local del 30 de diciembre de 2026. La diferencia de
fecha, la selección literal y el recuento sin depuración explican variaciones
pequeñas; no se descargaron ni mezclaron fuentes externas.

## Límites

- Solo valen las cuatro condiciones literales. `amenity=bar`, `amenity=ice_cream`,
  `amenity=food_court`, `shop=pastry`, `shop=confectionery` y `shop=coffee` no
  cuentan.
- El solapamiento solo aparece cuando un mismo elemento tiene más de una de las
  cuatro condiciones. No se comparan elementos distintos ni se buscan duplicados.
- La ausencia de `cuisine` no prueba que no haya cocina. Los valores raros no se
  publican uno por uno.
- Las coordenadas se usan solo en memoria para contar elementos con punto. Las
  vías usan la media de sus nodos; las relaciones no reciben coordenadas.
- La presencia en el extracto no confirma que un lugar esté abierto o cerrado.
  No se leen horarios ni se infiere apertura o sucursal.
- Datos de © OpenStreetMap contributors bajo ODbL 1.0. Solo se publican
  resultados agregados; no se redistribuye una base de elementos.
