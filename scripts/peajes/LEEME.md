# Peajes de Colombia (issue 184)

Capa de datos reproducibles y separada por licencia. No se publica ninguna base fusionada:
las fuentes oficiales y OpenStreetMap se comparan solo en memoria y el resumen se imprime
sin escribir vínculos.

## Fuentes

| Archivo | Fuente | Licencia | Corte |
|---|---|---|---|
| `scripts/peajes/datos/fuente/ani-7gj8-j6i3.json` | Agencia Nacional de Infraestructura, Tarifas de Peajes ANI, https://www.datos.gov.co/d/7gj8-j6i3 | CC BY-SA 4.0 | actualización 2026-09-02 |
| `scripts/peajes/datos/fuente/invias-68qj-5xux.json` | Instituto Nacional de Vías, Peajes, https://www.datos.gov.co/d/68qj-5xux | CC BY-SA 4.0 | actualización 2026-12-19 |
| `scripts/peajes/datos/osm-casetas.json` | © OpenStreetMap contributors, PBF local `co.osm.pbf` | ODbL 1.0 | corte 2026-12-30T21:21:26Z |

Las instantáneas oficiales piden solo columnas explícitas. Se excluyen `telefono_gr_a`,
`telefono_peaje`, `url_foto` y `responsable`. La extracción de OpenStreetMap omite
teléfonos, contacto, sitios web, direcciones e importes; solo conserva etiquetas de
selección, pago, operador y nombre.

El PBF local `co.osm.pbf` usado para la instantánea tiene 336.672.140 bytes y SHA-256
`053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`. La extracción se hizo con
pyosmium 4.4.0 (paquete `osmium`, Python 3.12.12). La salida registra ambos datos en
`archivo_origen_sha256` y `pyosmium_version`.

## Archivos derivados

- `scripts/peajes/datos/ani-tarifas.json`: 129 estaciones y 1228 tarifas con categoría y fecha
  propias. Hay 20 tarifas numéricas en cero y ninguna ausente o no numérica
  (`tarifas_sin_valor: 0`). La fuente no trae coordenadas, dirección ni estado; quedan nulos o
  desconocidos.
- `scripts/peajes/datos/invias-peajes.json`: 179 filas, 178 nombres únicos y 177 claves
  normalizadas. Usa `point` como coordenada porque `latitud` y `longitud` repiten el mismo
  valor en 145 filas. Conserva el sentido original y una dirección normalizada, el estado
  explícito y las 24 categorías con sus ceros. Ninguna tarifa falta o deja de ser numérica
  (`tarifas_sin_valor: 0`).
- `scripts/peajes/datos/osm-casetas.json`: 377 casetas (`barrier=toll_booth`, 368 nodos y
  9 vías) y 1 paso electrónico (`highway=toll_gantry`). Son 209 grupos a menos de 500 m.
  Incluye `archivo_origen_sha256` y `pyosmium_version`.

## Reproducir

```sh
node scripts/peajes/descargar.mjs
python scripts/peajes/osm_peajes.py RUTA/co.osm.pbf scripts/peajes/datos/osm-casetas.json
node scripts/peajes/procesar.mjs
node scripts/peajes/vincular.mjs
node --test test/peajes.test.mjs
```

`descargar.mjs` comprueba la licencia y la atribución de la API antes de guardar y usa
paginación con selección explícita. `osm_peajes.py` necesita `pyosmium` y lee el PBF en dos
pasadas con filtros para no cargar el país en memoria; guarda el SHA-256 del PBF y la versión
de pyosmium en la salida.

## Decisiones y límites

- No se inventan coordenadas, direcciones ni estados. En Invías el estado solo se marca
  cuando el nombre dice `NO OPERATIVO` (2) o `SINIESTRADA` (1); las otras 176 quedan
  desconocidas. Hay 16 filas sin sentido y 6 con las 24 tarifas en cero.
- Una tarifa ausente, vacía o no numérica queda en `null` y se cuenta en `tarifas_sin_valor`;
  solo un número igual a cero cuenta como cero real (`tarifas_en_cero`). Una estación con
  tarifas nulas no se clasifica como `tarifas_todo_cero`. En las fuentes actuales no hay
  tarifas ausentes ni no numéricas.
- Las coordenadas inválidas o fuera de rango lanzan un error explícito en `haversine`,
  `agrupar500`, `vincular` y en las funciones equivalentes de `osm_peajes.py`. `vincular`
  también falla si la instantánea no trae casetas, en vez de comparar contra una lista vacía.
  `agrupar500([])` devuelve una lista vacía.
- Para ANI, `dispersion_m` es la distancia máxima entre las casetas de OpenStreetMap del mismo
  grupo de nombre (dispersión). Para Invías, `distancia_m` es la distancia a la caseta más
  cercana del grupo. Son medidas distintas y no se mezclan.
- `Río Blanco` tiene una discrepancia de 0.085 grados entre `point` y las columnas
  latitud/longitud; se usa `point` y se registra el aviso. `SUPIA` y `SAN PEDRO` aparecen
  dos veces con administración o sede distinta.
- Los conteos de las fuentes no coinciden con la prensa: ANI tiene 129 estaciones en su
  tabla de tarifas, no 137; Invías tiene 179 filas con 50 de INVIAS, 102 de ANI, 20 de
  departamentos, 1 de municipio, 1 de distrito y 5 sin administrador.
- El vínculo local es conservador. Para ANI se acepta un nombre único en Invías solo si su
  administrador también es ANI (95 casos); 12 coinciden con otro administrador, 2 son
  duplicados y 9 no tienen vínculo. Para Invías se acepta el nombre normalizado dentro de
  2 km y en un solo grupo de 500 m (135 casos); 23 conflictos de nombre a menos de 500 m,
  6 vecinos sin nombre y 15 sin caseta cercana quedan como avisos, sin forzar una pareja.
- OpenStreetMap tiene 328 casetas con nombre y 49 sin nombre; 93 claves se repiten por
  carriles o recintos del mismo sitio. La instantánea se hizo con el PBF local del
  30 de diciembre de 2026; la cifra de prensa del 1 de enero de 2027 puede variar.
