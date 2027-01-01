# Manejo y cruces a pie (#136)

**H**, botón derecho superior del mando (índice 5) o **Pito** en pantalla. A pie la misma entrada levanta la mano (**Seña**): mantenerla al borde derecho al acercarse un taxi o bus. Hay que mirar también el espacio entre el carro y la orilla. Una cebra ayuda, pero no reserva la vía. Las luces intermitentes anuncian una parada breve; un destello frontal puede indicar cortesía. Ni las luces ni el pito sustituyen comprobar que haya espacio.

## Referencias y decisiones

Las [cifras de Bogotá recogidas por El Tiempo](https://eltiempo.com/bogota/las-rodadas-de-motociclistas-un-comportamiento-peligroso-que-causa-muertes-y-que-cada-vez-es-mas-frecuente-3358672) citadas en [#136](https://github.com/meneerkrabs/quyca/issues/136) hablan de motociclistas: 43,6 % supera el límite, 55,7 % no para en el pare y 18,4 % hace maniobras peligrosas. La [ANSV](https://mintransporte.gov.co/publicaciones/7654/un-conductor-de-motocicleta-imprudente-arriesga-su-vida-por-ahorrarse-el-30-del-tiempo-de-recorrido) describe el zigzag y adelantamiento por la derecha. La [crónica local](https://thearchipielagopress.co/san-andres-la-isla-donde-la-ley-es-un-adorno) es cualitativa. No son tasas medidas en la isla. No se infiere una infracción de pare de cualquier parada del simulador.

La mezcla de conductores, velocidades, distancias, frenadas, tiempos de espera, frecuencia de las señales y probabilidades de ceder son **diseño de juego**. Los puntos sí vienen de OSM: ver fecha, consulta y licencia en el README y `data/san-andres/cruces.json`. De 40 puntos, se pintan solo los cuatro con ambas etiquetas de marca. La orientación se aproxima con el tramo más próximo. Un punto sin pintar no significa que se haya comprobado la ausencia de pintura en la calle.

Antes de crear `life`, se pueden definir los pesos en `ctx.trafficProfile` (claves de `src/life/conductores.js`), el selector de ruta `world.busRoad(road)` y `ctx.localTraffic=true` para simular sin anfitrión ni intercambiar vehículos o reservas. En el modo compartido, usar la misma semilla y perfil en cada extremo. El carácter se recalcula por identificador, sin consultar el aspecto. Se conservan las filas de 7, 8 y 22 enteros; las antiguas no transmiten un plan completo. La posición conserva el desplazamiento lateral y el plan largo permite identificar el carrito en marcha al cambiar de anfitrión. Los destellos y pitos son locales.

## Cómo gira la flota

La dirección del tramo (`edge.dx`, `edge.dz`) sirve para ordenar la fila y medir huecos. La de la carrocería (`dx`, `dz`) sirve para dibujar, chocar y transmitir la pose. Al doblar, el conductor mira un punto más adelante. Al adelantar sigue la tangente de dos transiciones cúbicas, separadas por un tramo paralelo. Para desplazar el centro `w` metros con radio mínimo `R`, se reservan al menos `√(6wR)` metros longitudinales: el máximo de la segunda derivada de `3t²−2t³` es 6. Si ya no queda esa distancia se puede recuperar espacio en reversa, siempre que esté libre. Si se bloquea el regreso, hay que esperar: antes la prueba exigía completar la incorporación sin avanzar.

Radios del centro, en metros, elegidos para el juego: scooter 1,9; moto 2,2; carrito 3; auto y taxi 4,5; bus 7. El giro de cada paso se limita tanto por distancia dividida por radio como por 1,25 rad/s. En reposo la posición y el rumbo no cambian. `test/giro.test.mjs` compara cada cuerda del **centro** con el rumbo final a 20, 30 y 60 Hz, también en reversa. Se admiten 0,04 rad (2,29°): medio giro del paso más largo son 1,79°, más el margen de integración y redondeo. No es una simulación de suspensión ni de adherencia de cada llanta.

Se conserva el formato de 7, 8 o 22 enteros. El ángulo sigue en centésimas de radián, ahora con el rumbo real. El receptor interpola por el arco corto y, en el relevo, comprueba la abscisa, el ancho y la separación del plan contra la vía. Si faltan muestras y la corrección supera 1,5 m, se resincroniza con la última pose recibida. Un cliente antiguo no conoce el nuevo modelo de giro; puede leer la pose pero, si pasa a ser anfitrión, vuelve a su propia física.

Las cajas se proyectan sobre los ejes de ambas carrocerías. Para los muros se cubre la caja con discos solapados y se muestrea el plan cada 25 cm, además de comprobar cada paso. Las ruedas delanteras usan la articulación de la instancia existente. La moto se inclina como máximo 0,14 rad. Las comprobaciones discretas no garantizan que un tercero que aparezca dentro del vehículo no lo atraviese.

### Comprobación del giro

Antes (`97570a4`) / primer giro (`60dcf9b`). `node scripts/medir-trafico.mjs` con cámara fija y hasta 40 vehículos; `node scripts/medir-cruces.mjs` para la espera de una persona a pie. Los roces son entre vehículos de la flota. El último contador suma los adelantamientos de motos y scooters, sin distinguir el lado.

| Semilla | Roces | Máx. parado en cruce (s) | A pie p50 (s) | A pie máx. (s) | Velocidad p50 (m/s) | Pasos de motos |
|---|---|---|---|---|---|---|
| 715 | 0 / 0 | 20,3 / 13,9 | 10,425 / 11,7 | 24,05 / 27,55 | 7 / 2,41 | 767 / 231 |
| 136 | 0 / 0 | 26,05 / 20 | 9,8 / 9,475 | 24,05 / 31,2 | 7 / 3,466 | 768 / 309 |
| 120 | 0 / 0 | 20 / 20 | 10,575 / 13,975 | 24,85 / 31,3 | 6,64 / 0,615 | 769 / 196 |

`node scripts/medir-trafico.mjs --coste`: con 40 vehículos, `life.update` pasa de 0,382 a 0,750 ms de mediana y de 0,486 a 1,164 ms en p90 (5553 / 5634 pasos de flota completa). Son tiempos locales, sensibles a la carga. `node test/recorridos.browser.mjs`: 40 llegadas de 40. En los casos de `test/giro.test.mjs` la deriva máxima medida del centro fue de 1,96°.

### Retornos y bloqueos en toda la red

`node test/flujo.mjs` ejecuta `scripts/medir-trafico.mjs` durante 36 000 pasos de 50 ms por semilla. Se mide el desplazamiento del centro, no la velocidad deseada. `red` es el máximo de todos los tramos por debajo de 0,15 m/s, incluso fuera de los últimos 14 m del cruce. `episodios` registra id, posición, instante, motivo y duración desde 10 s de espera. `retirados` incluye a los que salen del radio de simulación; `retiradosParados` cuenta aparte los que llevaban 10 s o más parados al desaparecer. Se mantiene la retirada anterior a los 20 s de espera solo fuera de cámara.

Diagnóstico de `60dcf9b`: un voto por vehículo, el de su episodio más largo. La clasificación a los 10 s es una aproximación geométrica: una fila identifica al seguidor, no necesariamente la causa que detuvo al primero. Curva incluye desalineación y proximidad a la esquina. No se identificó ningún regreso bloqueado después del punto de reintegro. Se conservan los casos sin identificar.

| Semilla | Vehículos | Callejón | Fila | Curva | De frente | Peatón | Otros |
|---|---|---|---|---|---|---|---|
| 715 | 113 | 67 | 25 | 18 | 0 | 1 | 2 |
| 136 | 118 | 63 | 28 | 19 | 4 | 1 | 3 |
| 120 | 134 | 69 | 39 | 13 | 4 | 5 | 4 |

`src/life/retorno.js` reserva una plaza por cada 55 m de ramal (mínimo una). Prueba primero un solo arco y luego series impares de arcos de radio firmado, con pausa de 0,2 s para cambiar de marcha. Comprueba las esquinas contra los bordes y los obstáculos antes de avanzar. No se generan buses en ramales con menos de 18 m de tramo final o menos de 9 m de ancho. Si dos vehículos se encuentran de frente, tiene prioridad quien sale y, en igualdad de condiciones, el identificador menor. Quien retrocede comprueba la parte trasera y puede pedir espacio al siguiente. El peatón que esquivó al jugador sentado se levanta para poder volver al andén. Tras ocho segundos atrapado entre vehículos puede usar parte del margen de cortesía.

Con cámara fija, antes (`60dcf9b`) / después, sin cambiar la duración ni los umbrales del contador de adelantamientos:

| Semilla | Velocidad p50 (m/s) | Pasos de motos | % de `97570a4` | Máx. red (s) | Retirados | De ellos parados |
|---|---|---|---|---|---|---|
| 715 | 2,41 / 5,78 | 231 / 732 | 95,4 | 1790,35 / 26,95 | 610 / 905 | 81 / 20 |
| 136 | 3,466 / 6,015 | 309 / 740 | 96,4 | 1783,45 / 20 | 633 / 903 | 83 / 16 |
| 120 | 0,615 / 6,071 | 196 / 702 | 91,3 | 1798,9 / 20 | 563 / 895 | 91 / 22 |

Cero roces, deriva máxima de 1,791° y desplazamiento nulo en reposo. La mediana supera 5,5 m/s, pero no alcanza la meta de 6,5. Estas mediciones no prueban la ausencia de bloqueos en cualquier calle: un vehículo fuera de cámara puede retirarse antes de los 60 s. La espera peatonal de `medir-cruces.mjs` sigue en 11,7 / 9,475 / 13,975 s de mediana y 27,55 / 31,2 / 31,3 s de máximo.

En `--coste`, con 5584 pasos de 40 vehículos, la mediana fue 0,547 ms y el p90 0,863 ms. El tiempo depende de la carga: también se observó un p90 de 1,007 ms con las pruebas de navegador en paralelo. No es una garantía para todo dispositivo. En `node test/recorridos.browser.mjs` llegaron 40 de 40. El conductor automático deja espacio para la esquina trasera del vehículo que viene de frente si está casi parado y todavía inclinado al salir de un giro.

`test/retorno.test.mjs` incluye cinco y seis metros y medio de ancho para automóviles, siete para motos y doce para bus. No hay garantía de poder dar la vuelta si una pared ocupa la calzada o si la diagonal de la carrocería supera el ancho libre. Si no cabe ningún plan, se espera en lugar de atravesar el obstáculo.

## Medición original de #136

`node scripts/medir-trafico.mjs` y `node scripts/medir-cruces.mjs` imprimen JSON por semilla. Para la base se usó `src/` de `de77481` con los mismos dos scripts y los mismos datos. Son ensayos de simulación, no conteos de calle. Son 36 000 pasos de 50 ms por fila con cámara fija mirando la intersección inicial y el jugador detenido en ella. El coste mide `life.update`, incluida la preparación de instancias, no el dibujo de la GPU. Las reposiciones hacen que el número de vehículos varíe entre pasos.

Medianas de velocidad en m/s (incluye inmóviles) y seguimiento neto en segundos (misma vía y sentido, superposición lateral, menos de 15 m, velocidad superior a 1 m/s). Desplazamiento en m respecto del carril, p10/p50/p90, negativo a la derecha. Parada: entrada en |v| < 0,15 m/s. Adelantamientos observados en un tramo, hasta que la carrocería ha pasado completamente, en orden motor/scooter/auto/taxi/carrito/bus. El conteo incluye rebasar un vehículo detenido. Roce: episodio de solapamiento de rectángulos entre vehículos de la flota, no peatones ni jugador. Espera: mayor contador de inmovilidad en los últimos 14 m de una entrada, excluye paradas de servicio. Fuera de cámara se conserva la retirada previa tras 20 s; el máximo no demuestra que cada vehículo fuera de cuadro haya salido por sus propios medios.

| Versión | Semilla | Vehículos | v | Seguimiento | Lateral | Paradas | Adelantamientos | Pitos/min | Roces | Espera s | ms p50/p90 |
|---|---:|---:|---:|---:|---|---:|---|---:|---:|---:|---|
| Antes | 715 | 38 a 40 | 0.166 | 1.302 | 0/0/0 | 2176 | 0/0/0/0/0/0 | 0.2 | 2 | 1795.95 | 0.222/0.379 |
| Ahora | 715 | 37 a 40 | 7 | 0.911 | -0.782/0/0.196 | 1014 | 401/366/3/4/1/0 | 1 | 0 | 20.3 | 0.332/0.46 |
| Antes | 136 | 38 a 40 | 0.178 | 1.307 | 0/0/0 | 2099 | 0/0/0/0/0/0 | 0.3 | 0 | 1788.55 | 0.258/0.58 |
| Ahora | 136 | 38 a 40 | 7 | 0.955 | -0.929/0/0.204 | 1406 | 400/368/1/3/2/0 | 1.27 | 0 | 26.05 | 0.364/0.695 |
| Antes | 120 | 38 a 40 | 0.177 | 1.295 | 0/0/0 | 2019 | 0/0/0/0/0/0 | 0.3 | 1 | 1786.8 | 0.234/0.43 |
| Ahora | 120 | 38 a 40 | 6.64 | 0.928 | -1.155/0/0.19 | 1382 | 423/346/5/0/3/0 | 1.13 | 0 | 20.0 | 0.36/0.456 |
| Antes | 715 | 13 a 15 | 0.665 | 1.31 | 0/0/0 | 414 | 0/0/0/0/0/0 | 0.2 | 0 | 1777.8 | 0.05/0.056 |
| Ahora | 715 | 13 a 15 | 7.317 | 0.887 | -0.429/0/0.216 | 95 | 59/81/1/0/0/0 | 0.07 | 0 | 20.0 | 0.074/0.145 |

La mediana casi nula de la base refleja el atasco provocado por el jugador detenido, no la velocidad normal de viaje. En `node scripts/medir-trafico.mjs --coste` se descartan los primeros 500 de 6500 pasos y se retienen solo los de flota completa (semilla 715). Medianas antes y ahora: 15 vehículos, 0,030 y 0,078 ms (5821 muestras en ambos); 40 vehículos, 0,123 y 0,376 ms (5599 y 5553 muestras). El tiempo depende de la carga de la máquina.

### Diferencias entre conductores

Semilla 715, hasta 40 vehículos. Los totales de paradas no están normalizados por tamaño de grupo. Un conductor figura tanto en su clase como en el tipo de vehículo. No hubo buses en esta zona de la muestra; se prueban aparte en su recorrido y en el ensayo de paso peatonal.

| Grupo | Velocidad p50/p90 m/s | Seguimiento p50 s | Paradas |
|---|---:|---:|---:|
| afanado | 7/12 | 0.66 | 441 |
| auto | 6.66/9.708 | 0.939 | 142 |
| distraido | 7.216/9.598 | 1.07 | 120 |
| golfkar | 4.292/5.199 | 1.815 | 155 |
| motor | 7.456/11.083 | 0.873 | 297 |
| profesional | 7/10.21 | 0.895 | 226 |
| scooter | 7.476/11.094 | 0.884 | 287 |
| taxi | 6.462/9.63 | 0.952 | 133 |
| tranquilo | 7.102/8.54 | 1.364 | 141 |
| turista | 6.289/7.606 | 1.554 | 86 |

### A pie

Se mantiene al jugador quieto a 40 cm del borde, sin levantar la mano, con un vehículo a 20 m y 8 m/s, 100 identificadores por semilla, tipo y condición. La base trataba al peatón como un obstáculo de radio fijo: en esta geometría todos los carros frenaban y ninguna moto lo hacía. El promedio da el mismo peso a cada tipo, no refleja la composición de la flota.

| Tipo | Antes sin/con cebra, de 300 | Ahora sin/con cebra, de 300 |
|---|---:|---:|
| scooter | 0/0 | 58/114 |
| motor | 0/0 | 58/114 |
| golfkar | 0/0 | 85/136 |
| auto | 300/300 | 85/136 |
| taxi | 300/300 | 85/136 |
| bus | 300/300 | 109/160 |

En conjunto: 50 % y 50 % antes, 26,67 % y 44,22 % ahora. En 120 filas de 20 vehículos en ambos sentidos se mide hasta el primer intervalo de 3,1 s con un metro libre ante las carrocerías. La espera mediana pasa de 19,9 a 10,325 s y la máxima de 23,45 a 24,85 s. La peor espera crece aunque baja la mediana. Es una ventana calculada a velocidad instantánea, no una promesa de que el vehículo parado no arrancará. La prueba `node test/recorridos.browser.mjs` termina 40 de 40 viajes sin choque ni salida de la vía, con 24 cambios de calle.

También se sigue cada intento de los peatones simulados, desde la primera espera hasta que terminan o desisten. El contador incluye los intentos aún activos al cerrar la muestra; no es una tasa de cruces completados. Con hasta 40 vehículos, semillas 715/136/120: 915/1126/942 intentos, con duraciones máximas de 36,45/32,65/31,35 s. Si un carro los sigue a paso humano por el centro de la vía, se detienen para dejar que termine de frenar en vez de correr delante de él.

### Inmovilidad máxima por cruce

Coordenadas del juego en metros. Cada celda expresa antes/ahora en segundos. Un cero indica que el cruce se observó sin espera, `nd` indica que no se visitó.

| x,z | 715 (40) | 136 (40) | 120 (40) | 715 (15) |
|---|---:|---:|---:|---:|
| 1663.9,-5100.8 | 0/0 | 0/0 | 0/0 | 0/0 |
| 1670.5,-5081.8 | 0/0 | 0/0 | 0/0 | 0/0.95 |
| 1768.6,-4826.2 | 0/0 | 0/0 | 0/0 | 0/0 |
| 1784,-4733.5 | 0/0 | 0/0 | 0/0 | 0/0 |
| 1865.6,-4833.4 | 20/0 | 0/2.05 | 0/0 | 0/0 |
| 1885.7,-4990.3 | 0/20 | 0.75/0.85 | 0/1 | 0/0 |
| 1894.7,-4706.5 | 0/0 | 0/0 | 0/0 | 0/0 |
| 1927.4,-4640.1 | 0/0 | 0/0 | 0/0 | 0/0 |
| 1960.6,-4829.3 | 0/20 | 0.25/20 | 0.8/17.45 | 0/0.35 |
| 1970,-4823.9 | 19.45/4.6 | 1.7/20 | 2.95/3.5 | 0/1.05 |
| 1985.5,-4626.4 | 0/0 | 0/0 | 0/0 | nd/0 |
| 2001.5,-4659.5 | 0/0 | 0/0 | 0/0 | 0/0 |
| 2021.1,-4943.1 | 1795.95/20.3 | 1788.55/26.05 | 1786.8/18.2 | 1777.8/1.05 |
| 2052.1,-4766.8 | 0/1.25 | 0/20 | 20/20 | 0/0.1 |
| 2071.3,-4563.5 | 0/0 | 0/0 | 0/0 | 0/0 |
| 2086.6,-4843.2 | 0/0.4 | 0/2.25 | 0/0.2 | 0/0 |
| 2119.8,-4908.7 | 1.25/3.5 | 4.55/9.9 | 0.7/20 | 0/0 |
| 2155.6,-4884.3 | 0/0 | 0/0.15 | 0/0 | 0/0 |
| 2173,-4894.7 | 0/0 | 0/0 | 0/0 | 0/0 |
| 2181.7,-4735.9 | 20/2.35 | 0/1 | 0/0 | 0/0 |
| 2223.5,-4819 | 0/0 | 0/0 | 0/0 | 0/0 |
| 2229.3,-4723.7 | 0/3.35 | 0/20 | 0/2.8 | 0/20 |
| 2269.6,-4712 | 0.65/2.75 | 0/5 | 0/3.2 | 0.15/0 |
| 2287.2,-4787.4 | 0/0 | 0/0 | 0/0 | 0/0 |
| 2318.9,-4815.5 | 0/0 | 0/0 | 0/0 | 0/0 |