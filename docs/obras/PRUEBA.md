# Plan de prueba: una cancha y un puente que se quedan

Para la futura versión jugable del [diseño](DISENO.md). **Todo está pendiente.** No se empieza antes de que Sander apruebe el resultado de la prueba de #162.

## 0. Puerta de entrada

- [ ] #162 se jugó completa con Sander y otras dos personas.
- [ ] Sander decidió seguir, por escrito, en el issue.
- [ ] Se revisaron los nombres, las tareas y los números de este diseño con lo aprendido.

Si falta una casilla, no se escribe código del juego.

## 1. Cálculo puro

Sin navegador. Primero se escriben las pruebas y se ve que fallan.

| N.º | Comprobar | Resultado esperado |
|---|---|---|
| 1 | Aportes de 4, 5, 7 y 8 unidades diarias | Cancha en 10, 8, 6 y 5 días; puente en 12, 10, 7 y 6 |
| 2 | Cualquier mezcla diaria de ayuda y convite | Nunca se salta ni se pierde una fase |
| 3 | Sobrante al terminar la cancha | No pasa al puente. El puente empieza a sumar en el amanecer siguiente |
| 4 | Avanzar `a + b` días de una vez, o `a` y luego `b` | El mismo estado, también con ayuda pendiente en `hoy` |
| 5 | Ayudar o convocar dos veces el mismo día | Cuenta una vez |
| 6 | Días 19, 20, 23 y 24 desde la apertura | Buena, gastada, gastada y buena |
| 7 | Ayudar a reparar los días 20 a 23 | Buena al amanecer siguiente. `desde` toma ese día |
| 8 | 10.000 días sin entrar, desde cada fase | Las dos obras terminadas, en estado bueno o gastado |
| 9 | Día de la partida igual o menor que `visto` | No avanza y no falla |
| 10 | Cambiar el reloj del equipo | No cambia nada |
| 11 | Recorrer los estados alcanzables de `obras` | Tras `JSON.stringify` y `JSON.parse`, el mismo resultado |

## 2. Guardado y actualización

| N.º | Pasos | Resultado esperado |
|---|---|---|
| 12 | Cargar una partida sin `obras` | Mismo saldo, recibos y posición. Se puede empezar |
| 13 | Recargar en cada fase, buena y gastada | Mismas piezas, choques y rutinas |
| 14 | Recargar después de ayudar y antes del amanecer | La ayuda sigue contada y no se puede repetir |
| 15 | Fallar la escritura al ayudar, convocar, reparar y pasar de día | No cambia nada ni sale el texto. Al reintentar funciona una vez |
| 16 | Cerrar justo después de guardar | Al volver está el cambio guardado, una sola vez |
| 17 | Abrir dos pestañas y avanzar en una | La otra no sobrescribe. Sale el aviso existente |
| 18 | Exportar, borrar los datos del sitio e importar | La misma obra |
| 19 | Publicar una segunda versión con otros archivos, como en `test/update.browser.mjs` | Las dos obras siguen en la misma fase |
| 20 | Migrar a reglas con más y con menos unidades, desde cada fase | La fase nunca baja. Lo terminado sigue terminado |
| 21 | Volver a la versión mínima que conserva `obras`, guardar y actualizar otra vez | La clave queda idéntica |
| 22 | `obras` dañada o con una versión futura | El resto carga. La clave queda idéntica y la escena explica por qué no abre |

El caso 21 exige publicar antes esa versión mínima. La base `f34d72f` no sirve: `restore` descarta las claves desconocidas.

## 3. Lo visible y los choques

Se repite en las cinco fases de cada obra y en los dos estados gastados: 12 configuraciones.

| N.º | Comprobar | Resultado esperado |
|---|---|---|
| 23 | Comparar la planta de cada malla sólida con su rectángulo | Diferencia máxima de 2 cm. Ninguna pieza sin pareja |
| 24 | Caminar hacia cada cara accesible de cada pieza | El jugador se detiene a su radio, con 3 cm de margen |
| 25 | Cruzar por donde no se ve nada | Nunca hay un choque invisible |
| 26 | Buscar un camino de la entrada a la tienda | Fases 0 a 3: solo por el paso viejo. Fase 4: también por el puente |
| 27 | Fase 3 del puente: entrar por los dos extremos y por los lados | No se pisa el tablero. La valla se ve desde cada acceso |
| 28 | Subir y bajar las rampas a pie y corriendo | Sin saltos, hundimientos ni caídas |
| 29 | Puente gastado: dos vecinos y el jugador llegan a la vez por lados opuestos | Pasan de uno en uno. Nadie queda atrapado |
| 30 | Cambiar de fase con el jugador en el lote, sobre el puente o junto a la estiba | Aparece en un punto libre y puede caminar |
| 31 | Cambiar el nivel gráfico | Mismas piezas y choques |

Para que el caso 23 sirva, la prueba mide los vértices de la malla. Leer dos veces la misma lista no demuestra nada.

## 4. Rutinas

Se siguen por identificador de persona, el día anterior y el mismo día de la apertura.

| N.º | Rutina | Antes | Después |
|---|---|---|---|
| 32 | Gimnasia | Tres en movimiento y tres esperando en el patio | Seis dentro de la cancha a la vez |
| 33 | Partido | Seis en el camino; se detienen al acercarse el jugador | Tres contra tres, al menos un tiro a un arco y Rosa en la mesa |
| 34 | Pan | Del horno (-20, -10) a la tienda (36, -10) por (9, 30) y (17, 30), en ese orden: 101,7 m | Por el puente en línea recta: 56,0 m. La tienda abre al llegar Berta |
| 35 | Lectura | Nadie cruza de noche; dos lugares | Cuatro personas en la casa |

- [ ] En las fases 1, 2 y 3 siguen las rutinas de antes.
- [ ] Con la obra gastada, las cuatro continúan con los cambios descritos.
- [ ] Nadie atraviesa una pieza ni se teletransporta a la vista.
- [ ] Al irse y volver a la misma hora no hay personas repetidas ni perdidas.

## 5. Recorridos completos

Cada uno empieza con una partida nueva, en 1280 x 720 y en 390 x 844.

| N.º | Recorrido | Resultado esperado |
|---|---|---|
| 36 | Escuchar la propuesta y solo mirar | Cancha el día 10 y puente el día 22 |
| 37 | Trabajar y convocar cada día | Cancha el día 5 y puente el día 11 |
| 38 | Ayudar un día, no entrar durante 30 días de juego y volver | Las dos obras abiertas. Nubia recuerda la ayuda |
| 39 | Encontrar la cancha gastada y ayudar | Se repara al día siguiente, sin repetir fases |
| 40 | Encontrarla gastada y no ayudar | La repara la comunidad 24 días después de la apertura. Sin reproche |
| 41 | Salir en cualquier momento con Esc, botón y mando | Regresa a la isla con los controles libres |
| 42 | Entrar estando en una sala | Se explica que es para una persona. No se envía nada |
| 43 | Jugar sin sonido y con movimiento reducido | Se entiende y se termina |
| 44 | Medir la escena con 14 personas en el perfil móvil | Hasta 120 llamadas, 600.000 triángulos y 250 MB, sin errores |

Capturas desde el mismo punto: las cinco fases y el estado gastado de cada obra, y las cuatro rutinas antes y después. Se revisan a mano.

## 6. Prueba con personas

Tres sesiones separadas, al menos una en teléfono. No se graban voz, cara ni datos personales.

**Única instrucción:** «Visita la vereda y vuelve varios días».

Después de ver una rutina antes y después, sin explicar nada:

1. ¿Qué cambió en la vida de la gente?
2. ¿Quién decidió hacer las obras?
3. ¿Qué crees que pasa si no vuelves en un mes?
4. ¿Repetir las tareas fue corto, justo o largo?
5. ¿Quieres ver qué construyen después?

| Resultado | Qué se hace |
|---|---|
| Las tres notan un cambio en cada obra y quieren seguir | Proponer la siguiente obra |
| Alguien no nota una rutina | Hacerla más visible y repetir con otra persona |
| Dos dicen que las tareas son largas | Bajar unidades y recalcular las tablas |
| Alguien teme perder la obra si no entra | Corregir los textos antes de publicar |

## 7. Relación con «Listo cuando» de #163

| Requisito | Casos |
|---|---|
| Una cancha y un puente se construyen de principio a fin | 1 a 3, 36 y 37 |
| Cada obra cambia al menos dos rutinas observables | 32 a 35 y parte 6 |
| Lo visible y las colisiones coinciden en cada etapa | 23 a 31 |
| La obra sigue ahí tras recargar y actualizar | 8, 12 a 22 y 38 |
