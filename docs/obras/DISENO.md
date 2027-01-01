# Una cancha y un puente que se quedan: diseño condicional

Propuesta para [#163](https://github.com/meneerkrabs/quyca/issues/163). **Nada de esto se puede jugar todavía y no se debe construir aún.** El plan de prueba está en [PRUEBA.md](PRUEBA.md).

## Condición de entrada

#163 empieza solo si funciona la prueba de [#162](https://github.com/meneerkrabs/quyca/issues/162). El 1 de enero de 2027 esa prueba es un diseño sin jugar, en la rama `issue-162-mini2-minga` (`abf1dbc`), fuera de `backlog`.

| Resultado de #162 | Qué pasa con este diseño |
|---|---|
| Las tres personas quieren seguir y Sander lo aprueba | Se revisan nombres, tareas y ritmo con lo aprendido. Después se construye |
| Gusta la historia, pero aburre trabajar | Se cambian las tareas antes de construir. Pueden servir las fases, el guardado y las rutinas |
| No quieren seguir | No se construye. Se replantea #163 |

Si cambia la comunidad de #162, cambian aquí los nombres. Las decisiones propias de #163 están [al final](#decisiones-para-sander).

## En un párrafo

Yeimi propone una cancha y Berta, un puente. La junta ya decidió el orden: primero la cancha. Los vecinos llevan materiales y construyen día a día. El jugador puede ayudar, convocar, mirar o irse. Cuando termina cada obra cambia la vida de la vereda: la gimnasia se hace en un solo grupo, hay partido de verdad, el pan llega por el camino corto y la clase de lectura reúne las dos orillas.

## Reglas

1. **La comunidad propone, decide y dirige.** El jugador no vota.
2. **El jugador vale por una persona.** Convocar a tres vecinos ayuda más que trabajar solo.
3. **Todo termina también sin él**, más tarde.
4. **Una obra terminada nunca vuelve a una fase anterior ni desaparece.** Su peor estado es «gastada», y se puede seguir usando.
5. **La ausencia no se castiga.** La comunidad también repara.
6. **No hay pagos.** El dinero no acelera nada.
7. **Lo que se ve es lo que choca.** El dibujo y las colisiones salen de la misma lista de piezas.
8. **El terreno real no se toca.** Todo ocurre en una escena local, con dos lotes fijos.

## Lugar y personas

Se propone seguir en Peña Cantora, la vereda ficticia de #162, sin municipio ni punto en el mapa. Al entrar se lee: «Lugar e historia ficticios».

Viven allí doce personas adultas:

| Orilla | Personas |
|---|---|
| Oeste | Nubia (junta), Yeimi, Abel, Hernando, Chucho, Rosa, Mireya, Toño, Lucho y Berta (panadera) |
| Este | Elisa (maestra) y Fermín (tendero) |

Paola, la ingeniera de #162, revisa el puente antes de abrirlo. Como máximo se ven 14 personas, con ella y el jugador.

No hay menores en esta versión: las clases son para adultos. Una escuela infantil necesita antes las reglas de [#98](https://github.com/meneerkrabs/quyca/issues/98).

### Plano

Metros locales: `x` hacia el este, `z` hacia el sur. La escena va de -50 a 50 en `x` y de -35 a 35 en `z`. La quebrada la cruza de norte a sur.

| Lugar | Punto de llegada |
|---|---|
| Entrada del jugador | (-40, 0) |
| Patio de la caseta | (-32, -17) |
| Horno de Berta | (-20, -10) |
| Centro de la cancha | (-20, 12) |
| Centro del puente | (13, -10) |
| Paso viejo | (13, 30) |
| Tienda de Fermín | (36, -10) |
| Casa de lectura | (30, -17) |

El paso viejo está siempre abierto. Ninguna orilla queda aislada, tampoco durante la obra.

## Cómo avanza

### Propuesta

- **Yeimi:** «Nos falta dónde jugar. En el camino paramos cada vez que pasa alguien».
- **Berta:** «Y a mí el pan se me enfría dando esa vuelta».
- **Nubia:** «Primero la cancha, que es más corta. Después, el puente. Ya quedó hablado».
- **Nubia, al jugador:** «Si quiere ayudar, hay qué cargar. Si no, lo hacemos igual».

La primera visita inicia la cuenta. Ese día solo hay estacas y un dibujo de cada obra en la caseta.

### Aportes por día

La unidad es una jornada de una persona: un viaje de material o una parte del trabajo.

| Quién | Unidades al día |
|---|---:|
| Cuadrilla: Yeimi, Abel, Hernando y Chucho | 4 |
| Jugador, si completa una tarea | 1 |
| Mireya, Toño y Lucho, si el jugador los convoca ese día | 3 |
| **Máximo** | **8** |

La tarea del jugador dura unos 60 a 90 segundos reales, por medir. Consiste en cargar hasta la estiba, apisonar, sostener un poste o clavar una tabla. Solo cuenta una por día; después puede mirar, conversar o pasar al día siguiente.

### Materiales

| Cancha | Viajes | Puente | Viajes |
|---|---:|---|---:|
| Recebo | 9 | Piedra | 9 |
| Postes | 4 | Vigas, 3 piezas | 3 |
| Redes | 1 | Tablas, 32 piezas de 25 cm | 8 |
| Cal y banca | 2 | Pasamanos y herrajes | 4 |
| **Total** | **16** | **Total** | **24** |

Nadie los compra ni los paga en el juego. Un tablero muestra lo que ha llegado: «Tablas: 5 de 8 viajes». Los materiales llegan en el orden de la tabla.

### Fases visibles

| Fase | Cancha: unidades | Puente: unidades | Qué se ve |
|---|---:|---:|---|
| 0. Propuesta | 0 | 0 | Cuatro estacas en el lote |
| 1. Materiales | 1 a 23 | 1 a 31 | Estiba de tamaño fijo que se llena. Al completarse, preparan el lote |
| 2. Base | 24 a 31 | 32 a 39 | Cancha: suelo nivelado. Puente: un estribo en cada orilla |
| 3. Estructura | 32 a 39 | 40 a 47 | Cancha: arcos y redes. Puente: vigas y tablas, con las dos entradas cerradas |
| 4. Terminada | 40 | 48 | Cancha: líneas, banca, mesa y letrero. Puente: rampas, pasamanos y paso abierto |

Las fases 2 y 3 duran 8 unidades cada una, justo el máximo diario. Así nunca se salta una fase de un día para otro.

**La geometría cambia solo al amanecer**, con la escena cubierta por el rótulo del día. Entonces el jugador y los vecinos aparecen en puntos libres. Nadie queda dentro de una pieza nueva.

### Duración

Días desde la primera visita si se repite lo mismo cada día. El puente empieza a sumar en el amanecer siguiente a la apertura de la cancha.

| Cada día | Cancha: fases 2, 3 y 4 | Días del puente | Puente abierto |
|---|---|---:|---:|
| Nadie más ayuda | 6, 8 y 10 | 12 | día 22 |
| El jugador trabaja | 5, 7 y 8 | 10 | día 18 |
| El jugador convoca | 4, 5 y 6 | 7 | día 13 |
| Trabaja y convoca | 3, 4 y 5 | 6 | día 11 |

Lo que sobra al terminar una obra no pasa a la siguiente. Un día de juego no es un día real: **Volver mañana** lo adelanta. Si repetir la tarea cansa, primero se reducen las unidades, no se añaden premios.

## Piezas y colisiones

Rectángulos `[x0, z0, x1, z1]` en metros. Quien camina es un círculo de 0,32 m de radio. Cada pieza sólida se dibuja con exactamente esa planta. Las demás no chocan y miden menos de 5 cm de alto; la excepción son el tablero y las rampas, que son suelo.

### Siempre

| Pieza | Rectángulo | Alto |
|---|---|---:|
| Caseta | `[-36, -26, -28, -20]` | 3,0 |
| Horno | `[-25, -13, -21, -7]` | 2,8 |
| Tienda | `[37, -13, 41, -7]` | 3,0 |
| Casa de lectura | `[27, -24, 33, -19]` | 3,0 |
| Quebrada norte | `[9.7, -35, 16.3, -11.2]` | 0,5 |
| Quebrada sur | `[9.7, -8.8, 16.3, 29]` | 0,5 |
| Quebrada, final | `[9.7, 31, 16.3, 35]` | 0,5 |
| Quebrada, lote del puente | `[9.7, -11.2, 16.3, -8.8]` | 0,5 |

La quebrada choca entera. Se ve por qué: una hilera de piedra de 50 cm de alto marca las dos orillas. El tramo «lote del puente» deja de chocar solo en la fase 4, cuando también se retira su piedra.

### Cancha, 20 x 12 m

| Fase | Pieza sólida | Rectángulo | Alto |
|---|---|---|---:|
| 0 y 1 | Estaca noroeste | `[-30.1, 5.9, -29.9, 6.1]` | 0,8 |
| 0 y 1 | Estaca noreste | `[-10.1, 5.9, -9.9, 6.1]` | 0,8 |
| 0 y 1 | Estaca suroeste | `[-30.1, 17.9, -29.9, 18.1]` | 0,8 |
| 0 y 1 | Estaca sureste | `[-10.1, 17.9, -9.9, 18.1]` | 0,8 |
| 1 a 3 | Estiba | `[-36, 8, -33, 12]` | 1,0 |
| 3 y 4 | Arco oeste, lado norte | `[-30.8, 10.4, -30, 10.5]` | 2,0 |
| 3 y 4 | Arco oeste, lado sur | `[-30.8, 13.5, -30, 13.6]` | 2,0 |
| 3 y 4 | Arco oeste, fondo | `[-30.9, 10.4, -30.8, 13.6]` | 2,0 |
| 3 y 4 | Arco este, lado norte | `[-10, 10.4, -9.2, 10.5]` | 2,0 |
| 3 y 4 | Arco este, lado sur | `[-10, 13.5, -9.2, 13.6]` | 2,0 |
| 3 y 4 | Arco este, fondo | `[-9.2, 10.4, -9.1, 13.6]` | 2,0 |
| 4 | Banca | `[-24, 4.2, -20, 4.6]` | 0,5 |
| 4 | Mesa de jugos | `[-27, 3.9, -25.8, 4.5]` | 0,8 |
| 4 | Letrero | `[-18, 4.3, -16, 4.5]` | 2,0 |
| Gastada | Charco acordonado | `[-25, 8, -21, 11]` | 0,8 |

El suelo de la cancha aparece en la fase 2 y no choca. El letrero dice «Cancha de Peña Cantora. La hicimos entre todos».

### Puente, 8 m de largo y 2,4 m de ancho útil

| Fase | Pieza sólida | Rectángulo | Alto |
|---|---|---|---:|
| 0 y 1 | Estaca noroeste | `[8.9, -11.3, 9.1, -11.1]` | 0,8 |
| 0 y 1 | Estaca suroeste | `[8.9, -8.9, 9.1, -8.7]` | 0,8 |
| 0 y 1 | Estaca noreste | `[16.9, -11.3, 17.1, -11.1]` | 0,8 |
| 0 y 1 | Estaca sureste | `[16.9, -8.9, 17.1, -8.7]` | 0,8 |
| 1 a 3 | Estiba | `[3, -16, 6, -13]` | 1,0 |
| 2 y 3 | Estribo oeste con valla | `[9, -11.2, 10, -8.8]` | 1,1 |
| 2 y 3 | Estribo este con valla | `[16, -11.2, 17, -8.8]` | 1,1 |
| 4 | Pasamanos norte | `[6, -11.3, 20, -11.2]` | 1,1 |
| 4 | Pasamanos sur | `[6, -8.8, 20, -8.7]` | 1,1 |
| Gastado | Tablas acordonadas | `[11, -11.2, 13, -10]` | 1,1 |

- En la fase 3 el tablero parece transitable, pero la valla cubre todo el ancho de los dos estribos. Dice «Falta revisar. No pase». La cuadrilla trabaja desde las orillas.
- El tablero queda a 24 cm, entre `x` 9 y 17. Las rampas miden 3 m por lado, con 8 % de pendiente. La altura del suelo sigue esa forma y no hay escalones.
- Gastado, deja 1,2 m libres: pasa una persona a la vez. Entra primero quien llegó primero; la otra espera detrás de la rampa. El jugador no tiene preferencia y siempre puede retroceder.

## Rutinas que cambian

Son las mismas personas antes y después. Cambian el lugar, el recorrido y con quién están. El cambio ocurre al abrir la obra, nunca en una fase anterior. El jugador elige **Esperar** para pasar a la mañana, la jornada, la tarde o la noche de la escena; eso no mueve el reloj de la isla.

| Obra | Rutina | Antes | Con la obra | Gastada |
|---|---|---|---|---|
| Cancha | Gimnasia, 06:30: Nubia, Rosa, Hernando, Mireya, Toño y Lucho | Patio de la caseta. Solo caben tres: tres hacen y tres esperan | Los seis juntos en la cancha | Los seis, en la mitad este |
| Cancha | Partido, 16:30: Yeimi, Abel y Chucho contra Mireya, Toño y Lucho | Pases en el camino, entre `x` -9 y 2. Paran si alguien se acerca a 3 m | Tres contra tres con arcos. Rosa atiende la mesa de jugos | Dos contra dos en la mitad este. Otros dos miran |
| Puente | Pan, 06:00: Berta, del horno a la tienda | Por el paso viejo: 101,7 m | Por el puente: 56,0 m | Por el puente, de a una persona |
| Puente | Lectura, 18:30: Elisa, Hernando, Rosa y Chucho | De noche nadie usa el paso viejo. Elisa lee sola al este y los otros tres, en el patio | Los tres cruzan y leen con Elisa en la casa | Igual, cruzando de uno en uno |

A 1,35 m/s, Berta tarda 75 segundos por el paso viejo y 41 por el puente. Fermín abre la tienda cuando ella llega, sin consultar un horario fijo. Así se ve la diferencia.

Frases después de abrir:

- **Toño:** «Ahora sí cabemos todos. Se me acabó la excusa».
- **Chucho:** «Gol es gol. Ya no vale decir que pasó por encima de la piedra».
- **Berta:** «Toque, toque. Todavía está caliente».
- **Elisa:** «Antes les mandaba la lectura. Ahora me la discuten en la cara».

## Deterioro y reparación

Cada obra cuenta los días desde que se abrió o se reparó.

| Días | Estado |
|---|---|
| 0 a 19 | Buena |
| 20 a 23 | Gastada: lo avisan el acordonamiento y una frase de Nubia |
| 24 | La comunidad la repara. Empieza otra vez en 0 |

- Si el jugador ayuda durante los días 20 a 23, queda buena al amanecer siguiente.
- La reparación no pide dinero ni repite la construcción.
- Se calcula con la resta de días y el resto de dividir entre 24. Cuesta lo mismo volver tras dos días que tras diez mil.
- **Nubia, al reparar con ayuda:** «Lo que es de todos, entre todos se arregla».
- **Nubia, tras una ausencia:** «Se gastó un poco y ya la arreglamos. Siga, que está abierta».

Ningún número de días lleva a una fase menor, a un cierre total o a una pérdida.

## Guardar, recargar y actualizar

Una clave opcional `obras` en la partida, `null` al principio. Ejemplo: 14 días después, el jugador acaba de ayudar y convocar por primera vez.

```json
{
  "version": 1,
  "dia": 14,
  "visto": 9,
  "hoy": { "ayuda": "puente", "convite": true },
  "cancha": { "u": 40, "desde": 10 },
  "puente": { "u": 16, "desde": 0 },
  "recuerdo": { "ayudas": 1, "convites": 1 }
}
```

- `dia` cuenta los amaneceres de la vereda. `visto` es el último día de la partida que ya se sumó.
- `hoy` guarda lo hecho hoy: la obra ayudada, o `""`, y si hubo convite. Recargar no permite repetirlo.
- `desde` es el día de apertura o de la última reparación con el jugador; vale 0 mientras no esté terminada.
- Fase, estado, piezas y rutinas se calculan. No se guardan por separado, para que no se contradigan.

**Paso de los días.** **Volver mañana** suma 1 a `dia`. Al entrar se suma también `max(0, día de la partida - visto)` y se actualiza `visto`. Nunca se usa el reloj del equipo. El primer amanecer incluye lo guardado en `hoy`; los demás, solo la cuadrilla. Avanzar cinco días de una vez da lo mismo que avanzar uno cinco veces.

**Escritura.** Todo cambio pasa por `ctx.inventory.change` y reemplaza el objeto `obras` completo, porque esa función no copia los objetos anidados. El texto o la fase nueva se muestran después de que devuelva `true`. Si falla, todo queda como estaba y se puede repetir.

**Actualización del juego.**

| Caso | Qué debe pasar |
|---|---|
| Partida anterior, sin `obras` | Carga igual y la historia empieza con la primera visita |
| Cambian las unidades o los días | Se sube `version` y se migra. La fase guardada no baja y una obra terminada sigue terminada |
| Cambia el dibujo o la posición de una pieza | El jugador entra por el punto seguro. No se guarda su posición dentro de la escena |
| `obras` dañada o de una versión futura | Se conserva intacta, la escena no abre y se explica. El resto de la partida funciona |

Dos riesgos de la base actual, `f34d72f`, que hay que resolver antes de publicar:

1. `restore` copia solo las claves que conoce. Si se publica `obras` y luego se vuelve a una versión anterior, esa versión la borra al guardar. Por eso debe salir primero una versión que conserve la clave, sin la escena; es la versión mínima a la que se puede volver.
2. Una clave inválida hace fallar `restore` entero. El juego avisa, sigue con una partida nueva y puede guardarla encima. `obras` se debe validar aparte, al abrir la escena, sin lanzar ese error.

Borrar los datos del navegador también borra la partida. Para eso existe **Exportar**.

## Qué usa y qué falta

| Ya existe en la base | Falta |
|---|---|
| Escena local a pie con salida segura: [Plaza de Bolívar](../PLAZA.md) | Escena de la vereda con altura de suelo propia |
| `people()` y los clips `idle`, `walk`, `run`, `sit` y `wave` | Clips de cargar y martillar, quizá compartidos con #162 |
| Arcos, redes y líneas en `src/futbol/pitch.js` | Una lista de piezas de la que salgan dibujo y choques |
| Un solo guardado con `ctx.inventory.change` | Clave `obras`, migración y cálculo de días |

El partido es una rutina para mirar. Jugarlo queda para [#25](https://github.com/meneerkrabs/quyca/issues/25). Tampoco depende de #158 ni de #161: la cuenta de días y los tres vecinos son versiones mínimas propias. Estadios (#94), casas que crecen (#118) y escuelas (#98) quedan fuera.

La primera versión es para una sola persona. En una sala, la entrada explica por qué está cerrada. Límite móvil: 120 llamadas de dibujo, 600.000 triángulos y 250 MB. Las tablas, estacas y piedras van en instancias; las demás piezas fijas, en una malla.

## Orden para construir, si se aprueba

1. Cálculo puro de días, fases, reparación y guardado, con sus pruebas.
2. Versión que conserva `obras`, sin escena.
3. Lotes con cajas grises y choques. Recorrer las cinco fases.
4. Las cuatro rutinas. **Comprobar aquí si se nota el cambio sin explicarlo.**
5. Tareas del jugador, dibujo final, sonido y teléfono.

## Decisiones para Sander

- **¿Seguir en Peña Cantora?** Se propone que sí, para volver a ver a la misma gente.
- **¿Cancha y puente uno tras otro?** Se propone que sí: una sola cuadrilla y una meta clara. En paralelo habría que repartir las unidades.
- **¿22 días de juego sin ayuda?** Es un punto de partida sin probar con jugadores.
