# La Segunda Almohada (#111)

Hostal y huéspedes adultos ficticios. El menú **Ruta · La Segunda Almohada** marca la puerta de la calle 5 en San Andrés. Entra a pie, paga $12.000 en recepción, sube con la llave C1 y acércate a la litera. La llave vence a las 11:00 del día siguiente. No se asigna esta historia a ningún alojamiento real. Los demás alojamientos mantienen su descanso tranquilo.

## Jugar

- Pulsa F / X o toca la acción. En el panel usa arriba y abajo, la cruceta o el mando izquierdo y F / X para elegir. También funcionan Tab e Intro. **Volver**, Esc o B cierran el panel sin completar la noche ni elegir por ti. El foco vuelve a la acción original.
- Hay cuatro literas con letras y niveles. La puerta suena detrás. Los subtítulos indican la fuente aunque se desactive el sonido. **Humor sexual** comienza desactivado; cambia solo la broma del tornillo. No se representa ninguna acción íntima. **Saltar** permite pasar al desayuno con descanso normal.
- La función dura 34 segundos reales. Las horas de los subtítulos son narrativas. El descanso recupera una parte de la energía que falta. Los tapones y la almohada reducen el sonido y mejoran el descanso. Puedes pedir silencio, mover tu litera vacía, avisar a recepción, cambiar de cama, salir a la terraza o hacer ruido y aguantar el reclamo de Luz.
- El desayuno se guarda junto con la energía y el punto de regreso. Si interrumpes la partida, vuelve a la cama o pide el desayuno pendiente en recepción. Contrasta el nombre que oíste entre las bolsas con la versión de Sol. Hablar en privado elimina el ronquido, el chiste cambia la cama de Dani y el chisme provoca la alarma. Puedes callar o pedir disculpas tras el chiste o el chisme. Cada reserva admite un descanso. Para otra noche devuelve la llave y vuelve a registrarte.
- Solo hay un descanso por noche, aunque se cambie de llave. La siguiente noche empieza con el cambio de turno a las 11:00. Saltar no da energía extra ni revela la pista de las bolsas si no apareció. Con movimiento reducido no se enciende la luz de golpe.
- **Pasar a las 07:00** solo se ofrece sin conexión multijugador. Ni empezar, aceptar una invitación, terminar, saltar ni perder la conexión adelanta el reloj.

## Sesión y privacidad

Cada jugador reserva y abre el panel en su propia visita. Uno elige **Invitar** y el otro **Unirse** antes de 15 segundos. El organizador inicia la función y también puede invitar durante la noche. La conexión de juego solo recibe mensajes dirigidos al participante elegido. Una oferta no contiene el programa. Solo tras la aceptación se comparten semilla, variante, revisión y tiempo de la función con un identificador efímero. No se envían poses interiores, inventario, llave, preferencias ni texto de las conversaciones. La posición exterior permanece en la puerta. La reserva se valida en cada cliente, no existe un servidor que certifique el inventario ajeno.

Se reproduce el programa del organizador; la siguiente variante personal se aplica al organizar o jugar a solas. El invitado tardío no reproduce la cola de eventos anteriores. La salida revoca la participación. Si el organizador desaparece, no hay que esperar una votación: antes del inicio se puede empezar localmente y después se sigue desde el tramo confirmado. Una nueva conexión no hereda las autorizaciones anteriores.

## Verificación

- `node test/dormitorio-p2p.mjs` tras compilar, sin otras suites: tres Chrome con señalización WebRTC real. Primero se comprueba que Luna no recibe la sesión sin llave y que Mar deja de recibir sincronizaciones al salir, entre dos barreras en el canal abierto. Luego Mar vuelve, Luna se registra y entra entre los segundos 9,5 y 12 y Sol se desconecta al empezar las bolsas. Se retarda la entrega de mensajes del dormitorio 90, 35 y 360 ms respectivamente para Sol, Mar y Luna. No se altera el reloj.
- Cada inicio de Web Audio registra el identificador de la partitura y `AudioContext.currentTime` en segundos. Un analizador independiente detecta señal después del filtro y de la ganancia. La prueba compara esos instantes en milisegundos sobre la misma máquina (`performance.timeOrigin + performance.now()`), no los orígenes distintos de los tres contextos de audio. Se exige cada sonido esperado una sola vez, sin reproducir el pasado al entrar, con un máximo de 450 ms tanto entre participantes como respecto a la partitura desde el primer ronquido. El margen incluye el retardo desigual y el muestreo de salida. No mide la latencia física de los altavoces.
- `node --test test/dormitorio*.test.mjs test/noche.test.mjs`: reloj manual, tres clientes en memoria, consentimiento, privacidad, relevo, caducidad, persistencia, procedencia espacial y filtros con contexto simulado.
- `npm run build` y `node test/dormitorio.browser.mjs`: Chrome, Web Audio real, guardado fallido y reintento, recarga, siguiente reserva, presupuesto móvil y capturas `dist/schermen/dormitorio-{pc,movil}-{noche,terraza,desayuno}.png`.
