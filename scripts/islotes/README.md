# Islotes

Recuentos agregados de los elementos de OpenStreetMap con `place=island` y `place=islet` en el PBF local de Colombia. Es un script aislado: no se integra en el juego y no modifica `data/`.

## Uso

```sh
# Defina PBF con la ruta al extracto de Colombia. Se requiere pyosmium.
python3 scripts/islotes/contar.py "${PBF:?Indique la ruta del extracto}"
```

El script lee el archivo con pyosmium y `locations=False`, sin cargar coordenadas, y solo escribe un informe JSON en la salida estándar. No usa la red.

## Recuentos

Para cada valor de `place` (`island` e `islet`) separa:

- `nodo`: nodos con esa etiqueta.
- `via_abierta`: vías cuyo primer y último nodo son distintos.
- `via_cerrada`: vías cuyo primer y último nodo coinciden.
- `relacion_multipoligono`: relaciones con `type=multipolygon` y esa etiqueta `place`.

Cada fila informa `total`, `con_nombre` y `sin_nombre`. La presencia de nombre se decide únicamente con la clave exacta `name` en las etiquetas; no se usan `name:*`, `official_name` ni variantes. Una clave `name` vacía cuenta como presente. El informe no contiene nombres, identificadores, posiciones, límites ni afirmaciones de acceso.

## Informe

Además de `recuentos` y `total`, el informe trae la trazabilidad del archivo:

- `sintetico`: `false` cuando se leyó un PBF del disco; `true` en la salida de `--entrada-json`.
- `fuente`, `url_fuente`, `publicador`, `atribucion`, `url_atribucion`, `licencia`, `url_licencia`: solo en un informe real. La salida sintética informa `fuente: sintetico` y no trae estos campos.
- `archivo`: nombre del archivo leído, sin directorio. En la salida sintética es siempre `prueba.osm.pbf`.
- `fecha_pbf`: fecha de la cabecera del PBF (`osmosis_replication_timestamp` o `timestamp`), como instante UTC estricto y real con formato `AAAA-MM-DDTHH:MM:SSZ`. No se acepta una fecha manual ni se usa la fecha del sistema.
- `sha256`: SHA-256 del archivo leído, 64 caracteres hexadecimales en minúscula.

La fecha y el SHA se validan con las mismas reglas en ambos modos. El script no puede comprobar el origen del archivo que recibe: quien lo ejecute responde de que sea el extracto indicado. Los mensajes de error nunca incluyen rutas ni valores recibidos.

## Resultado del extracto de Colombia

Informe real (`sintetico: false`). Fecha de cabecera: `2026-12-30T21:21:26Z`. SHA-256: `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`.

Se contaron 3.759 elementos, no islas únicas: 404 con `place=island` y 3.355 con `place=islet`. Por categoría: 62 nodos, 3.602 vías cerradas, ninguna vía abierta y 95 relaciones multipolígono. En 449 elementos aparece la clave `name` y en 3.310 no aparece. No se verificó el contenido de esa clave.

## Fuente y licencia

- Fuente: extracto de Colombia de Geofabrik, <https://download.geofabrik.de/south-america/colombia.html>.
- Datos: © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright>, ODbL 1.0, <https://opendatacommons.org/licenses/odbl/1-0/>.
- Fecha: se lee de la cabecera del PBF (`osmosis_replication_timestamp` o `timestamp`).
- Integridad: el SHA-256 se calcula sobre el PBF indicado.

Los recuentos no validan geometrías ni etiquetas: incluyen duplicados y errores de mapeo. No sirven para afirmar límites marítimos ni condiciones de acceso.

## Pruebas

```sh
# El intérprete sale de QUYCA_PYTHON o, si no está definida, de python3 del PATH.
# Para ejecutar también la prueba del PBF, apunte a un intérprete con pyosmium:
QUYCA_PYTHON=/ruta/al/python node --test test/islotes.test.mjs
```

Las pruebas generan sus propios datos y no leen ningún extracto:

- `--entrada-json` lee por la entrada estándar un objeto con `cabecera` (`timestamp` y `sha256`) y `elementos`, ambos sintéticos. Su salida se marca con `sintetico: true` y `fuente: sintetico`, no reclama la fuente Geofabrik ni la licencia de los datos reales, y no sustituye la lectura del PBF. Ignora cualquier campo `archivo` de la entrada e informa siempre `prueba.osm.pbf`.
- La prueba del PBF escribe un doble controlado con pyosmium en un directorio temporal y comprueba la ruta real: fecha de cabecera, SHA del archivo, fuente, licencia y recuentos. Si el intérprete no tiene pyosmium, esa prueba se omite con un mensaje explícito y las demás siguen ejecutándose.
- La fecha y el SHA de prueba son inventados y no proceden del extracto real. Los mensajes de error se comprueban sin rutas ni valores recibidos.
