# La última página

Propuesta jugable para el issue #191: historia original y ficticia de una familia. Irene espera afuera, visita a su papá, comparte con él una novela a la que le falta una página y lo acompaña en su primer día en libertad. La novela, *El farolero de la loma*, también es inventada.

Todavía no está integrada en el juego. Se lee en la terminal, sin red ni dependencias.

```sh
node docs/visita/jugar.mjs              # sin guardar
node docs/visita/jugar.mjs partida.json # guarda y retoma
node --test docs/visita/visita.test.mjs
```

## Archivos

| Archivo | Contenido |
|---|---|
| `historia.json` | Capítulos, diálogos, opciones y finales |
| `motor.mjs` | Estado, avance, regreso, guardado y carga; funciones puras |
| `jugar.mjs` | Lector de terminal |
| `visita.test.mjs` | Recorrido completo y pruebas del lector |

## Personas

- **Irene**, adulta. Es quien decide. Quiere a su papá y sigue brava con él.
- **Tobías**, el papá. Bromea cuando le da pena. No se cuenta por qué estuvo preso.
- **Nico**, el hermano adolescente. Puede no entrar y nadie lo castiga por eso. Nunca se queda solo.
- **Tía Amparo** y **Doña Cleo**, que también espera.

## Decisiones

| Capítulo | Decisión | Vuelve en |
|---|---|---|
| Afuera | Sentarse con Doña Cleo o quedarse aparte | La conversación de la espera |
| Afuera | Preguntarle a Nico qué quiere o pedirle que entre | La visita |
| La visita | Contar que se vendió la máquina de coser o callarlo | La llegada a la casa |
| La visita | Decir la rabia o acompañar en silencio | La noche del libro |
| El libro | Copiar la página, inventar otro final o guardarla | La última noche |
| El primer día | Abrir los brazos o proponer caminar | El camino a la casa |
| El primer día | Esperar junto a la puerta o decir que está abierta | La última noche |
| El primer día | Leer juntos, escribir al margen o dejarlo para mañana | Cada opción lleva a su final |

No hay puntaje ni final correcto. Callar no se castiga: cambia la conversación que viene después.

## Omitir, volver y retomar

- **Omitir** pasa al capítulo siguiente con un resumen breve. Conserva lo ya decidido y no decide nada por la persona. Omitir el último capítulo lleva a un cierre neutro.
- **Volver** deshace un paso, también desde un final.
- **Retomar** usa solo la lista de decisiones. El archivo se escribe después de cada paso. Si está dañado o es de otra versión, se rechaza sin modificarlo.

Al cambiar las opciones o su orden hay que subir `version`. Las partidas anteriores dejan de cargarse; no hay migración.

## Rutas de prueba

Los nombres son los `id` de las opciones.

| Ruta | Pasos | Final |
|---|---|---|
| cercana | sentarse, preguntar, verdad, reclamar, copiar, abrazar, esperar, leer | `fin-juntos` |
| callada | aparte, pedir, callar, acompanar, inventar, caminar, contarle, escribir | `fin-margen` |
| pendiente | sentarse, pedir, callar, reclamar, guardar, caminar, esperar, dejar | `fin-manana` |
| omitida | omitir en los cuatro capítulos | `fin-omitido` |
| parcial | sentarse, omitir, verdad, omitir, copiar, abrazar, omitir | `fin-omitido` |

La prueba recorre además las 3.724 rutas posibles sin volver atrás, 576 de ellas sin omitir nada. Comprueba que todas terminan, que cada línea se puede alcanzar y que ninguna variante queda sin texto.

## Límites

- Todo es ficticio. No se nombra ningún lugar ni institución y no se describen requisitos, controles ni procedimientos. No sirve como guía para una visita.
- El texto no se basa en testimonios ni en fuentes externas. **Ninguna persona con experiencia propia de visitas, prisión o regreso lo ha revisado.** Conviene esa lectura antes de publicarlo.
- Tampoco lo ha revisado una persona hablante de español colombiano. El trato de usted en la familia es una elección de tono, no una regla para todo el país.
- Las pruebas comprueban la estructura, no si la historia conmueve o si suena natural.
- `npm test` no incluye esta carpeta; hay que usar la orden de arriba.
