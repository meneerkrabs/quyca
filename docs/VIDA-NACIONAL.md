# Vida en la calle del continente (#242)

Prueba local. No es un aforo, una predicción del tránsito ni una reproducción de habitantes reales. La simulación es individual; no circulan identificadores de estas personas ni de sus vehículos por la red. No se serializan en la partida.

## Mapa y movimiento

* Cada bloque con `datos` contribuye sus segmentos dirigidos. Los duplicados guardan una cuenta de referencias. La baja de un bloque no quita un segmento todavía presente en otro. La búsqueda de una salida tiene un presupuesto de 90 visitas y no repite arcos. Después de la apertura se reanuda con una cuota de diez enlaces por paso. No se publica una trayectoria parcial. El trabajo ordinario se reparte entre fotogramas (256 operaciones de altas o bajas y 320 arcos de muestra). Solo se consume la cola completa antes de presentar el destino inicial o un viaje confirmado.
* Se enlazan vértices compartidos, no simples intersecciones de proyecciones. Con rasantes, la clave incluye la altura redondeada en intervalos de 2 m y la pose interpola la altura original sin redondear. Sin la capa opcional, solo hay banderas de obra para distinguir vértices interiores y altura del mundo. No se deducen pasos elevados nuevos ni accesos sin vértice común. Los extremos de las obras sin perfil y cotas próximas al límite de un intervalo pueden ser ambiguos.
* En el continente `carriles.js` calcula una trayectoria antes del alta. Muestrea las rectas y los enlaces cúbicos en metros, comprueba ancho, radio de giro, muros y disponibilidad de terreno. En curvas cerradas comprueba también las esquinas. Por debajo de 4,6 m ambos sentidos comparten el eje. Se aprovechan ensanches existentes para rodear un obstáculo parado, sin añadir superficie transitable. Un retorno necesita el arco opuesto de la misma vía y espacio para el semicírculo y los voladizos. Si ya no cabe el desvío desde la posición actual, se puede retroceder por el recorrido anterior hasta el punto de separación. En cada paso se vuelven a comprobar los contactos.
* `calle.js` indexa las muestras en celdas de 6 m. En orden de admisión se registran los metros de entrada y de liberación de los conflictos en intervalos de 4 m. También se intenta prolongar la salida si se acerca el jugador. Los turnos vencen tras ocho segundos más la aproximación estimada a 3 m/s, con un tope de 90 s de simulación. Se invalidan al salir, cambiar de trayectoria, parar durante un segundo, perder el arco o dar de baja al titular. El jugador tiene prioridad cero y anuncia su trayectoria manual o automática cada 150 ms. El orden de admisión es estricto: si A espera un turno de B, el identificador de B es menor que el de A. Por transitividad un ciclo exigiría un identificador menor que sí mismo. `test/turnos-nacionales.test.mjs` comprueba 10000 pares generados y las causas de caducidad. Esto descarta ciclos de turnos, no bloqueos físicos entre carrocerías. El paso usa los dos ejes para orientar la carrocería y anticipa los límites de velocidad de las curvas. San Andrés conserva su conductor de `life/traffic.js`.
* El automático continental busca por arcos dirigidos, conserva el coste de los enlaces por tipo de vehículo y vuelve a comprobarlos al armar el recorrido. Informa «Sin ruta» si no consigue conectarlo y «Ruta bloqueada» si un contacto impide avanzar más de 17 s. La interfaz pide una alternativa si la meta no conecta: avisa antes de salir y elige entre las proyecciones libres verificadas. No se garantiza el óptimo continuo. La prueba de viajes no acepta alternativas como éxitos. La reserva de la parada no equivale a reservar todo el viaje. No se ha demostrado que el acceso desde la posición inicial hasta el primer punto del carril sea siempre viable.
* El alta fuera del arranque exige al menos 81 m y quedar fuera del cono de cámara. La baja normal requiere más de 80 m, estar fuera del cono y, además, haber terminado la trayectoria, perdido el arco o superado los 290 m. No hay baja por tiempo de espera. Se mantiene el contador histórico `retiros` para cualquier baja tras más de 18 s inmóvil hasta los 290 m. La prueba sin cámara solo comprueba el radio y no certifica el encuadre.
* La vista recibe vehículos y peatones con coordenadas nacionales y resta el origen de dibujo. Carro, taxi, moto y bus emplean los modelos compartidos. Los demás son representaciones provisionales: carga sobre la base de bus, barras de color para chiva, cubierta y repuesto sobre camioneta, cabina de tres ruedas aproximada sobre el carrito y bicicleta de piezas instanciadas. No son reproducciones de modelos comerciales. El camión y la chiva comparten la física del bus; la bicicleta usa el controlador de moto con crucero de 4,2 m/s. Falta separar sus conductas de servicio.

## Estimaciones de diseño

* Urbanización `u` = mínimo de 1 y número de edificios locales dividido por 150. Meta de vehículos: 6 con una principal cercana y 2 sin ella, más `18u`. Personas: `1 + 35u` entre las 6 y las 19, `1 + 28u` el resto del día. Multiplicadores: calidad baja 0,6; de 22 a 5 horas 0,19; lunes a viernes de 6 a 9 y 16 a 19 horas 1,25; domingo fuera de madrugada 0,77. Se redondea al entero más próximo. Los topes, horarios y radios son estimaciones. Son objetivos, no garantías de visibilidad.
* `mezcla` usa umbrales de una muestra uniforme, con prioridad para vías estrechas, luego Eje Cafetero, costa y extremo sur, vías rurales y principales. Los rectángulos de latitud y longitud son aproximaciones regionales, no fronteras administrativas. La clase de vía y el ancho limitan los vehículos grandes. No se usan atributos físicos de ninguna persona para decidir su conducta.
* En las fachadas locales se descartan lugares cerrados o por revisar antes de consultar `calle()`. No se identificó un horario comercial verificado por puerta en la capa continental. `afluencia` estima el horario por formato: colegio en días hábiles de 6 a 8 y 12 a 16, templo de 6 a 19 con más peso el domingo, terminal con mayor actividad de 4 a 23, comercio de 8 a 20. Se favorecen frentes próximos. Solo se entra por el eje del frente; la persona conserva su instancia detrás del muro y vuelve al andén. No hay sincronización con los personajes del interior.
* Los peatones emplean el cruce negociado de la isla, pausas, gestos y bandejas de venta. El vestuario usa la altitud como aproximación del clima (ropa ligera por debajo de 900 m y otra paleta por encima de 2.000 m). No se infieren oficio, peligro ni identidad de la apariencia. No se añadieron voces, agresiones ni sucesos en colegios.

## Cómo medir

`node --test test/vida-nacional.test.mjs` y, tras construir, `node test/vida-nacional.browser.mjs`. Para repetir las doce muestras, guardar el [índice nacional](https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/indice.json) y las teselas a menos de 500 m de las coordenadas de `scripts/medir-vida-nacional.mjs`, conservando sus rutas `archivo`. Ejecutar `node scripts/medir-vida-nacional.mjs DIRECTORIO`. Se comprueba el SHA-256 de cada tesela. Las coordenadas rurales se ajustan al vértice más próximo de una principal o trocha, respectivamente.

Cada muestra usa 36.000 pasos de 50 ms, martes a mediodía, con el controlador automático que solicita destinos cercanos. Una ruta solicitada no implica una llegada. Se ensaya la red local de las teselas base con edificios y relieve, sin capas opcionales ni descargas durante el ensayo. La prueba es distinta de recorrer el país con el trabajador y el renderizador activos. La velocidad es el desplazamiento del centro por segundo, incluyendo ceros, redondeado a centésimas. Inmovilidad: menos de 0,15 m/s. Solapamiento: pares de cajas de vehículos por paso. Fuera: muestras en que el centro rebasa el semiancho lateral del eje asignado. Altas y bajas: cambios de identidad dentro de 80 m después de iniciar. Adelantamientos: motos y bicicletas que pasan por completo a otro vehículo en el mismo arco, con el criterio de `medir-trafico.mjs`. Una vía dividida en arcos cortos reduce la posibilidad de contabilizar un adelantamiento.

## Prueba de navegador

En el inicio móvil de Bogotá a las 12, nivel medio, se midieron dos series de cien fotogramas. Se cronometró además un paso manual de 33 ms simulados entre fotogramas. En `060c0fb` (carga a un minuto 18,72), p50/p90/p99 del paso en ms: 0,2/0,3/0,3 y 0,2/0,2/0,3. Con la calle (`882e49c`, carga 24,20): 0,6/0,8/1,3 y 0,7/0,9/1,1. El intervalo entre fotogramas pasó de 16,7/16,8/16,9 en ambas series a 16,6/17,3/17,9 y 16,7/17,3/17,6. No es una comparación a carga constante.

En la misma posición, 36.000 pasos manuales de 100 ms con un fotograma real cada 60 pasos. Tras recolección de basura, página más trabajadores y bytes declarados por los lotes del mundo: 55,06 MB al abrir, 57,30 MB a los diez minutos simulados y 57,88 MB al terminar (máximo muestreado 58,13 MB). No es memoria residente de Chrome ni una hora de reloj. El paso más lento de esta serie fue de 17 ms: no se ha probado la ausencia de tirones.

## Resultado local de los recorridos (#242)

Revisión de ejecución `882e49c`, datos de 2026-12-30. El ensayo **no cumple** el requisito de circulación continua. El automático puede volver a pedir destino sin conseguir avanzar. El máximo no es una media; hay filas que permanecen detenidas casi todo el ensayo. El radio de protección no se redujo para ocultar esos casos.

| Zona | km del jugador | p50 m/s | Inmóvil máx. s | Pares solapados | Fuera | Altas/bajas <80 m | Pasos de motos y bicis |
|---|---:|---:|---:|---:|---:|---:|---:|
| Bogotá | 1.51 | 0.00 | 1609.00 | 0 | 0 | 0 | 7 |
| Medellín | 0.12 | 7.00 | 18.00 | 0 | 0 | 0 | 57 |
| Cali | 0.55 | 7.00 | 1750.45 | 0 | 0 | 0 | 31 |
| Barranquilla | 3.35 | 4.28 | 1250.75 | 0 | 0 | 0 | 48 |
| Cartagena | 0.54 | 0.00 | 1764.95 | 0 | 0 | 0 | 52 |
| Bucaramanga | 0.05 | 7.00 | 1797.60 | 0 | 0 | 0 | 28 |
| Pasto | 8.92 | 7.00 | 18.00 | 0 | 0 | 0 | 25 |
| Leticia | 8.16 | 5.50 | 515.05 | 0 | 0 | 0 | 57 |
| Salento | 0.72 | 4.20 | 18.00 | 0 | 0 | 0 | 2 |
| Villa de Leyva | 3.40 | 7.00 | 738.15 | 0 | 0 | 0 | 3 |
| La Línea | 0.30 | 7.70 | 1724.05 | 0 | 0 | 0 | 3 |
| Llanos | 1.93 | 0.00 | 1480.10 | 0 | 0 | 0 | 0 |

La ausencia de solapamientos en la tabla se refiere solo a las cajas de la flota, no a peatones, jugador ni fachadas. El contador de aparición no detecta recortes de la cámara. No se puede afirmar paridad de velocidad y adelantamientos con la isla. La muestra local de Bogotá y la de la vía rural no garantizan tráfico visible desde cualquier cámara. En una captura de Cartagena un vehículo tapó momentáneamente la cámara y en la vía de montaña sin rasantes las ruedas no siempre parecen apoyadas. Las series de imágenes son demasiado cortas para asegurar que no haya deslizamiento de los pies.
## Diagnóstico de la cola y nueva prueba local

Base `a357bb7` con `suavidad` incorporada en `8bb648b`. Para identificar el último freno se registró la causa antes de cambiar la circulación. Un número identifica otro conductor, no una vía; `p` identifica un peatón. La tabla indica lo observado al final, no atribuye toda la espera a la última causa. «Maniobra» no distingue todavía cesión, reversa, fin del grafo o falta de espacio para retornar. No se demostró una fusión de calzadas paralelas ni un ciclo cerrado de cesiones en esos casos.

| Sitio | Cadena de espera original con automático |
|---|---|
| Bogotá | 169 → 90 → 144 → 141 → 122 → 98 → jugador; 126 → 123 → muro; 120 → 99 en maniobra. |
| Medellín | 1001 → 1006 en maniobra a 247 m. Sin fila persistente en la muestra original, aunque el automático apenas avanzó. |
| Cali | 37 contra muro en vía de 4 m, a 5 m del jugador. |
| Barranquilla | 598 → 485 → 368 → jugador; 308 también ante el jugador. |
| Cartagena | 51 → 32 → 6 → 38 → 52 → 4 → 23 → 1 → 3 → 29 → 18 en maniobra; 91 → 352 en el límite de la calzada. |
| Bucaramanga | 1 → p7; 2 → 3, el siguiente paso de 3 salía de una vía de 5 m. |
| Pasto | Sin espera superior a 8 s al cierre. |
| Leticia | 764 → 766 → 750 en maniobra; 761 y 763 ante el jugador. |
| Salento | 299 en maniobra a 288 m. Sin fila persistente en la muestra original. |
| Villa de Leyva | 508 y 518 → 481 en maniobra; 847 → 826 → 827 → 817 → 797 → 793 → 783 → 740 → 707 → 704 → 697 → jugador. |
| La Línea | 6 en el límite geométrico de un tramo de 9 m a 4 m del jugador. |
| Llanos | 8 y 13 frente al jugador en una trocha de 3 m. No cabe el mismo desvío que en una avenida. |

Reproducción: `node scripts/medir-vida-nacional.mjs directorio 36000 715 local`. Sustituir la semilla por 136 y 120. La semilla de población no cambia el perfil asignado a un mismo identificador. `fijo` omite la actualización del jugador. `viaje` ensaya un solo destino de 2030 a 2250 m en línea recta, con vías y edificios en un radio de 2600 m, hasta 24 candidatos y solo las teselas ya disponibles. No es una prueba de descarga en marcha ni una búsqueda exhaustiva. `pendiente` mide distancia recta al objetivo; los km de trayectoria no prueban llegada. Tanto el radio local de 470 m como los ceros de velocidad, las cajas de la flota y el límite de 80 m se conservan. Ahora se comprueba además que haya altura finita en el área cargada.

La bisectriz y la anticipación resuelven la esquina corta de la prueba unitaria, no todos los giros. El desvío no concede permiso para atravesar el coche del jugador. El cambio de cámara protege la posición real de la lente tras la amortiguación. Suavizar el rumbo de la vista no interpola toda la trayectoria física. La detección de ciclos de admisión no es un árbitro global de prioridades. No se garantiza la salida de una fila atrapada.
### Resultado de `de5de14` (no publicar)

Cada terna sigue el orden 715 / 136 / 120. Velocidad e inmovilidad corresponden al recorrido local. Retiros suma las tres semillas. Fijo muestra la espera máxima en segundos con el jugador inmóvil, semilla 715. Viaje muestra los kilómetros efectivamente recorridos hacia una sola meta lejana con esa semilla. No sumar los retiros de los ensayos auxiliares a los de la terna.

| Sitio | p50 m/s | Máximo s | Retiros | Fijo s | Viaje km | Resultado del viaje |
|---|---|---|---:|---:|---:|---|
| Bogotá | 0 / 0 / 0 | 1483.55 / 1567.4 / 1492.95 | 143 | 1666.9 | 2.07 | Ruta bloqueada |
| Medellín | 4.2 / 3.11 / 6.77 | 1589 / 1588.1 / 1137.2 | 513 | 1795.15 | 2.81 | Ruta bloqueada |
| Cali | 7 / 7 / 7 | 18 / 1752.05 / 1754.05 | 416 | 1020.5 | 2.84 | Llegaste |
| Barranquilla | 3.39 / 0.26 / 4.23 | 1766.95 / 1779.05 / 1795.95 | 516 | 1783.8 | 3.00 | Llegaste |
| Cartagena | 0 / 0 / 0 | 1765.05 / 1751.95 / 1761.55 | 234 | 18 | 0.63 | Ruta bloqueada |
| Bucaramanga | 7 / 7 / 7.26 | 1798 / 1798 / 1797.9 | 72 | 1798 | 0.05 | Ruta bloqueada |
| Pasto | 7 / 7 / 7 | 32.35 / 28.35 / 21.55 | 133 | 1792.7 | 2.38 | Ruta bloqueada |
| Leticia | 5.38 / 5.13 / 0.19 | 567.05 / 975.1 / 1757.25 | 259 | 743.9 | 0.94 | Ruta bloqueada |
| Salento | 4.2 / 5.62 / 4.2 | 18 / 1798.75 / 18 | 399 | 18 | 0.94 | Ruta bloqueada |
| Villa de Leyva | 7 / 7 / 7 | 1220.05 / 1509.25 / 1338.65 | 278 | 1780.95 | 0.00 | Ruta bloqueada |
| La Línea | 0 / 0 / 0 | 1744.75 / 1753.8 / 1749.45 | 0 | 1794.1 | 3.60 | Llegaste |
| Llanos | 0 / 0 / 0 | 1306.45 / 1723.9 / 1710.05 | 1 | 1789.05 | 0.00 | Sin destinos a 2 km en los bloques cargados |

Solo 6 de 36 recorridos cumplen tiempo y velocidad. Solo Pasto los cumple tres veces. No se detectaron solapamientos de cajas entre vehículos de la flota, centros fuera del semiancho ni altas o bajas bajo 80 m. Hubo 2964 retiros de emergencia. El ensayo local no modela el encuadre, así que no demuestra que esos retiros estuvieran fuera de la vista. En Medellín el máximo empeora de 18 a 1589 s con la semilla 715; en La Línea la mediana cae de 7,7 a cero. En Cali la mejora de la primera semilla no se repite. En Pasto la meta lejana quedó a unos dos metros, pero el automático informó bloqueo; no se cuenta como llegada.

En la prueba fija los conductores 72 en Bogotá, 5 en Medellín, 4 y 63 en Barranquilla, 5 en Pasto, 653 en Leticia, 3 en Villa de Leyva, 1 en La Línea y 2 en Llanos esperaban al jugador al cierre. En Medellín el 2 esperaba al peatón 1 y en Villa de Leyva el 16 al peatón 7. En Cali el 346 esperaba al 343, detenido por geometría, y en Bucaramanga se detuvo el 3 por el mismo motivo. En Cartagena y Salento el máximo fijo fue 18 s. Mover al jugador cambia la población y las rutas, no solo la obstrucción: no restar una prueba de la otra para estimar un efecto causal.

Los cuatro controles de San Andrés coinciden con la base salvo los tiempos de CPU. Pasaron 468 pruebas unitarias, guard, compilación, humo estricto, 52 pruebas de navegador y el parque. Máximos del humo móvil: 74 llamadas, 171551 triángulos, 149,9 MB. El parque móvil llegó a 40 llamadas, 248001 triángulos y 117373770 bytes en los ciclos. En las seis escenas móviles con rasantes, máximos iniciales de 39 llamadas y 358307 triángulos. La toma lateral de La Línea sobre `trunk` con perfil no mostró el vuelco anterior; las muestras de suelo a izquierda y derecha de cada eje coinciden. No se certifica el contacto de cada rueda durante todo el recorrido. Las tomas cortas no prueban visibilidad continua en Bogotá ni ausencia de oclusiones en todas las situaciones.

## Recorridos en carriles, revisión `91981eb` (no publicar)

Datos base sin rasantes opcionales. `node scripts/medir-vida-nacional.mjs DIRECTORIO 36000 715 sin`; repetir con `fijo` (jugador sobre la vía, sin actualizar el controlador), `local` (solicitudes del automático) y semillas 136 y 120. El modo `sin` omite el contacto de la flota con el jugador pero conserva el centro de población y la simulación de peatones. `cobertura` mide arcos dirigidos completos con al menos un enlace de salida para un auto de la flota, no calles únicas ni kilómetros de ruta conectada. `viaje` usa solo 715. En los tres ensayos de 30 minutos cada celda indica **mediana en m/s:máximo inmóvil en s**, en orden 715 / 136 / 120. Bajas: suma de las tres semillas por modo, sin / fijo / local. Última columna: aviso y km recorridos, no distancia inicial.

| Lugar | Arcos | Sin | Fijo | Local | Bajas | km locales | Viaje (km) |
|---|---|---|---|---|---|---|---|
| Bogotá | 535/939 (57.0 %) | 7.77:5.55 / 7.75:1.90 / 7.78:5.60 | 7.77:5.55 / 7.75:1.90 / 7.78:5.60 | 7.68:1679.90 / 7.86:7.70 / 7.70:1673.40 | 0 / 0 / 0 | 0.52 / 0.52 / 0.52 | Ruta bloqueada (3.93) |
| Medellín | 644/938 (68.7 %) | 7.93:11.50 / 8.01:23.60 / 8.03:36.15 | 7.93:11.50 / 8.01:23.60 / 8.03:36.15 | 7.78:14.95 / 7.54:1473.30 / 7.44:1468.95 | 0 / 0 / 1 | 3.08 / 2.95 / 2.95 | Llegaste (5.00) |
| Cali | 525/772 (68.0 %) | 7.69:341.90 / 7.85:3.25 / 7.68:673.25 | 7.77:15.45 / 7.73:23.95 / 7.74:672.55 | 7.84:887.45 / 7.89:26.10 / 7.85:12.15 | 0 / 0 / 0 | 0.13 / 0.13 / 0.13 | Ruta bloqueada (0.34) |
| Barranquilla | 500/866 (57.7 %) | 8.06:1253.95 / 8.30:29.15 / 8.24:14.20 | 8.10:1367.10 / 8.16:27.35 / 8.25:9.60 | 7.97:1656.35 / 7.99:1615.95 / 7.69:1743.70 | 0 / 0 / 1 | 0.60 / 1.06 / 0.91 | Ruta bloqueada (2.31) |
| Cartagena | 608/923 (65.9 %) | 8.21:13.35 / 8.14:12.90 / 8.18:2.40 | 8.18:13.05 / 8.22:11.85 / 8.16:11.30 | 7.73:1698.95 / 7.46:1259.80 / 8.04:7.70 | 0 / 0 / 0 | 0.20 / 0.20 / 0.20 | Ruta bloqueada (0.25) |
| Bucaramanga | 877/1351 (64.9 %) | 8.10:13.00 / 8.09:19.20 / 8.17:14.40 | 8.12:4.60 / 8.04:18.75 / 8.18:5.65 | 8.15:20.85 / 8.13:13.45 / 8.15:23.20 | 0 / 0 / 0 | 0.06 / 0.06 / 0.06 | Sin ruta (0.00) |
| Pasto | 332/598 (55.5 %) | 8.15:13.80 / 8.13:14.10 / 8.14:5.00 | 8.10:22.50 / 7.97:16.45 / 8.09:3.80 | 8.05:1765.90 / 7.81:1767.60 / 7.97:1793.85 | 0 / 0 / 0 | 0.25 / 0.25 / 0.01 | Llegaste (3.38) |
| Leticia | 158/370 (42.7 %) | 8.20:867.05 / 8.25:26.15 / 8.30:2.95 | 8.31:12.60 / 8.31:12.65 / 8.35:3.85 | 7.98:1734.40 / 8.13:1782.50 / 8.05:1658.45 | 0 / 0 / 0 | 0.53 / 0.02 / 2.69 | Sin ruta (0.00) |
| Salento | 406/909 (44.7 %) | 7.68:8.10 / 7.68:13.95 / 7.74:22.85 | 7.68:8.10 / 7.68:13.95 / 7.74:22.85 | 7.74:13.25 / 7.71:11.50 / 7.76:10.90 | 0 / 0 / 0 | 0.00 / 0.00 / 0.00 | Sin ruta (0.00) |
| Villa de Leyva | 410/739 (55.5 %) | 8.09:12.00 / 8.13:17.50 / 8.21:3.85 | 8.13:6.10 / 8.10:8.55 / 8.18:14.80 | 8.07:18.15 / 7.84:1696.90 / 7.99:1744.30 | 0 / 0 / 0 | 0.44 / 0.42 / 0.36 | Sin ruta (0.00) |
| La Línea | 147/197 (74.6 %) | 10.44:0.05 / 10.34:0.05 / 10.41:0.05 | 10.30:0.05 / 10.17:0.05 / 10.25:0.05 | 8.10:1747.50 / 0.83:1754.65 / 4.34:1676.90 | 0 / 0 / 0 | 0.23 / 0.21 / 0.52 | Llegaste (3.63) |
| Llanos | 10/214 (4.7 %) | 8.15:0.10 / 8.10:0.05 / 8.11:0.05 | 8.06:0.05 / 8.09:0.05 / 7.95:0.05 | 0.08:1787.40 / 0.08:1784.25 / 0.00:1792.70 | 0 / 0 / 0 | 0.11 / 0.11 / 0.10 | Sin destinos a 2 km en los bloques cargados (0.00) |
En 108 ensayos no se detectaron solapamientos entre cajas de la flota, centros fuera del ancho ni cambios de identidad a menos de 80 m. Se mantienen los ceros de velocidad. Cumplen tiempo y mediana 32/36 sin jugador, 34/36 con jugador fijo y 12/36 con solicitudes del automático. No son 12 viajes satisfactorios: en Salento no se inició ninguno de los recorridos locales. En los dos primeros modos las seis esperas máximas fuera del límite señalan a peatones. En local, la última causa al alcanzar el máximo fue «fin» en 12 casos, el jugador en 7, otro vehículo en 4 y un peatón en 1. Esa etiqueta no identifica necesariamente la causa de toda la espera. Hubo una baja tras más de 18 s en Barranquilla (136) y otra en Medellín (120). Solo se contaron dos adelantamientos en local y ninguno en los otros dos modos.

Llegadas reales a metas lejanas: Medellín, Pasto y La Línea. En Bogotá se recorrieron 3,93 km pero faltaban 65,6 m. Con el mapa disponible no se puede concluir que las metas rechazadas sean inaccesibles por cualquier otra ruta. Los tramos que terminan dentro del radio protegido cuando se acerca el jugador siguen provocando bloqueos. No se garantiza la liberación de la salida, ni se ha conseguido el objetivo de nueve llegadas.

Validación: 474 pruebas unitarias, guard, compilación, humo estricto, 53 pruebas de navegador y parque sin fallos. En el humo móvil, máximos de 74 llamadas, 171599 triángulos y 150,0 MB. En el parque móvil, 40 llamadas, 248001 triángulos y 116949844 bytes en los ciclos. Cuatro controles de San Andrés idénticos salvo tiempos de CPU.

En Bogotá móvil emulado se cronometraron 36000 pasos de 100 ms, con un fotograma real cada 60 pasos. Con simulaciones en paralelo: media 1,361 ms, máximo 12,5 ms. Al repetir sin esos procesos: 0,804 ms y 10,6 ms, con un máximo muestreado de 54416126 bytes tras recolección. **No cumple** el tope de 8 ms. En las series de cuatro imágenes se ve el cambio de rumbo en Cartagena y La Línea. Hay franjas de andén dibujadas sobre la calzada en algunos cruces. No se comprobó la ausencia de deslizamiento de cada rueda. La toma adicional de la intersección de montaña se hizo en un acceso cercano, no en la coordenada de la prueba de duración.

## Turnos y salidas, revisión `6ed5e10` (no publicar)

En los 24 fallos locales de la medición anterior, la última causa de la inmovilidad máxima de la flota fue fin de itinerario (12), jugador (7), otro vehículo (4) o peatón (1). En 23 de esos 24 ensayos el jugador también quedó inmóvil al menos un minuto. La excepción fue Leticia, semilla 120: 18,75 s del jugador y 1658,45 s de la flota. Los últimos avisos fueron «Sin ruta» (18), «Conducción automática» (3), «Ruta bloqueada» (2) y «Sin espacio para parar» (1). No se suman las dos duraciones: los máximos no tienen por qué coincidir y el tiempo del jugador incluye los intentos rechazados.

Se ensayan otras tangentes de la curva sin quitar la comprobación de muro, ancho o radio. Con la misma prueba de cobertura, Bogotá pasa de 535 a 539 salidas y Leticia de 158 a 164. El automático también prueba recortes de ocho metros. Los nueve viajes con llegada parten a entre 2032,99 y 2261,75 m de la meta solicitada, medidos después de colocar el vehículo. Leticia y Villa de Leyva no conectan con las metas de la muestra y Llanos no tiene candidatos. La distancia de la tabla es recorrido, no separación inicial.

En la malla, una banda continua por debajo del asfalto podía sobresalir sobre la rasante de la transversal. Se recorta en los extremos con tres o más ramales a partir del mayor semiancho local, tanto con perfil como sin él. En Medellín y Bogotá persistía otra franja: las líneas `footway` de dos metros cruzaban la vía con su propia pendiente. Se recorta solo su superficie en intervalos de intersección con la calzada del bloque, sin tocar el grafo peatonal. Un perfil separado por más de dos metros conserva el cruce. No se han inspeccionado todos los ángulos oblicuos ni los límites entre bloques.

Mismas definiciones, doce lugares, 36000 pasos de 50 ms y semillas 715 / 136 / 120. Celdas de circulación: mediana en m/s y máximo inmóvil en segundos. Bajas por modo en el orden sin / fijo / local. Solo cuenta como aprobado un máximo inferior a 60 s y una mediana de al menos 4 m/s (6 en La Línea). Los tiempos de CPU de estos procesos concurrentes no son una prueba de presupuesto.

| Lugar | Arcos | Sin | Fijo | Local | Bajas | km locales | Viaje (km) |
|---|---|---|---|---|---|---|---|
| Bogotá | 539/939 (57.4 %) | 7.88:2.60 / 7.80:5.85 / 7.83:2.80 | 7.88:2.60 / 7.80:5.85 / 7.83:2.80 | 7.65:1710.05 / 7.81:1701.50 / 7.84:1709.25 | 0 / 0 / 0 | 0.54 / 0.55 / 0.54 | Llegaste (4.12) |
| Medellín | 651/938 (69.4 %) | 8.39:15.45 / 8.07:79.30 / 8.37:25.35 | 8.39:15.45 / 8.07:79.30 / 8.37:25.35 | 7.64:57.30 / 7.91:40.00 / 7.82:251.35 | 0 / 0 / 3 | 3.11 / 3.01 / 3.12 | Llegaste (4.89) |
| Cali | 540/772 (69.9 %) | 7.88:6.25 / 7.79:23.00 / 7.69:1480.05 | 7.77:2.95 / 7.77:14.40 / 7.50:783.25 | 7.60:2.20 / 7.76:0.95 / 7.79:1.60 | 0 / 0 / 0 | 0.13 / 0.13 / 0.13 | Llegaste (5.30) |
| Barranquilla | 525/866 (60.6 %) | 8.15:7.85 / 8.07:6.20 / 8.08:22.45 | 8.06:52.55 / 8.26:15.00 / 8.13:11.70 | 8.15:1569.45 / 8.30:15.80 / 8.29:10.90 | 0 / 0 / 0 | 0.37 / 0.60 / 0.60 | Llegaste (4.37) |
| Cartagena | 625/923 (67.7 %) | 8.18:48.75 / 8.16:34.45 / 8.24:968.85 | 8.03:46.95 / 8.13:63.10 / 8.05:85.20 | 7.79:1692.90 / 7.94:27.20 / 8.14:4.40 | 0 / 0 / 0 | 0.17 / 0.20 / 0.20 | Llegaste (5.46) |
| Bucaramanga | 889/1351 (65.8 %) | 8.12:16.55 / 8.14:8.70 / 8.07:33.60 | 8.12:6.05 / 8.14:2.00 / 8.12:13.40 | 8.13:11.90 / 8.04:476.55 / 4.32:1145.90 | 0 / 0 / 1 | 2.12 / 3.21 / 0.89 | Llegaste (3.37) |
| Pasto | 353/598 (59.0 %) | 8.07:3.65 / 8.03:22.35 / 8.07:10.85 | 8.10:7.00 / 7.95:12.90 / 8.07:21.55 | 8.11:160.45 / 7.03:1406.55 / 8.19:29.80 | 0 / 0 / 0 | 12.78 / 0.78 / 13.91 | Llegaste (3.24) |
| Leticia | 164/370 (44.3 %) | 8.28:30.70 / 8.31:1.15 / 8.30:3.45 | 8.24:28.45 / 8.33:5.15 / 8.30:12.70 | 7.94:848.75 / 8.14:34.15 / 8.25:17.60 | 0 / 0 / 0 | 2.28 / 11.95 / 15.81 | Sin ruta (0.00) |
| Salento | 424/909 (46.6 %) | 7.67:14.85 / 7.71:16.85 / 7.68:16.60 | 7.67:14.85 / 7.71:16.85 / 7.68:16.60 | 7.55:47.45 / 7.56:33.85 / 7.37:1498.85 | 0 / 0 / 0 | 1.28 / 1.27 / 1.05 | Llegaste (4.66) |
| Villa de Leyva | 423/739 (57.2 %) | 8.07:10.50 / 8.14:15.80 / 8.16:12.35 | 8.18:11.05 / 8.13:7.30 / 8.10:11.85 | 8.12:1779.65 / 8.03:701.25 / 7.83:1216.05 | 0 / 0 / 1 | 0.22 / 3.18 / 2.87 | Sin ruta (0.00) |
| La Línea | 147/197 (74.6 %) | 10.46:0.05 / 10.45:0.05 / 10.42:0.05 | 10.27:0.05 / 10.32:0.05 / 10.24:0.05 | 9.52:6.85 / 9.89:2.45 / 9.84:6.55 | 0 / 0 / 0 | 0.23 / 0.23 / 1.12 | Llegaste (3.63) |
| Llanos | 13/214 (6.1 %) | 8.09:0.10 / 8.26:0.05 / 8.03:0.60 | 7.95:0.05 / 8.07:0.05 / 7.76:0.05 | 6.69:0.35 / 8.11:2.15 / 0.00:1789.45 | 0 / 0 / 0 | 0.11 / 0.11 / 0.11 | Sin destinos a 2 km en los bloques cargados (0.00) |

**No cumple**: sin jugador 32 a 33 de 36, fijo 34 a 32, local 12 a 20. Las siete esperas excesivas en los dos primeros modos terminan ante peatones. En local hay ocho finales de ruta dentro de 80 m (las tres semillas en Bogotá, a 72 m en una vía de servicio), cinco esperas por el jugador, dos por otro vehículo y una por un peatón. En Llanos con 120 la mediana también es cero. El jugador recorre 88,86 km en vez de 20,52 km en total, pero en 33 ensayos queda quieto al menos un minuto. Eso incluye los 16 fallos de circulación local. No se puede deducir que el automático estuviera activo durante toda la espera.

En los 108 ensayos no se registraron pares de cajas de la flota solapadas, centros fuera del ancho ni altas o bajas dentro de 80 m. La prueba radial no mide el campo visual. Hubo cinco bajas tras más de 18 s en local: tres en Medellín con 120 (dos por hora al juntar las tres semillas), una en Bucaramanga y otra en Villa de Leyva con 136. En los viajes largos, aparte, dos en Cartagena y una en Bucaramanga. Las nueve llegadas dejan como máximo 5,14 m hasta la meta original.

Validación: 480 pruebas unitarias, guard, compilación, humo estricto, 54 archivos de navegador y parque sin fallos. Humo móvil: máximos de 74 llamadas, 171551 triángulos y 150,0 MB. Parque móvil: 40 llamadas, 247883 triángulos y 131323742 bytes en los ciclos. Bogotá móvil emulado, 36000 pasos de 100 ms sin las otras pruebas: media 0,499 ms y máximo 7,9 ms (antes 0,804 y 10,6), con 57709818 bytes como máximo muestreado tras recolección. No es una garantía para la planificación inicial ni para otras ciudades. Los cuatro controles de San Andrés coinciden salvo los tiempos de CPU. Las series de 1280 por 720 muestran tres intersecciones con perfil y un camino de tres metros en Salento; no demuestran un cruce de dos vehículos en ese camino.

## Integración de peatones, `0381899`

Se conserva `anden.js` de gente-nacional (solo cambia el salto final) y una sola lista de peatones. El automático continental sigue carriles y cede en los cruces. Al completar la serie interrumpida, sin cambiar código ni criterios, los aprobados pasan de 33 a 35 sin jugador, de 32 a 33 con jugador fijo y de 20 a 23 en local. En local se recorren 97,06 km; en 31 casos el jugador sigue inmóvil un minuto o más. Fallan seis finales de carril de la flota, dos esperas por el jugador, tres por otros vehículos y dos por peatones. No se observan roces, salidas ni cambios de identidad dentro de 80 m. Cinco retiros locales: tres en Villa de Leyva, uno en Medellín y uno en Leticia. No publicar.

## Diagnóstico y correcciones de circulación (#242)

Con `be267c3`, 35/36 sin jugador, 35/36 en fijo y 27/36 en local. La prueba exige **ambas** condiciones: mediana de al menos 4 m/s (6 en La Línea) y espera máxima inferior a 60 s. En Cartagena 136 el atasco parecía causado por un peatón. Al prolongar el carril se conservaban veinte muestras; en curvas densas el primer punto podía quedar incluso por delante del coche (173,52 m para un avance de 169,32 m). Se conserva la trayectoria desde al menos 28 m atrás cuando existe. El contacto vuelve a comprobarse desde la posición real.

En la semilla 715, Bogotá llegó a los 83,2 s y Cali a los 121,9 y 134,25 s. Después no encontraron ruta y quedaron en la calzada. En Villa de Leyva, tras tres llegadas, el cuarto viaje quedó frente al taxi 124: el contacto `life:v124` impedía avanzar y la primera notificación de bloqueo llegó a los 141,5 s. Las solicitudes siguientes no liberaban el paso. No era un fallo de cálculo de velocidad de la flota.

* Una solicitud rechazada no cuenta como viaje. Si el tramo admite la maniobra, el automático se orilla en la misma vía, sin teletransporte, y avisa. Comprueba la trayectoria por adelantado y el contacto durante el movimiento. Si no cabe o alguien entra en el camino, avisa y frena. No supone que un andén sea estacionamiento. La maniobra no implica que se pueda llegar al destino pedido.
* En Pasto y Leticia también había dos vehículos bloqueados mutuamente en una incorporación. Tras 25 s puede ceder el que tiene al otro delante. La fila hace espacio por sus propias huellas, con comprobación física en cada paso. Ante el automático se cede una sola vez por cruce. En un eje estrecho sin salida una moto puede abrirse, girar y regresar al eje si hay arco de vuelta, caben las esquinas y se comprueba una continuación completa.
* La integración conserva el combustible también en la guía por carriles, la reserva de los surtidores para peatones y una sola población al reiniciar. Las pruebas de circulación de este documento no simulan gasto de combustible ni descarga de bloques.

### Validación integrada con el combustible y la gente

| Situación | Aprobados | Menor mediana (m/s) | Mayor espera de la flota (s) |
| --- | ---: | ---: | ---: |
| Sin jugador | 36/36 | 7,57 | 48,45 |
| Jugador fijo | 36/36 | 7,57 | 50,60 |
| Automático local | 34/36 | 7,51 | 1534,00 |

Serie de integración desde `1f13378`, con los 36 recorridos locales repetidos en `4bb95e4`. Se conservaron los controles sin jugador y en fijo: no activan la cesión ante el automático ni alcanzan el final de un carril dentro del radio protegido. Cero solapamientos entre vehículos de la flota, centros fuera de vía, cambios de identidad a menos de 80 m y retiros en los 108 ensayos. La prueba radial no mide el encuadre.

Con 715, la espera máxima de la flota en Villa de Leyva, Bogotá y Cali bajó a 9,45, 4,25 y 3,10 s respectivamente. Persisten Salento 120 (1234,90 s detrás del jugador tras una llegada en una vía de 5 m) y Villa de Leyva 136 (1534 s al final de un recorrido de bicicleta a 32 m del jugador). En total el jugador recorrió 107,87 km. En 29 pruebas permaneció quieto al menos un minuto, incluidas las solicitudes rechazadas. En Llanos no se inició ningún viaje en las tres semillas. El umbral de circulación no acredita la navegación libre. Limitar el automático a rutas comprobadas antes de publicar.

Validación local: 519 pruebas unitarias, guard, compilación, humo estricto, 56 archivos de navegador y parque sin fallos. Máximos móviles del humo: 73 llamadas, 171641 triángulos y 151,4 MB. Parque móvil: 40 llamadas, 247883 triángulos y 133149961 bytes. En Bogotá móvil emulado, 36000 pasos de 100 ms: 0,371 ms de media, máximo de 7,2 ms y 60213884 bytes tras recolección. No incluye la planificación inicial de un viaje. Los cuatro controles de San Andrés coinciden salvo el tiempo de CPU.
