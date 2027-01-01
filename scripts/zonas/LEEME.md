# Agregados nacionales de zonas

Cálculo sin red a partir de un PBF local de Colombia. Solo usa las cinco categorías encargadas:

| Categoría | Etiqueta exacta |
|---|---|
| `parque` | `leisure=park` |
| `zona_juegos` | `leisure=playground` |
| `reserva_natural` | `leisure=nature_reserve` |
| `parque_nacional` | `boundary=national_park` |
| `jardin_botanico` | `garden:type=botanical` |

## Qué separa

- **Geometría estructural:** nodo, vía abierta, vía cerrada o relación. En las relaciones el `type` es texto libre, así que se agrupa en una lista fija: `multipolygon`, `boundary` y `site`; cualquier otro valor cuenta como `otro` y la ausencia como `sin_tipo`. Nunca sale el valor original. No se resuelven anillos, áreas, intersecciones ni contención geométrica.
- **Superposición explícita:** elementos que llevan más de una de las cinco etiquetas en el mismo objeto. Se informa el total y las combinaciones. No es una medida de superposición espacial.
- **Elementos únicos:** suma de categorías menos las repeticiones de las combinaciones explícitas.

## Qué no hace

- No publica identificadores, nombres, contactos, coordenadas ni ubicaciones individuales.
- No lee ni infiere condiciones de acceso, horarios, uso público ni permisos.
- No integra los datos en el juego ni consulta otras fuentes.
- No fija una fecha de extracción: usa la fecha de la cabecera del PBF. El SHA-256 se calcula sobre el archivo.
- No carga el país entero en memoria: recorre el PBF en streaming con pyosmium y descarta las etiquetas que no pertenecen al alcance.

## Fuente y licencia

- Fuente declarada: Geofabrik, extracto de Colombia, `https://download.geofabrik.de/south-america/colombia-latest.osm.pbf`.
- Datos: © OpenStreetMap contributors, ODbL 1.0, `https://www.openstreetmap.org/copyright`.
- **La fuente es una suposición fija, no se deduce del archivo.** El script declara proveedor, archivo, atribución y licencia como constantes y no comprueba de dónde viene el PBF que recibe. Del archivo solo se leen la fecha de la cabecera y el SHA-256. Quien ejecute el script con otro extracto debe saber que la declaración de fuente no corresponde y ajustarla.
- El archivo `agregados.json` guarda la fecha de la cabecera del PBF y el SHA-256 del extracto usado.

## Reproducir

Requiere Python 3 con pyosmium y un PBF local de solo lectura.

```sh
python scripts/zonas/agregados.py co.osm.pbf scripts/zonas/agregados.json
node --test test/zonas.test.mjs
```

La prueba de Node no necesita el PBF ni pyosmium. Ejecuta `reglas.py` con casos sintéticos por entrada estándar, comprueba las invariantes de `agregados.json` y revisa que no aparezcan claves de datos individuales. Las vías sintéticas llevan `refs` y el cierre se deduce con la misma función `via_cerrada` que usa el lector del PBF, así que la regla de cierre queda probada en sus bordes: menos de cuatro nodos, cuatro o más sin volver al inicio, y vuelta al inicio.

## Limitaciones

- Son recuentos de elementos de OSM, no de lugares únicos ni de superficies. Pueden existir objetos repetidos, anidados o mal etiquetados.
- Una vía cerrada se detecta por sus referencias de nodos: al menos cuatro nodos y el mismo nodo al inicio y al final. No se valida que forme un área correcta. La definición vive en una sola función, `via_cerrada` en `reglas.py`.
- El `type` de una relación se agrupa en la lista fija; no se distinguen otros tipos de relación entre sí.
- La superposición solo es explícita por etiquetas simultáneas. Dos objetos distintos que se cruzan o se contienen no se cuentan aquí.
- El extracto puede estar incompleto en bordes y refleja la fecha de su cabecera.
