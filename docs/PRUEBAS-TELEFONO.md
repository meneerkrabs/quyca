# Probar en teléfonos reales

Para los issues #2, #44, #45 y #46. Hace falta un Android económico, un Android de gama media y un iPhone, con la pantalla de medición de Ajustes (o `?medir=1`). Nada se envía solo: la pantalla solo copia al portapapeles y los resultados se pegan en un comentario del issue #2.

## 1. Preparación (5 minutos por teléfono)

- Navegador al día (Chrome en Android, Safari en iPhone), batería por encima del 50 %, otras apps cerradas, mismo horario y mismo lugar para poder repetir.
- Anota modelo, sistema, navegador y el nombre de la GPU que muestra la última línea de la pantalla de medición.
- Abre `https://quyca.world/?medir=1`. En Ajustes, Calidad debe estar en Automático. No cambies el nivel a mano durante la medición.

## 2. Arranque y nivel elegido (3 minutos)

1. Abre el juego desde cero (pestaña nueva) y espera a poder caminar.
2. Anota el nivel que eligió el juego (Básico, Medio o Alto), la resolución de la primera línea, fps, p50, p95, GPU y draw calls después de 30 segundos quieto.
3. Toca `Copiar` y pega el texto en tus notas.
4. Cierra y vuelve a abrir: el nivel debe ser el mismo. Anota si cambió.

## 3. Ruta fija (5 minutos)

Recorre siempre lo mismo: camina desde el letrero de Spratt Bight hasta la vía, alquila un carro o una moto en Taller Brisa, conduce por la vía circunvalar hasta San Luis, baja y camina por la playa.

- Cada minuto anota el nivel y la resolución (pantalla de medición abierta un momento) y si la imagen dio tirones.
- Anota el calor (cómo notas el teléfono en la mano) y la memoria (si la pestaña se recarga sola o el navegador la cierra).
- Al terminar, escribe cuál fue la parte más lenta (carga, ciudad, conducir, playa, mar, baile, fútbol).

## 4. Controles táctiles (2 minutos)

Con el juego a pie y en vehículo: palanca, botones de acción, subir y bajar, vista, mapa y baile o fútbol si están cerca.

- ¿Responde la palanca desde el primer toque en todo el borde?
- ¿Cabe la mano sin tapar la vista? ¿Algún botón se pulsa sin querer?
- Anota el tamaño de pantalla y cualquier fallo con la fecha.

## 5. Profundidad (#45), antes y después

Con el mismo teléfono, la misma hora del día (12:00) y el mismo lugar, abre tres veces con `?nivel=medio&medir=1&diepte=log`, luego `diepte=gewoon` y luego `diepte=omgekeerd`. En cada una, quieto 30 segundos en el centro y 30 segundos mirando la playa desde la vía.

- Anota GPU, p50 y p95 en cada modo.
- Busca parpadeo (superficies que vibran o rayas) en vías, playa, mar, dentro del vehículo y en la vista alejada del mapa.
- Si un modo no mejora la GPU o parpadea, se queda `log` y se documenta.

## 6. Terreno por bloques (#46)

Abre `?medir=1` en los tres puntos de medición y anota triángulos y draw calls de la pantalla:

| Punto | URL |
| --- | --- |
| Centro | `https://quyca.world/?medir=1&plek=12.58468,-81.69640&stand=voet` |
| Norte | `https://quyca.world/?medir=1&plek=12.58301,-81.69757&stand=voet` |
| San Luis | `https://quyca.world/?medir=1&plek=12.53051,-81.70864&stand=voet` |

Al caminar entre el centro y el norte, mira si aparece una grieta o un salto visible donde el terreno cambia de detalle.

## 7. Resultados

Copia esta tabla en un comentario del issue #2, una fila por teléfono:

| Teléfono | GPU | Nivel elegido | fps / p50 / p95 quieto | GPU ms (log, gewoon, omgekeerd) | Triángulos (centro, norte, San Luis) | Calor | Memoria | Parte más lenta |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

Marca también qué falló y con qué versión del juego (la fecha de la prueba basta).
