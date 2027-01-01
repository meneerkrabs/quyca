# Plan de prueba: de la calle a Colombia y de vuelta

Para la futura versión jugable del [diseño](DISENO.md). **Todo está pendiente: no se ha ejecutado ningún caso.**

Las pruebas usan datos ficticios y archivos locales. Perfiles: 1280 x 720 y 390 x 844.

## 0. Antes de empezar

- [ ] #127 entrega el archivo nacional y al menos las hojas de Bogotá y San Andrés.
- [ ] #159 está integrado y cada tramo tiene una línea en el mapa.
- [ ] Sander respondió las tres decisiones del diseño.

Las partes 1 y 2 se pueden escribir antes, con una red y un mapa ficticios.

## 1. Mirar no cambia nada

Es la prueba principal. Se ejecutan dos copias del mismo mundo, con igual partida, semilla y pasos de tiempo. Una no mira; la otra sube, arrastra, se acerca a otro lugar y vuelve. Al final se comparan.

**Se compara:** posición, rumbo, velocidad, vehículo, energía, saldo, recibos, hora, día, ruta, destino, lotes, existencias, cierres y clima. Deben ser iguales. Solo pueden cambiar la cámara, el detalle visual y la vista.

| N.º | Situación | Resultado esperado |
|---|---|---|
| 1 | A pie, 10 minutos mirando | Mundo idéntico |
| 2 | Conducción automática, arrastrando con WASD, flechas, palanca y dedo | El piloto no se cancela. Misma llegada, en el mismo paso |
| 3 | Pasajero de taxi | Mismo precio, mismo cobro único y misma llegada |
| 4 | Pasajero de bus, con paradas durante la mirada | Mismo recorrido y mismas paradas |
| 5 | `cotizar` antes, durante y después, con y sin cierre | Mismos turnos y precio |
| 6 | Un cierre empieza y termina durante la mirada | Mismos desvíos y entregas |
| 7 | Mirar 100 lugares en orden aleatorio con semilla | Mundo idéntico. Ninguna solicitud de teselas QTS1 |
| 8 | Pulsar cada tecla y botón del juego mientras se mira lejos | Ninguna acción en el mundo, salvo menú y M |
| 9 | Volver con W, palanca o gatillo todavía pulsados | El vehículo no arranca hasta soltar y pulsar otra vez |
| 10 | Conducir a mano e intentar subir | Aparece el texto. La velocidad no cambia por ello |
| 11 | Abrir el menú de pausa desde la mirada, a solas | El mundo se detiene y se reanuda como hoy |
| 12 | Recargar durante la mirada | Calle, con la última partida guardada |
| 13 | Dos jugadores en una sala; uno mira | El otro ve al personaje quieto en su sitio. No hay mensajes nuevos |

**Control negativo:** dejar pasar a propósito una entrada de giro a `ctx.input`. El caso 2 debe fallar. Si no falla, la prueba no sirve.

## 2. Un solo movimiento

Se registran A, centro, giro e inclinación en cada fotograma.

| N.º | Comprobar | Resultado esperado |
|---|---|---|
| 14 | Subida continua a pie | De 7 a 9 s. A nunca baja ni salta |
| 15 | Velocidad de escala | Hasta 3 duplicaciones por segundo al subir y 5,5 al volver |
| 16 | Giro al salir mirando al norte, este, sur y oeste | Hasta 100 grados por segundo. Norte arriba desde 45 km |
| 17 | Cambio de 3D a mapa, en los dos sentidos | El personaje se desplaza 2 px o menos. Los puntos a media pantalla, 8 px o menos |
| 18 | Oscilar entre 170 y 200 m | Sin parpadeo ni cambios repetidos |
| 19 | Detenerse en cualquier punto de la subida | La imagen queda estable y con detalle correcto |
| 20 | Volver con el personaje en pantalla y fuera de ella, también desde 3 km en el otro extremo del país | Hasta 4 y 6 s. El personaje aparece antes de bajar |
| 21 | Volver mientras el bus o taxi avanza | Termina en su posición actual |
| 22 | Interrumpir la vuelta y pulsar Volver dos veces | Se detiene en el primer caso. Termina al instante en el segundo |
| 23 | Subir y volver 50 veces | Cámara final igual a la inicial. Memoria sin crecimiento sostenido |
| 24 | Girar el teléfono o cambiar el tamaño a mitad | Conserva centro y lugar. Sin salto a la calle |
| 25 | Salir desde San Andrés y desde Bogotá | Mismo mapa nacional. La isla está en su lugar |
| 26 | Acercarse a otro lugar | Se frena a 3 km. No carga esa calle |

## 3. Flujos, clima y cierres

Red ficticia de cinco tramos de #159, con una línea para cada uno.

| N.º | Comprobar | Resultado esperado |
|---|---|---|
| 27 | Sumar cargas en camino, espera y entrega en cada escala | Siempre el total de los lotes |
| 28 | Cruzar 45 km con un lote en camino | Pasa de grupo a marca propia sin duplicarse |
| 29 | Cerrar `puente` con un lote dentro | Termina de cruzar. Los siguientes toman `loma` |
| 30 | Cerrar `puente` y `loma` | La carga se apila en `acopio` y no aparece en la tienda |
| 31 | Reabrir | La barrera desaparece. La fila sale según la simulación |
| 32 | 10.000 lotes | Hasta 300 marcas. El total se conserva |
| 33 | Tramo sin viajeros, clima o estado | No se dibuja nada inventado |
| 34 | Viento de 70 grados | Las nubes van hacia 250 |
| 35 | Nube sobre un cierre y sobre el personaje | Los dos siguen reconocibles |
| 36 | Dos cierres a menos de 32 px | Una barrera con «2» |

## 4. Sin color y sin panel

Capturas en gris, con simulación de protanopia, deuteranopia y tritanopia, y a pleno sol con brillo bajo en un teléfono.

- [ ] En gris se distinguen personas, mercancía, lluvia, niebla y cierre.
- [ ] Una captura quieta basta para saber dónde está el cierre y hacia dónde va la carga.
- [ ] Ningún cierre necesita abrir, desplegar ni leer una lista.
- [ ] No hay destellos durante una tormenta.
- [ ] Contraste mínimo de 3:1 en marcas y barreras, y de 4,5:1 en textos.

**Prueba con cinco personas que no conozcan el diseño**, sin explicación previa. Se muestra una captura en gris durante 10 segundos:

1. ¿Por dónde no se puede pasar?
2. ¿Qué lleva personas y qué lleva cosas?
3. ¿Dónde está lloviendo?
4. ¿Dónde está tu personaje?

Cada pregunta necesita cuatro respuestas correctas de cinco. Si no se logra, cambian las formas; no se añade una leyenda. No se graban voz, cara ni datos personales.

## 5. Controles y accesibilidad

El mismo recorrido con cada entrada: **calle, país, otra región, encontrar un cierre, volver y moverse**.

| N.º | Entrada | Además se comprueba |
|---|---|---|
| 37 | Ratón | Rueda de muescas y panel táctil. Arrastre fuera de la ventana |
| 38 | Solo teclado | Foco visible y orden de Tab. `+` y `-` en distribución latinoamericana y estadounidense |
| 39 | Táctil | Pellizco, botones sin pellizco, segundo dedo que entra o sale y gesto cancelado |
| 40 | Mando | Palanca con deriva de 0,1. Desconexión a mitad de la mirada |
| 41 | Lector de pantalla | Anuncia al detenerse, no en cada fotograma. Dice dónde sigue el personaje |
| 42 | Movimiento reducido | Cuatro paradas con fundido. Sin zoom, giro, avance ni inercia |
| 43 | Cambiar esa preferencia durante la subida | Se aplica sin recargar y sin perder el lugar |
| 44 | Zoom del navegador al 200 % | Volver sigue visible y utilizable |

Los botones táctiles miden al menos 48 px y no quedan bajo la muesca ni la barra del teléfono.

## 6. Red y presupuesto móvil

Se cuentan las solicitudes de red, no solo los archivos dibujados.

| N.º | Comprobar | Resultado esperado |
|---|---|---|
| 45 | Subida completa con caché vacía | Hasta 5 archivos de mapa y 900 KB. Ninguna tesela QTS1 adicional |
| 46 | Arrastrar por el país durante 60 s sin parar | Ninguna hoja pedida hasta 300 ms de quietud |
| 47 | Visitar 30 regiones | Hasta dos descargas a la vez y ocho hojas en memoria |
| 48 | 1,6 Mbit/s y 150 ms de latencia | El movimiento no espera. El detalle llega después |
| 49 | Falla una hoja o llega dañada | Mapa nacional y «Sin detalle aquí» |
| 50 | Falla el archivo nacional | La vista no pasa de la calle. El juego sigue |
| 51 | Quedarse sin red de lejos y volver | Se llega a la calle del personaje |
| 52 | Mapa en perfil móvil, caso 32 incluido | Hasta 25 llamadas, 80.000 triángulos y 20 MB adicionales |
| 53 | Transición en los puntos más cargados de la isla y de Bogotá | Nunca más de 120 llamadas, 600.000 triángulos o 250 MB |
| 54 | Duración de fotogramas en un teléfono real de gama media | Mediana de 33 ms o menos. Ninguno de más de 100 ms |
| 55 | 10 minutos mirando en ese teléfono | Sin cierre de la página ni pérdida del contexto gráfico |

SwiftShader no sirve para los casos 54 y 55. Hace falta un teléfono.

## 7. Prueba con personas

Tres sesiones, al menos una en teléfono y una con mando. **Única instrucción:** «Mira Colombia entera y vuelve a donde estabas».

1. ¿Hubo algún momento en que pareció otra pantalla?
2. ¿Creíste que tu personaje había viajado?
3. ¿Te mareó?
4. ¿Qué estaba pasando en el país?

| Resultado | Qué se hace |
|---|---|
| Alguien nota un corte | Revisar la disolución y los niveles antes de añadir contenido |
| Alguien cree que viajó | Reforzar el marcador y la vuelta |
| Alguien se marea | Bajar velocidad y giro, y repetir con otra persona |
| Nadie menciona movimiento ni cierres | Revisar las formas y las cantidades |

## 8. Relación con #164

Según el alcance recibido para este diseño. Hay que contrastarlo con el texto actual del issue antes de construir.

| Requisito | Casos |
|---|---|
| Un movimiento fluido de la calle a Colombia y de vuelta | 14 a 26 y parte 7 |
| Flujos de personas y mercancía | 27 a 33 |
| Clima visible | 33 a 35 |
| Cierres sin panel ni dependencia del color | 29 a 31, 36 y parte 4 |
| Mirar no mueve al personaje ni cambia tiempo o costo | 1 a 13 |
| Mapa ligero, sin miles de teselas | 7 y 45 a 51 |
| Ratón, táctil, mando y movimiento reducido | 37 a 44 |
| Presupuesto móvil | 52 a 55 |
