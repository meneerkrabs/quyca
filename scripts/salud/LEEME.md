# Equipamientos de salud en Colombia desde OpenStreetMap

Conteo agregado nacional de elementos de OpenStreetMap con etiquetas de salud,
sin red, para el issue 181. No se publica ninguna ficha por centro: solo
agregados por categoría, tipo de elemento, cobertura de claves, solapamiento,
conflictos y disponibilidad de geometría. No se leen ni publican nombres,
contactos, direcciones, horarios, identificadores ni ubicaciones individuales.

## Fuente y licencia

| Conjunto | URL | Autor institucional | Fecha | Licencia comprobada | Atribución |
|---|---|---|---|---|---|
| OpenStreetMap, extracto local `co.osm.pbf` de Colombia | https://download.geofabrik.de/south-america/colombia.html | OpenStreetMap contributors | 2026-12-30T21:21:26Z, tomada de la cabecera del PBF | ODbL 1.0, declarada en el README del repositorio y en https://www.openstreetmap.org/copyright | © OpenStreetMap contributors, ODbL 1.0 |

Solo se usa ODbL 1.0 en esta ronda. No se consultan fuentes externas, cifras
publicadas ni listas de establecimientos, no se mezcla con CC BY-SA y no se
redistribuye una base de elementos. No se descarga ningún archivo.

El informe generado guarda además URL, autor institucional, fecha del PBF,
licencia, atribución, bytes y SHA256 del archivo de entrada:

- Archivo: `co.osm.pbf`, 336.672.140 bytes.
- SHA256: `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`.
- Fecha de replicación en la cabecera: `2026-12-30T21:21:26Z`.
- Generador declarado: `osmium/1.16.0`.

## Archivos

- `nucleo.py`: normalización de categorías, clasificación de cada elemento,
  agregados y autoprueba. Solo biblioteca estándar.
- `informe.py`: lector en streaming del PBF local con pyosmium y lector XML
  `.osm` de prueba con biblioteca estándar. Sin red.
- `ejemplo.osm`: datos sintéticos pequeños para las pruebas.
- `informe.json`: salida agregada de la lectura del PBF local de Colombia.
- `LEEME.md`: este documento.

## Cómo se cuenta

- Selección: elementos con `amenity` o `healthcare` igual a `hospital`, `clinic`,
  `doctors`, `pharmacy` o `health_post`. En `healthcare` se acepta el alias
  explícito `doctor` como `doctors`. No se deducen variantes de escritura,
  traducciones, valores compuestos con punto y coma ni otras etiquetas como
  `dentist`, `laboratory`, `healthcare=yes` o `shop=pharmacy`.
- Lectura: solo se consultan las claves `amenity` y `healthcare`. No se leen
  nombres, contactos, teléfonos, correos, sitios web, direcciones, operadores,
  horarios ni otros campos. No se consultan fuentes externas.
- Conteo único: cada elemento de OpenStreetMap (nodo, vía o relación) se cuenta
  una sola vez aunque tenga las dos claves. El solapamiento se informa aparte y
  no se suma dos veces al total.
- Solapamiento: si `amenity` y `healthcare` apuntan a la misma categoría, el
  elemento suma una vez en esa categoría y una vez en el contador de
  solapamiento de la categoría y en `cobertura_claves`. Si ambas claves están
  presentes con categorías reconocidas, también suma en `ambas_claves`.
- Conflictos: si `amenity` y `healthcare` apuntan a categorías distintas, el
  elemento suma una vez en el total y en `conflictos`, no se suma a ninguna
  categoría y solo se publica el par agregado de categorías. Los totales por
  clave cuentan cada clave reconocida por separado y no son elementos únicos.
- Geometría: el nodo usa su coordenada; la vía cuenta como con coordenadas si
  al menos uno de sus nodos referenciados tiene ubicación; la relación se cuenta
  sin coordenadas en esta ronda. Las coordenadas se usan en memoria solo para
  contar disponibilidad de ubicación; no se publica ningún punto ni punto medio.
- Privacidad: la salida solo contiene agregados. No hay nombres, contactos,
  direcciones, identificadores de OpenStreetMap, coordenadas ni listas de
  elementos o fichas por centro. No se genera ninguna ficha por establecimiento.
- Estado: no se emite ningún estado de apertura, disponibilidad, atención ni
  consejo sanitario. La presencia en el extracto no confirma que un centro
  exista, esté abierto o preste servicio. No se leen horarios.
- Reproducibilidad: la salida no guarda fecha de ejecución. Con el mismo archivo
  de entrada el JSON es idéntico. El SHA256 se calcula por bloques y la fecha
  del PBF sale de la cabecera.

## Resultado del extracto local

- Elementos únicos seleccionados: 8.665. Por tipo: 6.059 nodos, 2.528 vías y
  78 relaciones.
- Clasificados sin conflicto: 8.656. Por categoría: 2.228 `hospital`, 1.189
  `clinic`, 908 `doctors`, 4.329 `pharmacy` y 2 `health_post`.
- Conflictos entre claves: 9 elementos, contados en el total y no sumados a
  ninguna categoría. Pares: `clinic` con `hospital` 5, `clinic` con
  `health_post` 1, `doctors` con `hospital` 1, `hospital` con `clinic` 1 y
  `pharmacy` con `hospital` 1.
- Cobertura de claves: 8.567 elementos con `amenity` reconocido, 5.073 con
  `healthcare` reconocido, 3.592 solo con `amenity`, 98 solo con `healthcare` y
  4.975 con ambas claves. De estos últimos, 4.966 coinciden en la misma
  categoría y 9 son conflictos de categorías distintas. La suma bruta por clave
  es 13.640 etiquetas reconocidas, mayor que 8.665 elementos únicos; la
  diferencia son los 4.975 elementos con ambas claves.
- Solapamiento de la misma categoría: 1.273 en `hospital`, 743 en `clinic`, 341
  en `doctors`, 2.609 en `pharmacy` y 0 en `health_post`. Cada uno de esos
  elementos suma una sola vez en su categoría.
- Recuento bruto por clave: `amenity` 8.567 (2.201 `hospital`, 1.164 `clinic`,
  879 `doctors`, 4.321 `pharmacy` y 2 `health_post`); `healthcare` 5.073 (1.308
  `hospital`, 775 `clinic`, 371 `doctors` mediante el alias `doctor`, 2.618
  `pharmacy` y 1 `health_post`).
- Ubicación disponible: 8.587 elementos con coordenadas (99,1 %) y 78 sin
  coordenadas, que son las 78 relaciones de esta ronda.
- Por categoría y tipo: `hospital` 1.018 nodos, 1.148 vías y 62 relaciones;
  `clinic` 580 nodos, 596 vías y 13 relaciones; `doctors` 781 nodos, 125 vías y
  2 relaciones; `pharmacy` 3.675 nodos, 653 vías y 1 relación; `health_post` 2
  nodos.

## Pruebas

Las pruebas no consultan la red y no necesitan el PBF de Colombia; usan
`ejemplo.osm` y el lector XML de biblioteca estándar. Primero se escribieron
las expectativas del ejemplo sintético y del informe registrado, y después se
ajustó el código hasta pasarlas sin debilitarlas:

```sh
node --test test/salud.test.mjs
```

Para regenerar el informe con el PBF local (solo lectura):

```sh
~/projects/quyca-tools/venv/bin/python scripts/salud/informe.py --pbf RUTA/co.osm.pbf --salida scripts/salud/informe.json
```

Para ver solo método y fuente sin leer datos:

```sh
~/projects/quyca-tools/venv/bin/python scripts/salud/informe.py --metodo
```

## Privacidad y límites

Solo se consultan localmente `amenity` y `healthcare`. No se leen ni publican
nombres, contactos, direcciones, operadores, horarios, identificadores ni
coordenadas individuales. Las coordenadas se usan en memoria para contar si un
elemento tiene ubicación disponible y nunca se publican. No hay fichas por
centro ni listas de establecimientos y no se redistribuye una base de elementos.

Contar elementos únicos de OpenStreetMap no equivale a contar centros reales
únicos: dos elementos distintos que representan el mismo lugar no se fusionan ni
se detectan por proximidad en esta ronda. Las relaciones no reciben coordenadas.
La selección es literal y deja fuera otras etiquetas y valores no listados. Un
elemento con una sola clave reconocida se clasifica por esa clave aunque la otra
tenga un valor no reconocido, como `healthcare=yes`. OpenStreetMap puede tener
datos incompletos, desactualizados, duplicados o con errores de etiquetado; las
cifras describen el archivo con el SHA indicado y no la realidad sanitaria del
país. No se emite ningún estado de apertura, disponibilidad ni consejo sanitario.
Los porcentajes se redondean a un decimal.

Datos de © OpenStreetMap contributors bajo ODbL 1.0. Se publican únicamente
resultados agregados admisibles bajo esa licencia.
