# Educacion en Colombia: agregados nacionales desde OpenStreetMap

Este directorio publica solo conteos agregados de equipamientos educativos de
OpenStreetMap para todo el pais. No contiene nombres, contactos, direcciones,
horarios, rutas, datos de alumnado, identificadores, coordenadas ni valores de
etiquetas no reconocidos.

## Fuente y licencia

- Fuente: OpenStreetMap, extracto local de Colombia de Geofabrik.
- URL: https://download.geofabrik.de/south-america/colombia.html
- Autor institucional: OpenStreetMap contributors.
- Licencia: ODbL 1.0, comprobada en la pagina de derechos de autor de
  OpenStreetMap y en el README del repositorio.
- Atribucion: © OpenStreetMap contributors, ODbL 1.0.
- Archivo de entrada: co.osm.pbf, 336672140 bytes.
- Fecha de la cabecera del PBF: 2026-12-30T21:21:26Z.
- SHA256 del PBF: 053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f.
- Fecha de la fuente en el informe: la de la cabecera del PBF, no la de
  ejecucion del script.

No se consultan fuentes externas ni directorios oficiales. No se mezclan bases
con licencias distintas. Solo se publican agregados admisibles bajo ODbL 1.0.

## Que se cuenta

Se leen localmente solo las claves `amenity` y `building`.

- Educativos: elementos con `amenity=school`, `amenity=kindergarten`,
  `amenity=college` o `amenity=university`, con coincidencia literal.
- `building=school`: elementos con esa etiqueta, tengan o no amenity educativa.
- Solapamiento: elementos educativos que ademas llevan `building=school` en el
  mismo elemento de OpenStreetMap. No es un solapamiento espacial con contornos
  de edificios separados.

Cada nodo, via o relacion se cuenta una sola vez. Los elementos
`building=school` sin amenity educativa se informan aparte y no se suman a los
educativos.

## Cifras publicadas

- Elementos educativos: 38193.
  - school: 35712.
  - kindergarten: 694.
  - college: 1024.
  - university: 763.
- Por tipo: 30037 nodos, 7855 vias y 301 relaciones.
- Con ubicacion disponible: 37892 (99,2 %). Sin ubicacion: 301 relaciones.
- Educativos con `building=school` en el mismo elemento: 201 (0,5 %).
- Elementos `building=school`: 6949 en total; 6769 vias, 35 nodos y 145
  relaciones. De ellos, 201 tienen amenity educativa y 6748 no.

## Limites

- Las cifras describen el extracto con el SHA256 indicado y no la realidad
  educativa del pais.
- La seleccion es literal. No se deducen mayusculas, traducciones, variantes de
  escritura ni valores compuestos con punto y coma.
- No se confirma que un centro exista, este abierto, preste servicio o tenga
  matricula. No se leen horarios ni calendarios.
- Contar elementos unicos de OpenStreetMap no equivale a contar sedes reales
  unicas. No se detectan duplicados por nombre ni por proximidad.
- Las relaciones se cuentan pero no reciben coordenadas en esta ronda.
- OpenStreetMap puede tener datos incompletos, desactualizados, duplicados o
  con errores de etiquetado.

## Reproducir sin red

El PBF local es de solo lectura y no se exige para las pruebas. Los comandos
usan el Python del proyecto con pyosmium instalado.

```sh
python3 scripts/educacion/informe.py --pbf co.osm.pbf --salida scripts/educacion/informe.json
python3 scripts/educacion/nucleo.py autoprueba
node --test test/educacion.test.mjs
```

Para probar el lector XML sin PBF:

```sh
python3 scripts/educacion/informe.py --osm scripts/educacion/ejemplo.osm --salida "$TMPDIR/educacion-ejemplo.json"
```

`ejemplo.osm` es sintetico. Sus valores de nombre, contacto y horario cambian
en las pruebas y la salida no debe cambiar.
