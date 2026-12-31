# Calidad y profundidad

En Ajustes, Calidad alterna Automático, Básico, Medio y Alto. El ajuste manual fija el nivel y la resolución. El suavizado del contexto WebGL solo se elige al cargar. `quyca.gfx.v1` guarda el modo y el último nivel en este navegador, no la GPU. Cambiar la versión invalida la calibración. Sin almacenamiento también funciona.

`?nivel=basico|medio|alto|escritorio` prevalece sobre `?kwaliteit=laag|hoog` (medio o escritorio). No guarda la URL como preferencia. Elegir otro modo en Ajustes quita la imposición. `?test` ignora el almacenamiento y no adapta nada. En producción `ctx.quality` identifica el perfil del dispositivo, no el nivel elegido: el tráfico y la fauna todavía lo leen. Los cambios de `ctx.gfx` solo afectan el dibujo. La distancia de protección de peatones incluye 5 m de margen para los pasajeros.

Tras cargar la escena se omiten ocho cuadros y se evalúan ventanas de 1,2 s. El tiempo de GPU se consulta sin bloquear cada cuatro cuadros si está disponible. Se descartan intervalos disjuntos, cuadros de más de 150 ms y muestras de pestañas ocultas. Una cadencia estable de 30 Hz no basta para bajar. Sin temporizador, tras 3,6 s se hace una prueba: resolución mínima y, si hace falta, nivel básico, 2,4 s cada una. Si los fps suben, la GPU era el límite y la adaptación sigue; si no, se restaura todo y no se repite en 10 minutos. Una CPU lenta también puede dar 30 fps y no se detecta así. La resolución baja de 0,15 en 0,15; la recuperación empieza con pasos de 0,05 cada 8,4 s y se retrasa si falla. Bajar de nivel requiere otros 4,8 s al mínimo; subir requiere al menos 45 s de margen y 60 s desde la última bajada de nivel.

## Comparación local

Abrir `?nivel=medio&medir=1&diepte=log` y repetir cambiando solo `diepte`. Mantener la misma vista, orientación, hora, clima y estado de ahorro. Medir también después de calentar el teléfono. Medir rendimiento muestra las últimas 120 muestras válidas y la mediana de las últimas 30 consultas GPU. Copiar usa el portapapeles, sin envío de datos.

- `log` (predeterminado): conserva la precisión de la escena original. Los materiales modificados con `onBeforeCompile` conservan los bloques de profundidad de Three.js; el cielo de radio 10 km no escribe ni comprueba profundidad.
- `gewoon`: plano cercano a 40 cm fuera de la cabina y 8 cm dentro o en el agua. Plano lejano a 16 km, detrás de la cúpula y de la niebla. Bajo el agua se usan 150 m en los tres modos.
- `omgekeerd`: requiere `EXT_clip_control`; sin ella se usa `log`. El canvas medido tiene profundidad de 24 bits. Se dibuja en una textura D32F y se presenta con otro pase, dos triángulos y tráfico adicional de memoria. El destino no tiene multisampling, aunque el canvas lo tenga. Para comparar sin esa diferencia, fijar `medio`.

`node test/gfx.browser.mjs` comprueba D32F, mueve la cámara 1 mm sin avanzar la simulación y cuenta píxeles con cambio superior a 32 en algún canal. Incluye vía, tablero, playa con orilla, isla, noche e inmersión. No distingue por sí solo bordes de geometría y parpadeo. En la vista aérea de Chrome con ANGLE Metal (Apple M5), cambió aproximadamente el 0,9 % con `gewoon`, frente a 0 % con `log` y `omgekeerd`.

Medianas GPU en ms, escena inicial congelada, 125 consultas por caso y 20 cuadros previos de calentamiento en el mismo Mac:

| Vista | Base dcc5599 | log | gewoon | omgekeerd |
| --- | ---: | ---: | ---: | ---: |
| 1280 × 720, escritorio | 3,68 | 3,85 | 2,43 | 2,32 |
| 390 × 844, medio | 1,27 | 1,03 | 0,94 | 0,99 |

La mediana entre cuadros fue de 16,7 ms en todos los casos. Una ejecución con pantalla emulada no muestra el coste real de otro pase en una GPU móvil de teselas. Se mantiene `log` hasta comparar en Android de gama baja y media y en iPhone.

## Sombras y luz

Solo `escritorio` en computador activa el mapa solar de 2048 × 2048. Su centro sigue al jugador en pasos de un texel en los dos ejes del plano de luz (80 m). El terreno y las vías no proyectan sombra: se consultan sin desplazar la superficie según su normal. Al cambiar una animación, aplicar la misma transformación al material de profundidad. No incluir el contacto ni el vidrio en la silueta. El pase económico se prepara al dibujar la escena completa, con el destino de profundidad correspondiente.

En móvil, incluso en `alto`, el suelo y las vías comparten una máscara de contacto de 384 × 384 que se vuelve a pintar al desplazarse 16 m en un eje. Las aristas salen del lote lejano antes de liberar la geometría. No se alteran las alturas ni las colisiones. Se conserva la conversión de color del mar, los letreros y la interfaz, sin mapeo tonal global.

`node test/sombras.browser.mjs` comprueba la máscara móvil y compara la misma imagen con y sin sombras en los tres modos de profundidad. También verifica la matriz al girar y caminar, la ausencia de contacto duplicado bajo los peatones y el número de programas nuevos al apagar el mapa.

Comparación local de `cb1a1a6` y `930599d` en Chrome, ANGLE Metal, Apple M5 con batería y otra tarea en paralelo. Carrera 5A (2021, -4943), carrito mirando al norte, 08:00, despejado, `log`. Escena congelada, tres pares alternados por perfil, 25 cuadros de calentamiento y 140 intervalos por visita, con una sola consulta de GPU pendiente. Mediana de las medianas en ms:

| Perfil | GPU antes | GPU después | Intervalo antes | Intervalo después |
| --- | ---: | ---: | ---: | ---: |
| 1280 × 720, escritorio | 4,95 | 5,41 | 33,3 | 33,3 |
| 390 × 844, medio | 1,72 | 1,61 | 33,3 | 33,3 |

Las medianas de GPU se solapan (computador: 4,82 a 5,69 y 4,54 a 6,07 ms). La cadencia de 30 Hz limita la comparación. No se deduce una mejora en teléfonos físicos. Al desactivar las sombras por primera vez, la mediana de CPU para actualizar la luz y enviar ese cuadro pasó de 48,5 a 6,5 ms. La preparación pasa al arranque, no desaparece.
