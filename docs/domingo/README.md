# El banco de los dos pocillos

Propuesta parcial para el issue #198: un encuentro breve en el banco de una plaza de pueblo inventada, en tres días distintos. Se juega en la terminal. Todavía no está conectada con el juego.

```sh
node docs/domingo/jugar.mjs               # sin guardar
node docs/domingo/jugar.mjs partida.json  # guarda y retoma
node --test docs/domingo/domingo.test.mjs
```

Sin red ni dependencias.

| Archivo | Contenido |
|---|---|
| `escenas.json` | Diálogos, decisiones, sonidos, plano, estados visibles y finales |
| `motor.mjs` | Avance, guardado y carga, en funciones puras |
| `jugar.mjs` | Lector de terminal |
| `domingo.test.mjs` | Recorrido de todas las rutas y pruebas del lector |

## La historia

**Evelio** cuida un banco que nadie le encargó. Lleva un termo y dos pocillos. Le prestó un paraguas a **Nubia**, ella no volvió y él la cree brava. A Nubia en realidad le da pena: se le partió una varilla. Quien juega se entera de una parte el martes y de la otra el domingo.

Son personas adultas inventadas. Nadie en el texto supone el género de quien juega.

## Los tres días

| | Martes | Domingo | Festivo inventado |
|---|---|---|---|
| La plaza | Casi sola, media mañana | Llena, después del almuerzo | Una silla de cada casa |
| El banco | Sobra campo | Quedan dos puestos, uno con el termo | Evelio presta una silla |
| Ambiente | Hojas, escoba, pájaros | Murmullo, balón, pájaros | Murmullo, sillas, hojas |
| Primera decisión | Sentarse o quedarse de pie | Correr el termo, guardar el puesto o ceder el propio | Silla al lado, al frente o prestada |
| Segunda decisión | Apretar, marcar o dejar la tabla floja | Contar lo de Evelio, animar a Nubia o callar | Servir, hacer una seña o despedirse |

El **Día de las Sillas Afuera** existe solo en esta historia. Su única regla: nadie se sienta en la silla que trajo. No tiene fecha ni representa una tradición real. Al integrarlo, lo debe activar la historia, no el calendario del juego ni la lista de festivos.

## Consecuencias

| Decisión | Qué cambia |
|---|---|
| Tabla apretada | Aguanta sin sonar el domingo y el festivo |
| Tabla marcada | Sigue floja; el trapo rojo avisa los otros dos días |
| Tabla sin arreglar | Cruje el domingo y el festivo |
| Termo | Cambia lo que dice Evelio al volver y dónde queda el termo |
| Contar la confidencia | Nubia llega el festivo, pero Evelio recuerda que lo dijo en confianza |
| Animar a Nubia | Ella llega el festivo con el paraguas partido |
| Callar | Ella se queda en la esquina; aparece la opción de hacerle una seña |
| Silla | Cambia su lugar en la plaza y el cierre del día |

`contar` solo aparece si se escuchó a Evelio el martes. No hay puntaje, dinero ni final correcto. Hay seis finales.

## Omitir, salir y retomar

- **Omitir** siempre está disponible y salta el resto del día. Lo ya decidido se conserva; lo demás queda sin decidir. No se descuenta nada.
- Con los tres días omitidos, la plaza se vacía y el banco se queda.
- **Levantarse** sale sin perder nada. Se guarda después de cada decisión.
- **Retomar** dice en una frase dónde se iba y vuelve a mostrar la última escena, sin el cierre del día anterior ni los sonidos puntuales. Solo se guardan la versión y la lista de pasos.
- Si falla el guardado, el lector borra el `.tmp` que él mismo creó y conserva la partida anterior. Si ya había un `.tmp`, no lo toca y avisa con un error.
- Una partida dañada, de otra versión o con una opción imposible se rechaza sin tocar el archivo.

Si cambian los identificadores o las condiciones, hay que subir `version`. No hay migración.

## Sonido

No hay música, tampoco de fondo ni al terminar. Son 14 sonidos, pensados para generarse con WebAudio: cada ficha describe el timbre, el volumen y el subtítulo. **Aún no hay audio que se pueda oír**; la terminal muestra los subtítulos.

- Los de ambiente van en bucle, con intervalos irregulares para que no parezcan un ritmo. Cada día suma como máximo 0,5 de volumen.
- Los puntuales acompañan una acción visible y no pasan de 0,35.
- Ninguna decisión depende de oír algo. Al retomar no se repiten los puntuales.

## La plaza

Mide 28 × 22 m. `x` crece al este y `z` al sur, como en el juego. Las medidas son inventadas.

- El banco está en el centro, mirando al sur, con un árbol atrás, una pila a un lado y un farol.
- Se entra por el sur y se llega en línea recta, sin escalones. Si la silla está al frente, se rodea.
- La esquina donde espera Nubia se ve desde el banco.
- Solo se dibuja una de las tres sillas del plano, según la decisión. Las demás sillas del festivo son decorado y deben dejar libre la llegada.

En el juego bastan un botón para hablar, las opciones, **Omitir** y **Levantarse**. Sin límite de tiempo: mientras se decide, los personajes esperan. En el celular, los diálogos van abajo y no tapan el banco.

## Para integrarla

1. Llamar a `vista` y dibujar sus líneas. Cada una lleva su `dia`, para cambiar la escena entre el cierre de uno y la entrada del siguiente. Al retomar, dibujar solo las líneas cuyo `dia` coincide con el de la vista y no reproducir su sonido `s`, como hace `jugar.mjs`.
2. Aplicar `mundo` a los objetos: tabla, termo, silla y Nubia.
3. Guardar la partida dentro del estado normal del juego.
4. Probar en escritorio y celular: cámara, rodeo de la silla, subtítulos, salida y regreso.

## Límites

- No hay escena en 3D, audio ni prueba en navegador o con varios jugadores.
- No se consultó el issue en GitHub, porque el encargo excluía la red. Falta comparar esta propuesta con sus criterios y comentarios.
- No la ha revisado una persona hablante de español colombiano.
- Las pruebas comprueban estructura y consecuencias, no si la conversación suena natural.
- `npm test` no incluye esta carpeta; hay que usar la orden de arriba.
