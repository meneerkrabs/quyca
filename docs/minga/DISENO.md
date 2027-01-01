# Minga en Peña Cantora: diseño de la prueba vertical

Propuesta para [#162](https://github.com/meneerkrabs/quyca/issues/162). **Es un diseño: nada de esto se puede jugar todavía.** Los diálogos están en [GUION.md](GUION.md), las pruebas en [PRUEBA.md](PRUEBA.md) y las fuentes en [FUENTES.md](FUENTES.md). Las tablas de números salen de `node docs/minga/calculo.mjs`.

## La pregunta

¿Es divertido ver un problema en una tienda, seguirlo hasta su causa y resolverlo junto a otra gente? Si la respuesta es no, se cambia la idea antes de construir más país.

## En un párrafo

Inés le da al jugador $22.000 para el mercado. Ayer alcanzaba; hoy cuesta $24.900, porque un derrumbe cerró la vía. El jugador llega hasta el cierre, conoce a los camioneros detenidos y a una vereda que quiere abrir su camino. La junta ya decidió hacerlo mañana. El jugador puede convocar, trabajar, mirar o irse. El camino se abre en tres tramos, pasa el primer camión, el mercado vuelve a $21.600 y otro día la gente recuerda lo que pasó.

## Reglas que no se negocian

1. **La comunidad decide y dirige.** La reunión ya tiene fecha, ruta y responsables cuando llega el jugador. Él no vota, porque no vive allí.
2. **El jugador vale por una persona.** Ni más fuerza ni premio por rapidez. Su mayor aporte es avisar a otros.
3. **También termina sin él**, más tarde: el día 4 a las 08:28.
4. **Nadie está de adorno.** Cada persona visible tiene una tarea. Si falta, baja un número de la obra o de la comida.
5. **Seguridad primero.** Nadie trabaja en el derrumbe de la vía principal. El camino de la vereda está en otra ladera, hay vigía y una ingeniera revisa cada tramo antes de abrirlo.
6. **Nada se compra con dinero.** Ofrecer plata no acelera la obra ni mejora el trato.
7. **Ficción visible.** Al entrar se lee: «Historia ficticia. No informa del estado real de ninguna vía».

## Lugar y personas

Todo es ficticio. Peña Cantora no se ubica en el mapa ni en un municipio. «Peña Cantora» y «La Canasta de Elvia» no aparecen entre los 800.302 objetos con nombre del extracto de OpenStreetMap usado por el proyecto; eso no prueba que no existan fuera de esos datos.

| Persona | Papel | Qué quiere |
|---|---|---|
| Inés | Vecina en Bogotá | Su mercado con $22.000 |
| Elvia | Tendera de La Canasta de Elvia | No perder clientela ni quedar como careera |
| Wilmar | Camionero detenido | Entregar antes de que se dañe la carga |
| Nubia | Presidenta de la junta de acción comunal | Abrir el camino sin que nadie salga herido |
| Abel | Dueño del potrero por donde pasa la zanja | Que le repongan la cerca |
| Hernando | Vigía | Que le hagan caso al pito |
| Rosa | Encargada de la olla | Que nadie trabaje sin comer |
| Yeimi | Cuadrilla de la zanja | Que esta vez el agua no se lleve el camino |
| Chucho | Tambora | Que no se caiga el ritmo |
| Paola | Ingeniera del municipio ficticio | Firmar solo lo que aguanta |

En la vereda dicen **convite**. Chucho, que vivió en Nariño, cuenta que allá le decían **minga**. No se le asigna un pueblo indígena ni se usan símbolos de ninguno. El juego aclara una vez que la minga también es organización y movilización política. Ver [FUENTES.md](FUENTES.md#minga-y-convite).

## Recorrido y duración

Un minuto ficticio de obra dura un segundo real. El resto es una estimación por medir con jugadores.

| Escena | Día | Qué hace el jugador | Minutos reales |
|---|---|---|---:|
| 1. La tienda | 2 | Recibe el encargo, compara precios, pregunta | 2 a 3 |
| 2. El cierre | 2 | Camina junto a la fila, habla con Wilmar, ve la carga | 3 a 4 |
| 3. La vereda | 2 | Sube a la caseta, escucha la reunión, promete o no | 4 a 5 |
| 4. Convocar | 2 | Invita a los conductores, pide la barra | 2 a 3 |
| 5. La obra | 3 | Elige tarea, cambia cuando quiera, almuerza | 7 a 9 |
| 6. El primer paso | 3 o 4 | Ve pasar el camión pequeño cargado | 1 a 2 |
| 7. La tienda otra vez | día siguiente | Completa el encargo | 1 a 2 |
| 8. Otro día | después | Vuelve al camino y saluda | 1 a 2 |
| **Total** | | | **21 a 30** |

Entre escenas hay un corte corto con rótulo de lugar y hora. No se conduce por la vía real. El tiempo de carga se cuenta dentro del total.

## La obra

El camino mide 60 m y tiene tres tramos de 20 m. Cada tramo pide 66 unidades de piedra retirada, 66 de carga llevada al borde y 66 de zanja. Luego Paola revisa durante 10 minutos ficticios completos, que empiezan en el minuto siguiente al último de trabajo. La jornada va de 07:00 a 15:00; una revisión a medias sigue al otro día.

| Tarea | Personas | Efecto visible |
|---|---:|---|
| Piedra | 5 | La calzada se despeja |
| Carga | 4 | Crece el muro del borde. Solo se carga lo que ya se retiró |
| Zanja | 5 | El agua deja la calzada y corre por el lado |
| Cocina | 2 | Sube la olla. Con 48 raciones se almuerza |
| Música | 2 | Uno acompaña la piedra y otro la carga. Con ritmo rinden 12 puntos por minuto; sin ritmo, 10 |
| Vigía | 1 | Sin vigía se detiene todo |
| Ingeniera (Paola) | 1 | Revisa cada tramo. Sin ella se trabaja el primero, pero no se abre ninguno |
| **Presentes desde el comienzo** | **20** | 19 de la vereda y Paola |
| Conductores, si alguien los invita | 4 | Uno en piedra, dos en carga, uno en zanja |
| **Máximo con el jugador** | **25** | |

- Una unidad son 144 puntos. Las personas de la zanja siempre rinden 12 puntos por minuto.
- La barra de Wilmar suma 2 puntos por minuto a cada persona en piedra.
- El almuerzo detiene la obra 40 minutos ficticios. Si no está listo a las 11:00, el ritmo baja 3 puntos hasta comer.
- Quien termina su parte de un tramo pasa a la tarea más atrasada.
- El segundo día llegan solos los conductores y la barra.
- Paola cuenta dentro del límite de 25. El cálculo lo comprueba en cada minuto y prueba también su ausencia. En la historia ella siempre está; su ausencia es solo un caso de prueba.

### Siete maneras de llegar

| Camino | Tramo 1 | Tramo 2 | Tramo 3 | Minutos de obra |
|---|---|---|---|---:|
| A. Invita, pide la barra y cava | día 3, 09:10 | día 3, 11:23 | día 3, 14:19 | 439 |
| B. Invita y pide la barra | día 3, 09:17 | día 3, 11:41 | día 3, 14:40 | 460 |
| C. No invita, trabaja en la zanja | día 3, 09:50 | día 3, 13:32 | día 4, 08:04 | 544 |
| D. No participa | día 3, 10:01 | día 3, 13:54 | día 4, 08:28 | 568 |
| E. Solo invita | día 3, 09:23 | día 3, 12:38 | día 4, 07:01 | 481 |
| F. Solo pide la barra | día 3, 09:53 | día 3, 13:38 | día 4, 08:13 | 553 |
| G. Invita y trabaja en piedra, sin barra | día 3, 09:16 | día 3, 11:40 | día 3, 14:39 | 459 |

B, E y F valen igual si el jugador mira o si no vuelve. La diferencia entre B y C es el mensaje: conseguir gente y herramienta adelanta un día; trabajar solo, 24 minutos ficticios.

**Invitar sin más ya no basta para abrir el día 3.** A las 15:00 falta un minuto de la última revisión y el camino abre el día 4 a las 07:01. Con los conductores invitados se puede abrir el día 3 al pedir la barra o al ayudar en piedra (14:39), cocina (14:49) o zanja (14:56). En cocina basta con ayudar los primeros 192 minutos: ya están listas las 48 porciones. Con carga no alcanza. Pedir solo la barra tampoco. Son márgenes cortos: cualquier cambio de números obliga a repetir el cálculo.

Minutos que ahorra el jugador durante toda la obra:

| Tarea | Con conductores y barra | Con conductores | Con barra | Sin convocar |
|---|---:|---:|---:|---:|
| Piedra | 21 | 22 | 26 | 25 |
| Zanja | 21 | 5 | 25 | 24 |
| Cocina | 9 | 12 | 9 | 9 |
| Carga | 19 | 0 | 25 | 24 |

Con conductores y sin barra, la carga no adelanta nada porque depende de la piedra retirada. Si en la prueba alguien siente que su esfuerzo no cuenta, este es el primer número que se debe cambiar. Ninguna tarea retrasa la obra, sin importar en qué minuto se vaya el jugador.

### Cómo se trabaja

- **Piedra:** mantener F o X para hacer palanca y soltar cuando la piedra ceda.
- **Carga:** recoger, caminar hasta el muro y dejar. No se corre con piedra.
- **Zanja:** tres paladas y avanzar un paso.
- **Cocina:** pelar papa, revolver y servir.
- En teléfono, un solo botón grande por tarea. La música ayuda a seguir el ritmo, pero fallarlo no quita nada.
- Mientras actúa, el jugador cuenta como una persona. Si se queda quieto, no cuenta. Nadie lo regaña.
- Con el pito de Hernando todos van al punto seguro, también el jugador. Ocurre una vez, tras el segundo tramo, y dura 10 segundos reales. La obra y su reloj quedan en pausa: no altera las tablas.

## Tres productos

La papa es de la vereda. El queso y el plátano vienen del Llano en el camión de Wilmar. Precios y cantidades son de juego. El encargo de Inés es de 3 libras de papa, 1 libra de queso y 3 plátanos.

| Unidades en la tienda | Precio |
|---|---:|
| 12 o más | 100 % |
| 7 a 11 | 115 % |
| 3 a 6 | 130 % |
| 2 o menos | 140 % |

| Al abrir la tienda | Papa | Queso | Plátano | Encargo |
|---|---:|---:|---:|---:|
| Día 1, referencia | $2.000 | $12.000 | $1.200 | $21.600 |
| Día 2 | $2.300 | $13.800 | $1.400 | $24.900 |
| Día 3 | $2.600 | $15.600 | $1.600 | $28.200 |
| Día 4, si abrió el día 3 | $2.000 | $12.000 | $1.200 | $21.600 |
| Día 4, si sigue cerrado | $2.800 | $15.600 | $1.700 | $29.100, teórico |
| Día 5, si abrió el día 4 | $2.000 | $12.000 | $1.200 | $21.600 |

La carga detenida llega la noche de la apertura: 12 libras de papa, 10 de queso y 14 plátanos.

**Los $29.100 del día 4 son un precio teórico.** Salen de multiplicar los precios del tablero por el encargo, pero solo quedan 2 libras de papa, 3 de queso y 2 plátanos, y el encargo pide 3, 1 y 3. Ese día no se puede comprar completo y la tienda no ofrece pagarlo. Se completa el día 5.

El tablero de la tienda muestra el precio de ayer, el de hoy y el motivo. Así se entiende sin abrir un menú.

### Pagos

Los $22.000 son de Inés y nunca entran al saldo del jugador. Solo hay tres movimientos posibles, cada uno con su recibo único en `ledger`:

| Momento | Recibo | Saldo | Condición |
|---|---|---:|---|
| Día 2, pone lo que falta | `minga:compra` | -$2.900 | Encargo pendiente y saldo suficiente |
| Desde el día siguiente a la apertura, si había puesto plata | `minga:reintegro` | +$2.900 | Existe `minga:compra` |
| Desde el día siguiente a la apertura, si había esperado | `minga:vuelto` | +$400 | No existe `minga:compra` |

- `minga:reintegro` y `minga:vuelto` se excluyen. Con cualquiera de los dos, el encargo queda cerrado.
- El pago, el recibo y el cambio en la clave `minga` van en una sola llamada a `ctx.inventory.change`. El texto sale solo si devuelve `true`.
- `change` copia la partida por encima: la clave `minga` se reemplaza por un objeto nuevo y nunca se modifica en su sitio. Así, si falla el guardado, no queda nada a medias.
- Los recibos mandan. El estado del encargo se deduce de ellos y no se guarda aparte.
- Los días 3 y 4 con la vía cerrada se puede mirar y preguntar, pero no adelantar plata.

## Promesa y memoria

Solo se guardan hechos, sin puntaje de confianza:

- si prometió venir y si vino;
- si invitó a los conductores y pidió la barra;
- minutos por tarea en orden de inicio; se recuerda la de mayor duración y, en caso de empate, la que empezó primero;
- qué día se abrió cada tramo.

Si promete y no llega, Nubia se lo dice una vez. Se repara ayudando en la olla, en la obra o en la limpieza de la zanja de otro día. No prometer no tiene consecuencia. El camino abierto nunca se vuelve a cerrar en esta prueba.

| Estado de la promesa | Pasa a | Cuándo |
|---|---|---|
| vacío | `hecha` | Elige «Mañana vengo» |
| `hecha` | `cumplida` | Llega a la obra el día 3, a cualquier hora de la jornada |
| `hecha` | `falto` | Termina el día 3 sin que haya llegado |
| `falto` | `reclamada` | Primera visita a la vereda. Se guarda y luego se muestra `[R6]` |
| `reclamada` | `reparada` | Suma 60 minutos ficticios de ayuda, un minuto real. Se guarda y luego se muestra `[R7]` |

- `[R6]` va antes que cualquier otro recuerdo y no se repite. Después queda a la vista el objetivo **Limpia la zanja**, sin plazo.
- La ayuda se puede repartir en varias visitas: los minutos se conservan. Antes de oír `[R6]` no se cuentan.
- `cumplida` y `reparada` son finales. Desde la siguiente visita se usa el recuerdo normal.
- Invitar a los conductores no cumple la promesa de venir.

### Recuperación

| Qué falla | Qué pasa al volver |
|---|---|
| No se pudo guardar un pago | Ni cobro ni mercancía. La misma opción sigue disponible |
| Se cierra después de guardar un pago | El recibo impide repetirlo. La escena sigue desde el encargo ya pagado |
| No se pudo guardar `[R6]` o `[R7]` | No se muestra el texto y el estado no cambia. Se intenta en la siguiente interacción |
| Se cierra entre guardar `[R6]` y leerlo | No se repite. El objetivo de la zanja explica qué falta |
| Se cierra durante la obra | Se retoma desde el último guardado: al cambiar de tarea, al abrir un tramo o al salir |
| La partida no tiene la clave `minga` | Empieza sin promesa ni obra. Los recibos existentes siguen valiendo |

## Si el jugador no está

El resultado se calcula con la misma función y las mismas reglas, sin simular cada segundo:

- **Invitó y pidió la barra, pero no volvió:** la obra sigue el camino B y termina el día 3 a las 14:40. La barra queda en la caseta desde la tarde del día 2.
- **Solo invitó y no volvió:** camino E, día 4 a las 07:01.
- **Solo pidió la barra y no volvió:** camino F, día 4 a las 08:13.
- **No sube a la vereda:** la obra sigue el camino D. Al abrir la tienda el día 4 ve los $29.100 teóricos; más tarde el tablero dice que ya pasó el primer camión. El día 5 puede completar el encargo.
- **Se va a la mitad:** se conserva lo hecho y los demás siguen sin él.
- **Cierra el juego:** al volver se ofrece continuar la escena o pasar al día siguiente.
- **No vuelve nunca:** no hay deuda, aviso repetido ni castigo.

El día de la historia avanza al elegir «Volver mañana» o si pasó un día en la partida desde la última visita. No usa el reloj del equipo.

## Qué usa y qué falta

La prueba no depende de #19, #127, #158, #159 ni #161. Lleva una versión mínima propia de precios, carga y memoria, que más adelante se podrá reemplazar. En la base `3e4effb`:

| Ya existe | Falta hacer |
|---|---|
| Escena local a pie con salida segura, como la [Plaza de Bolívar](../PLAZA.md) | Tres escenas: tienda, cierre y vereda |
| `people()` con instancias y clips de caminar, sentarse y saludar | Clips de palanca, cargar, palear y revolver |
| Vehículos livianos, ninguno de carga pesada | Un modelo propio de camión pequeño con carga visible, para Wilmar y la fila. `pickup` no lo reemplaza |
| Un solo guardado para saldo y recibos con `ctx.inventory.change` | Clave opcional `minga` en la partida, compatible con partidas anteriores |
| Entrada por teclado, táctil y mando | Acciones de las cuatro tareas |
| Música sintetizada propia en `src/baile/music.js` | Un ritmo propio de tambora y guacharaca |

Primera versión solo para una persona. En sala, la entrada queda deshabilitada con una explicación. Cada escena debe cumplir el presupuesto móvil por separado: 120 llamadas de dibujo, 600.000 triángulos y 250 MB. Las piedras van en una sola malla con instancias.

## Orden para construir

1. Función pura de obra y tienda con los números de `calculo.mjs`.
2. Vereda con cajas simples, 20 personas con Paola y las cuatro tareas. **Probar aquí si trabajar es divertido, antes de decorar.**
3. Tienda y cierre, con los diálogos.
4. Ausencia, guardado y regreso.
5. Animaciones, sonido y presupuesto móvil.
6. Prueba con tres personas según [PRUEBA.md](PRUEBA.md).

## Decisiones para Sander

- **Nombre:** la propuesta usa «convite» en la voz de la vereda y conserva «minga» en el título.
- **Ubicación:** sin municipio en esta prueba. Ponerla en el mapa queda para #127.
- **Invitar sin barra ni trabajo:** hoy abre el día 4 a las 07:01, por un minuto. Se puede dejar así, para que haga falta un segundo aporte, o ajustar un número si invitar debe bastar.

El primer vehículo es el camión pequeño de Wilmar, conforme al «primer camión» del issue. Pasa despacio y con parte de la carga. La calzada se dibuja con el ancho que necesite ese modelo.
