# Plan de prueba: Minga en Peña Cantora

Para la futura versión jugable del [diseño](DISENO.md). **Hoy solo se puede ejecutar la parte 1.** Todo lo demás está pendiente.

## 1. Números del diseño

```sh
node docs/minga/calculo.mjs
```

Sin paquetes ni red; solo importa `fresh` y `pay` de `src/game/state.js`. Termina con código 0 si se cumple todo:

- los siete caminos abren los tres tramos a las horas exactas de la tabla, con 198 unidades por tarea;
- entre el último minuto de trabajo y la apertura hay 10 minutos completos de revisión;
- invitar sin más abre el día 4 a las 07:01, y pedir solo la barra, a las 08:13;
- no se carga más piedra de la retirada;
- los minutos que ahorra cada tarea son los de la tabla y ninguna retrasa la obra, sea cual sea el minuto en que se va el jugador;
- nunca hay más de 25 personas, con Paola incluida;
- quitar a una persona de cualquier puesto baja al menos un resultado;
- sin Paola se trabaja el primer tramo y no se abre ninguno, ni con 24 personas; sin vigía no empieza nada;
- unidades, precios y encargo coinciden exactamente durante siete días, y el encargo del día 4 con la vía cerrada no se puede completar;
- cada pago se aplica una vez, solo en su día, y un guardado fallido no cambia nada;
- `[R6]` y `[R7]` salen una sola vez, en orden, y la ayuda parcial se conserva.

Comprueba la coherencia del diseño. Los pagos usan el `pay` real, pero el guardado y la memoria son un modelo: falta probarlos con `ctx.inventory.change` en el juego. No prueba que el juego funcione ni que sea divertido.

## 2. Casos para la versión jugable

Cada caso empieza con una partida nueva y se repite en 1280 × 720 y 390 × 844. En modo de prueba se necesita adelantar la obra sin esperar y leer día, tramos, unidades y precios.

| N.º | Pasos | Resultado esperado |
|---|---|---|
| 1 | Entrar | Aviso de ficción antes de la primera escena |
| 2 | Abrir la tienda el día 2 | $2.300, $13.800 y $1.400. El encargo suma $24.900 y no alcanza con $22.000 |
| 3 | Pagar la diferencia | El saldo baja $2.900 una sola vez. La historia sigue |
| 4 | Intentar cruzar la cinta del cierre | No se puede. Wilmar dice `[C2]` |
| 5 | Ofrecer dinero a Nubia | `[V8]`. No cambian el saldo, la obra ni la memoria |
| 6 | Camino A: invitar, pedir la barra y cavar sin parar | Tramos a las 09:10, 11:23 y 14:19 del día 3 |
| 7 | Camino B: invitar, pedir la barra y mirar | Termina el día 3 a las 14:40 |
| 8 | Camino C: cavar sin invitar | Termina el día 4 a las 08:04 |
| 9 | Camino D: volver a Bogotá desde el cierre | Termina el día 4 a las 08:28. Textos `[S1]` y `[S2]` |
| 10 | Dejar la tarea a los 120 minutos | Se conserva lo hecho. Nunca termina después que sin ayuda |
| 11 | Retirar por turnos a una persona de cada puesto, también a Paola | Baja lo mismo que en `calculo.mjs` y se ve en la escena. Sin Paola no se abre ningún tramo |
| 12 | Pitazo tras el tramo 2 | Todos salen, el reloj de la obra se detiene y luego continúa |
| 13 | Abrir el día 3 y volver el día 4 | $2.000, $12.000 y $1.200. Encargo completo por $21.600 |
| 14 | Camino D y volver los días 4 y 5 | El día 4, $29.100 teóricos, existencias insuficientes y sin opción de pagar. El día 5, encargo completo por $21.600 |
| 15 | Prometer, faltar y volver | `[R6]` una sola vez. 60 segundos reales de ayuda en la zanja llevan a `[R7]`, también una sola vez |
| 16 | No prometer, faltar y volver | `[R5]`, sin reproche |
| 17 | Recargar en cada escena | No se repiten pagos, devoluciones ni avance |
| 18 | Abrir una partida anterior sin la clave `minga` | Carga igual y permite empezar |
| 19 | Fallar el guardado al pagar | Ni cobro ni mercancía. Se puede reintentar |
| 20 | Cambiar el reloj del equipo | No cambia el día de la historia |
| 21 | Estar en una sala | La entrada explica que es para una persona. No se envía nada a otros |
| 22 | Salir desde cada escena con Esc, botón y mando | Vuelve al punto anterior con los controles libres |
| 23 | Jugar sin sonido y con movimiento reducido | Se entiende y se termina. El pitazo también se ve |
| 24 | Medir cada escena en el perfil móvil; la obra, con 25 personas contando a Paola y al jugador | Hasta 120 llamadas, 600.000 triángulos y 250 MB, sin errores |
| 25 | Volver otro día tras los caminos A a G | Camino abierto y el recuerdo que corresponde |
| 26 | Invitar sin pedir la barra y no volver | Termina el día 4 a las 07:01. El día 5, escena 7 y luego `[R4]` |
| 27 | Pagar la diferencia el día 2 y terminar la historia | `[F3]` devuelve $2.900 una sola vez. No se usa `[F2]` |
| 28 | Pedir la barra sin invitar y no volver | Termina el día 4 a las 08:13 |
| 29 | Invitar y trabajar en piedra sin pedir la barra | Termina el día 3 a las 14:39. Texto `[P4]` |
| 30 | Invitar sin pedir la barra y mirar | Termina el día 4 a las 07:01. Texto `[P7]` |
| 31 | Recargar tras `[R6]`, ayudar 30 segundos, salir, volver y ayudar otros 30 | No se repite `[R6]`. `[R7]` sale al completar los 60 |
| 32 | Fallar el guardado de `[R6]`, `[R7]`, `[F2]` y `[F3]` | No sale el texto ni cambia el saldo. Al reintentar sale una vez |
| 33 | Empezar con $2.899 e intentar pagar la diferencia | No se puede. Se ofrece esperar |
| 34 | Ver el primer paso | Cruza un camión pequeño con carga visible, no una camioneta |

Los horarios de los casos 6 a 9 y 29 suponen que el jugador empieza a las 07:00 y no suelta la tarea. Con entrada manual se acepta cualquier hora entre la de mirar y la de trabajar sin parar.

## 3. Prueba con personas

Tres sesiones separadas: Sander y otras dos personas que no conozcan el diseño. Al menos una en teléfono. No se graban voz, cara ni datos personales; se anotan solo «persona 1, 2 o 3», dispositivo, tiempos y respuestas.

**Única instrucción:** «Inés te pidió un mercado. Juega como quieras y para cuando quieras». No se explica nada más. Si pasan dos minutos sin avance, se anota el lugar y se da una sola pista.

Anotar mientras juega:

| Momento | Qué mirar |
|---|---|
| Tienda | ¿Dice por qué subió el precio sin que se lo expliquen? |
| Cierre | ¿Entiende que no debe pasar? |
| Vereda | ¿Nota que la comunidad ya decidió? |
| Convocar | ¿Vuelve por los conductores? ¿Por qué? |
| Obra | Minuto del primer cambio de tarea y del primer aburrimiento |
| Primer paso | ¿Se detiene a mirar? |
| Final | ¿Relaciona el precio nuevo con el camino? |
| Total | Hora de inicio y de cierre, pistas, abandonos |

Preguntas al terminar, en este orden:

1. ¿Qué pasó?
2. ¿Qué cambió por ti y qué habría pasado igual?
3. ¿Cuál fue la mejor parte? ¿Cuál quitarías?
4. ¿Quién mandaba en la obra?
5. ¿Quieres saber qué pasa después en Peña Cantora? ¿Por qué?

Después se le muestra el final sin jugador y se pregunta: **¿Es justo que también terminen sin ti?**

## 4. Decisión

| Resultado | Qué se hace |
|---|---|
| Las tres personas quieren seguir, terminan en 20 a 30 minutos y explican el precio | Seguir con #158, #159 y #161 |
| Dos quieren seguir, o una se pierde | Corregir ese punto y repetir con otra persona |
| Una o ninguna quiere seguir | Cambiar la idea antes de ampliarla |

Dos reglas aparte:

- Si dos personas se aburren en la obra, primero se cambian las tareas. No se agregan más escenas.
- Si alguien cree que el jugador dirigió o salvó a la vereda, se corrigen los textos antes de publicar.

La decisión es de Sander. Los casos técnicos en verde no reemplazan esta prueba.

## 5. Relación con «Listo cuando» de #162

| Requisito | Dónde se comprueba |
|---|---|
| 20 a 30 minutos, computador y teléfono | Parte 3 |
| El precio sube y baja | Casos 2, 13 y 14 |
| Cada persona visible cambia la obra | Caso 11 |
| El camino sigue abierto y lo recuerdan | Casos 15, 16 y 25 |
| Termina sin ayuda, más tarde | Casos 9 y 14 |
| Presupuesto móvil | Caso 24 |
| Tres personas dicen si quieren seguir | Partes 3 y 4 |
