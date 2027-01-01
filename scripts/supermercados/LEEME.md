# Supermercados y tiendas de conveniencia en Colombia

Conteo agregado por marca explícita y formato desde un extracto local de
OpenStreetMap, sin red, para el issue 174. No se publica ninguna ficha por
sucursal: solo agregados por cadena, formato, ubicación y calidad de geometría.

## Fuente y licencia

| Conjunto | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| OpenStreetMap, extracto local `co.osm.pbf` de Colombia | https://download.geofabrik.de/south-america/colombia.html | OpenStreetMap contributors | 2026-12-30T21:21:26Z, tomada de la cabecera del PBF | ODbL 1.0, declarada en el README del repositorio y en https://www.openstreetmap.org/copyright | © OpenStreetMap contributors, ODbL 1.0 |

Solo se usa ODbL 1.0 en esta ronda. No se descarga ninguna otra base, no se mezcla
con CC BY-SA y no se redistribuye una base de elementos. Las cifras publicadas en
2026 que cita el issue 174 se mencionan como contexto, pero no se descargan ni se
fusionan con este conteo.

El informe generado guarda además URL, autor institucional, fecha del PBF, licencia,
atribución, bytes y SHA256 del archivo de entrada:

- Archivo: `co.osm.pbf`, 336.672.140 bytes.
- SHA256: `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`.
- Fecha de replicación en la cabecera: `2026-12-30T21:21:26Z`.
- Generador declarado: `osmium/1.16.0`.

## Archivos

- `nucleo.py`: catálogo explícito de cadenas, normalización de nombres, conteos
  agregados y candidatos a duplicado. Solo biblioteca estándar.
- `informe.py`: lector en streaming del PBF local con pyosmium y lector XML `.osm`
  de prueba con biblioteca estándar. Sin red.
- `ejemplo.osm`: datos sintéticos pequeños para las pruebas.
- `informe.json`: salida agregada de la lectura del PBF local de Colombia.
- `LEEME.md`: este documento.

## Cómo se cuenta

- Selección: elementos con `shop` igual a `supermarket`, `convenience`, `wholesale`,
  `department_store` o `general`. El formato publicado es el valor literal de `shop`;
  no se deduce ni se corrige por el nombre.
- Lectura: para clasificar se consultan `shop`, `name` y `brand`. De `addr:street` y
  `addr:housenumber` solo se guarda si están presentes, nunca su texto. Las
  coordenadas de nodos y vías seleccionados se usan en memoria para contar ubicación
  y candidatos a duplicado; las relaciones se cuentan sin coordenadas. No se
  consultan teléfonos, correos, sitios web, `operator`, horarios ni otros contactos.
- Marca: coincidencia exacta del texto normalizado de `name` o `brand` con los alias
  explícitos del catálogo. `operator` no se usa porque no es nombre de marca de la
  tienda. Si `name` y `brand` apuntan a cadenas distintas, el elemento cuenta como
  conflicto y no se suma a ninguna cadena.
- Origen del catálogo: las marcas nacionales, regionales e históricas nombradas en el
  issue 174, más Surtimax como categoría adicional (nombrada en el issue 87, no en el
  174) y los subformatos explícitos Ara Express, Carulla Express, Éxito Express y Éxito
  Vecino. Los alias del catálogo son formas de nombre listadas explícitamente; los
  subformatos no son variantes de escritura y ninguna entrada confirma sucursales.
- Cadenas nacionales: D1, Ara, Oxxo, Olímpica, Ísimo, Éxito, Carulla, Jumbo, Metro,
  Surtimax, Surtimayorista, Super Inter, Alkosto, Makro y PriceSmart.
- Cadenas regionales: Cañaveral, Mercamío, La Montaña, Zapatoca, Megatiendas,
  La Vaquita, Euro, Mercacentro, Mercaldas, Más x Menos y La Quinta.
- Cadenas históricas: Justo & Bueno y Colsubsidio se publican aparte, según el issue
  174 y las fuentes públicas que cita. No se comprueba local por local su situación
  actual ni se confirma que sus sucursales sigan abiertas.
- Geometría: el nodo usa su coordenada; la vía usa la media de sus nodos; la relación
  se cuenta pero queda sin coordenadas en esta ronda. Los candidatos a duplicado son
  elementos de la misma cadena a 50 m o menos, solo como señal para revisión.
- Reproducibilidad: la salida no guarda fecha de ejecución. Con el mismo archivo de
  entrada el JSON es idéntico.

## Privacidad y límites

Lectura local: se consultan `shop`, `name` y `brand`, y la presencia de `addr:street`
y `addr:housenumber` (nunca su texto). Las coordenadas de nodos y vías seleccionados
se usan en memoria para los conteos de ubicación y los candidatos a duplicado. No se
consultan teléfonos, correos, sitios web, `operator`, horarios ni otros contactos.

Publicación: solo agregados por cadena, formato, grupo y calidad de geometría. No se
publican nombres de tiendas independientes, direcciones, textos de etiquetas,
coordenadas individuales ni identificadores de OpenStreetMap, ni fichas por sucursal.
No se inventan sucursales ni se genera una ficha por tienda. No hay contactos ni
localizadores externos en la salida y no se redistribuye una base de elementos.

La presencia en el extracto no confirma que una tienda esté abierta, cerrada o en
funcionamiento, ni confirma sucursales. No se emite ningún estado de apertura y no se
leen horarios. Las cifras son una foto del extracto y pueden cambiar con otra fecha o
consulta. El reconocimiento conservador deja fuera nombres con texto adicional, errores
de escritura no listados y marcas ausentes; por eso los totales pueden quedar por debajo
de los conteos amplios publicados en el issue.

## Resultado del extracto local

- Elementos seleccionados: 13.828. Por formato: 5.658 `supermarket`, 7.001
  `convenience`, 141 `wholesale`, 453 `department_store` y 575 `general`.
- Reconocidos por marca explícita: 2.370 (2.163 en cadenas nacionales, 88 en
  regionales y 119 en históricas). Conflictos de nombre y marca: 1. No reconocidos:
  11.457.
- Ubicación: 13.791 con coordenadas (99,7 %) y 37 sin coordenadas.
- Cadenas principales: D1 748, Ara 465, Oxxo 175, Olímpica 222, Ísimo 19, Éxito 190,
  Carulla 103, Jumbo 40 y Metro 14. Jumbo y Metro suman 54 en este conteo.
- Regionales con presencia: Cañaveral 8, Mercamío 2, La Montaña 2, Zapatoca 12,
  Megatiendas 18, La Vaquita 4, Euro 6, Mercacentro 12, Mercaldas 17, Más x Menos 5
  y La Quinta 2.
- Históricas: Justo & Bueno 89 y Colsubsidio 30, separadas de las demás cadenas.
- Candidatos a duplicado: 60 grupos, 121 elementos, 61 en exceso y 62 pares.

## Pruebas

Las pruebas no consultan la red y no necesitan el PBF de Colombia; usan
`ejemplo.osm` y el lector XML de biblioteca estándar:

```sh
node --test test/supermercados.test.mjs
```

Para regenerar el informe con el PBF local (solo lectura):

```sh
python scripts/supermercados/informe.py --pbf RUTA/co.osm.pbf --salida scripts/supermercados/informe.json
```

Para ver solo método y fuente sin leer datos:

```sh
python scripts/supermercados/informe.py --metodo
```
