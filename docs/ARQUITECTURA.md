# Arquitectura

Juego de navegador con Three.js, módulos ES estándar y esbuild. Sin servidor de juego propio. Todo lo que se escribe o se habla dentro del mundo está en español: letreros, menús, placas, grafitis, radio y voces. Ahí nunca se usa `ctx.t`. La interfaz y los subtítulos son multilingües mediante `ctx.t(nl, es)`; el README, esta documentación y los issues están en español. No se usan rayas largas en los textos.

## Mundo

- Metros desde 81,715° O, 12,54° N. `x` este, `y` arriba, `z` sur. Yaw 0 mira al norte (`-z`); hacia adelante es `(-sin yaw, -cos yaw)`.
- `ctx.world` es de solo lectura: `height(x,z)`, `onLand(x,z)`, `land`, `roads`, `places`, `areas`, `trees`, `buildings`. Ver `src/world.js`.
- `levels: 0` en un edificio significa desconocido.

### Domicilios entre dos jugadores en San Andrés

En el menú, **Celular · Domi Azul** permite elegir a otra persona del grupo. El cliente reserva $16.000 del juego por un arroz con coco. La cocina empieza cuando la otra persona acepta. El repartidor sigue la ruta hasta la puerta de La Olla Azul, recoge y espera la confirmación antes de salir hacia Puesto Nube. Allí avisa «Estoy afuera». Para confirmar, ambos deben estar detenidos junto al puesto. El pago es fijo ($4.000 del juego); no hay plazo, premio por rapidez ni descuento por lluvia. Nombre y valores ficticios en `src/game/domicilio.js`.

`domi1` comunica estados por el canal directo de la partida. El anfitrión no decide. Cada cambio usa `inventory.change`: el pedido, el saldo y el recibo se guardan juntos. El cliente registra la entrega o devuelve la reserva si no recibió el pedido. Su decisión sigue disponible en el historial aunque ya esté haciendo otro pedido. El repartidor puede retirarse antes de avisar; después del aviso, si pide cancelar, necesita volver a conectar con el cliente para saber si este ya confirmó. Una desconexión no implica cancelación. Volver al mismo grupo con el mismo perfil; no hay recuperación si se borra el perfil ni coordinación entre pestañas de una misma partida.

Con **Dejar pago pendiente** y **Archivar y seguir**, el repartidor libera el turno y solicita el cierre. Los pedidos en `return` de partidas anteriores también pasan a `pendingDeliveries`. Sin respuesta no se registra ni pago ni cancelación. Al reconectar, el cliente comunica su decisión guardada o, si todavía no confirmó, atiende la solicitud de cancelación. El repartidor guarda el recibo, actualiza el saldo y retira solo ese pendiente en una misma escritura. Si falla, vuelve a consultar. El pedido activo no cambia.

`node test/domicilio-p2p.mjs` usa tres perfiles de Chrome, señalización en memoria y WebRTC local sin servidores ICE. La prueba coloca a los jugadores en los puntos de encuentro. Incluye recarga durante el reparto y caída del cliente después de guardar y antes de comunicar el pago. El repartidor archiva ese cobro, recarga, termina otro reparto y empieza un tercero antes de recibir la primera respuesta. Se simulan fallos de escritura y se repite la respuesta por WebRTC. Con `ROUTE=1` el segundo reparto se hace en carrito por las calles con tráfico, desde la puerta del local hasta el puesto. `test/domicilio-ruta.test.mjs` comprueba el trayecto sin tráfico con la misma red vial y el mismo controlador.

### Casas de San Andrés

`src/buildings/style.js` separa la geometría conocida de las decisiones visuales. La semilla es el identificador del contorno. `regiones['san-andres']` distingue North End del resto de la isla; las proporciones de madera, concreto y comercio son decisiones del juego, no un inventario de materiales. Los pisos conocidos prevalecen. Los lugares con nombre se asignan antes de elegir cortinas y avisos ficticios. La calidad gráfica no decide la posición de los obstáculos.

Recorrido de prueba: 90 m de la Avenida La Loma Barrack desde `(-162.13, -2454.96)` hasta `(-114, -2530.6)`, siguiendo la curva hacia el norte. Buscar la placa con esperas y tanque (14167), la casa sobre pilotes (1296) y la tienda con cortina (6958). Son ejemplos del generador común, no excepciones por identificador. La [arquitectura isleña](https://catedra-raizal.org/pages/cultura/arquitectura) inspira los canales y la cisterna; ver también el [estudio sobre pilotes](https://repositorio.unal.edu.co/bitstreams/d5b329b2-b10d-412f-9ace-9313a96255c4/download) y las [casas frente a la vía en La Loma](https://revistaaleph.com.co/casa-islena-patrimonio-cultural-san-andres).

- `streetFronts` elige una cara sin mover ningún vértice. Si hay un interior, mandan la posición y la orientación de `puerta`. Solo `interiors` dibuja el acceso y su letrero. Una cortina cerrada identifica los locales ficticios.
- El trabajador envía al inicio alturas, mallas lejanas, avisos por orden de edificio y tramos de reja. Los dos tramos dejan dos metros libres en el centro. Para admitir el antejardín se comprueban los accesos, las otras casas y tanto el eje original como las secciones de la calzada. `drive.space` conserva esos segmentos aunque se descargue el barrio.
- `buildings.update` elige el bloque pendiente más próximo. A los 110 m de detalle móvil o 205 m de escritorio se suman 22 m y dos segundos de marcha (hasta 75 m adicionales), a escala de la distancia de visión. Solo hay un pedido en vuelo. Se descarta una respuesta que ya no se necesita. Cada cuadro incorpora y retira como máximo un lote de cada tipo. Se conserva la malla cercana hasta 130 m más allá del umbral y se libera con `dispose`; los materiales se comparten. La malla lejana cubre la espera. La máscara de contacto no depende de la llegada del detalle.
- `makeBlock` agrupa pilotes, terrazas, antejardines y accesorios. La base oscura cierra las casas elevadas y la veranda. En vez de peldaños altos sin apoyo, la entrada sigue los triángulos del terreno a 4,7 cm de altura. Los postigos estrechos, la canal, la bajante y la cisterna comparten el lote.
- En `material.js` el byte `surface` reserva los códigos 8 y 16 para barandas y postigos. En los muros los tres bits bajos identifican la superficie, los dos siguientes el dibujo de reja y los tres altos la baldosa, la cortina y el segundo piso gris. Las juntas y barras usan `fwidth`. La reja de la ventana atenúa también la luz nocturna. La del jardín se dibuja en un solo plano por tramo y el zócalo permanece en ambos niveles.

## Módulos

Cada archivo de `src/modules/` exporta `create(ctx)` y devuelve `{ update(dt)?, ... }`. Los archivos auxiliares están en `src/<module>/`. Un módulo no importa otro módulo: se comunican mediante `ctx`.

| Módulo | Escribe | Lee |
|---|---|---|
| `terrain`, `roads` | mallas propias | world |
| `buildings` | mallas propias, fachadas, ventanas iluminadas | clock |
| `nature` | luz, cielo, niebla, mar, árboles, `clock.rate`, `weather` | player |
| `props` | mallas propias, añade objetos sólidos a `ctx.trunks` | world, nature |
| `drive` | `player`, `input`, `camera`, entrada de teclado, táctil y mando | dynamic, weather, world |
| `water` | nadar, bucear, lancha, pescar; `player` mientras `player.busy` sea `'water'` | sea, world |
| `bus` | pasajero del bus: `player` y cámara mientras `player.busy` sea `'bus'`; `ctx.busride` (`canBoard`, `board`, `alight`) | life, drive.space, input |
| `life` | `dynamic`: tráfico, gente, animales | player, peers, clock, net.host |
| `futbol` | cancha de fútbol playa en Spratt Bight, partido tres contra tres, `player` y cámara mientras `player.busy` sea `'futbol'`; `ctx.futbol` (`near`, `open`, `start`, `stop`, `peerStep(id)`; en modo de prueba también `state()`, `kick()`, `place()`) | drive.space, peers, net, input |
| `baile` | local de baile ficticio en Spratt Bight, juego de ritmo, `player` y cámara mientras `player.busy` sea `'baile'`; `ctx.baile` (`near`, `open`, `start`, `stop`) | drive.space, peers, net |
| `net` | `peers`, `net` | player, clock, weather |
| `police` | un puesto de control en la Vía Circunvalar, el agente, el panel de papeles; `ctx.police` (`checkpoint`, `control()`; en modo de prueba también `state()`) | player, clock, `ctx.helmet`, `ctx.warnings` |
| `interiors` | `ctx.interiors`, escena y cámara locales, `player.busy` durante la visita | drive, input, clock, inventory, peers |
| `game` | misiones, dinero, propiedades, hud, minimapa, radio; `ctx.inventory`, `ctx.helmet` (casco comprado y puesto) y `ctx.warnings` | todo |

## Eventos en `ctx.bus`

| Nombre | De | Contenido |
|---|---|---|
| `hit` | drive | `{ kind, id, speed }` |
| `enter`, `exit` | drive | `{ vehicle }` |
| `vehicle` | game | `{ vehicle }`: drive cambia de vehículo |
| `teleport` | game, net | `{ x, z, yaw }`: drive mueve al jugador |
| `notify` | todos | `{ text, kind }`: game muestra un aviso |
| `money` | game | `{ amount, balance, reason }` |
| `police` | police | `{ kind: 'warning' }` suma una advertencia; `{ kind: 'fine', amount, reason }` suma una multa y la cobra game con la clave `fine<n>` |
| `net:msg` | net | `{ from, type, data }`; se envía con `ctx.net.send(type, data)` |
| `futbol:state2`, `futbol:join2`, `futbol:kick2`, `futbol:again2`, `futbol:ack2` | futbol, por `net:msg` | estado, entrada, toque, nueva ronda y confirmación de fase. Ante dos inicios simultáneos se elige una sola partida por antigüedad e identificador. Un puesto pendiente se cancela al perder la conexión o tras ocho segundos. Los cambios de fase se envían de inmediato y quedan provisionales hasta que los demás puestos confirmen la recepción. |
| `futbol:relay2` | futbol, por `net:msg` | Si se pierde el líder y quedan varios puestos, se congela la simulación. Se conserva la lista anterior al corte. La primera plaza restante necesita el acuerdo de todas las demás sobre ronda, puestos, revisión, marcador, fase y saque y la confirmación de su propuesta y del estado de relevo. Si hay discrepancias se puede salir o aceptar por unanimidad una ronda nueva. Con una sola plaza restante el relevo sigue siendo directo. |
| `futbol:seat2` | futbol, por `net:msg` | A partir de la tercera plaza, los puestos actuales confirman la reserva antes de concederla y la persona entrante confirma su llegada antes de publicarla. Si se corta el relevo entre ambas confirmaciones, la reserva permite acordar una ronda nueva sin aceptar un marcador ajeno. |
| `dance:ask`, `dance:yes`, `dance:no`, `dance:start`, `dance:cancel`, `dance:stop` | baile, por `net:msg` | invitación a bailar (`kind`, `to`, `group`), respuesta, ritmo con el que alguien baila y parada |
| `net:host` | net | `{ host }`: indica si este jugador es el anfitrión |
| `lang` | context | `'nl'` o `'es'` |
| `gfx` | main | `ctx.gfx` después de un cambio de nivel |

Vehículos (identificadores del código): `golfkar` (carrito de golf), `scooter`, `motor` (moto), `auto` (carro), `taxi`, `voet` (a pie), `bus` (solo como pasajero; `player.mode` es `'bus'` de pie o `'buszit'` sentado).

`ctx.trunks` (troncos), `ctx.sea` (altura de las olas y fondo) y `ctx.life` (`near`, `startCrabs`, `snapshot`, `apply`, `next(bus)` para la parada siguiente) vienen de nature, terrain y life. `ctx.paused` detiene drive, life, water, police y bus mientras se juega a solas. Los eventos `earn`, `buy` y `found` van de water a game; `buy` también viene de drive (la clínica después de una caída, solo si hay saldo) y `police` viene de police.

Zonas reservadas: `ctx.reserved` (`[{ x, z, r }]`, lo fija `main.js` antes de colocar accesorios) saca del bosque las plantas que caen dentro y `props` no pone sombrillas ni lanchas ahí; la cancha de fútbol es la primera. `ctx.quiet` (`[{ x, z, r }]`, lo llenan los módulos con pista propia) es para la vida de la isla: en `life` nadie aparece ni pasea dentro.

Fútbol playa: la cancha está en la arena de Spratt Bight, lejos del salón de baile. `main.js` la busca con `findSpot` (`src/futbol/spot.js`) en espiral desde la semilla del salón: seca, plana (menos de 60 cm de desnivel), de arena, sin edificios ni agua, con el eje largo paralelo a la costa y el eje corto hacia tierra adentro; las coordenadas quedan en `ctx.futbol.spot` y la prueba de navegador las imprime. El recinto es de geometría propia (`src/futbol/pitch.js`): arena rastrillada con líneas pintadas en un canvas, dos arcos con red, banderines, un letrero en español y dos espectadores; los postes son sólidos. La lógica pura está en `src/futbol/model.js` y se prueba con `test/futbol.test.mjs`: tres contra tres (dos de campo y un portero por equipo), balón con gravedad, bote y frenado en la arena, toque corto o F para pasar al compañero de adelante, Espacio mantenido para tirar (la fuerza es el tiempo mantenido, con ayuda de puntería hacia el arco), postes y travesaño que devuelven el balón, gol, fuera con saque para el otro equipo, saque inicial después de cada gol y ronda de dos minutos o hasta tres goles. La IA va al balón, conduce, tira cerca del arco y el portero cubre y despeja. La cámara, por encima de la cancha, se acerca hasta que la cancha entera cabe en la pantalla (en vertical, detrás del arco oeste) incluso con el balón en una esquina; el aviso de la cancha, el marcador y `Parar` están en una tira `futbol-`, y en pantallas táctiles hay una palanca y el botón `Patear`. Quien juega viaja como `mode: 'futbol'` (solo a pie, ver `valid`); la vista de red lo dibuja siempre, con la camiseta de su equipo y el paso que presta el módulo (`ctx.futbol.peerStep(id)`), así un espectador también lo ve y nadie queda dibujado dos veces. Hay seis puestos fijos, incluidos los dos arqueros; la IA cubre las vacantes y las demás personas pueden mirar. Quien inicia el partido simula el balón y la IA, incluso si luego entra el anfitrión del mundo. Al salir, le sustituye la primera persona que siga jugando en orden de puesto. `src/futbol/session.js` comprueba titular, ronda y secuencia. `futbol:state2` comparte unas diez veces por segundo el estado de los puestos, el balón, el marcador, los relojes y los datos del saque con jugadores y espectadores. Los participantes envían su posición normal y usan `futbol:join2`, `futbol:kick2` y `futbol:again2` para entrar, patear y pedir otra ronda. Los mensajes de la primera versión no se mezclan con los de esta. Esc o `Parar` deja la cancha junto al letrero. `test/futbol.browser.mjs` cubre una ronda completa con la red simulada; tras construir, `node test/futbol-p2p.mjs` abre dos mundos con señalización real: las dos personas juegan el mismo partido, quien lo lleva marca un gol y la otra pantalla recibe el marcador, el balón y la fase de gol.

Estado del juego (`src/game/state.js`): además de dinero, trabajo y vivienda guarda `helmet` (casco comprado), `wear` (puesto o guardado), `warnings` y `fines`. Son las claves de `added`: una partida guardada antes de que existieran usa el valor por defecto y sigue funcionando; el resto de las claves sigue siendo obligatorio.

Caídas: en `scooter` o `motor`, un choque a más de 7 m/s contra algo hace caer al conductor. Con casco es un tropiezo de 0,8 s sin coste; sin casco son 2,5 s sin poder acelerar y después la clínica cobra 45.000. Durante la caída `player.fall` es mayor que cero, la entrada se ignora y subir o bajar no funciona; no se envía por la red.

Bus de la vía circunvalar: `world.stops` son las paradas de OpenStreetMap (`paradas` en osm.json, `scripts/data/paradas.py`). El tráfico para al lado derecho de cada parada (`dwell`, `stop`); donde faltan más de 2 km añade paradas estimadas, marcadas como tales. Subir: a pie, junto a la puerta y con puertas abiertas, F. Dentro: WASD o botones caminan por el pasillo en el marco del bus (`src/bus/model.js`), F sienta o levanta, E baja solo con el bus parado. Los pasajeros se envían como posición normal con `vehicle: 'bus'`, así que los demás los ven en su asiento.

Baile: `Rincón del Son` es un bar ficticio en la playa de Spratt Bight (`src/baile/floor.js`, modelos propios). A pie, cerca de la tarima, F abre el menú: cinco ritmos (cumbia 96, salsa 180, champeta 130, reggae 76, vallenato 120 BPM), solo, en pareja o en grupo, y calibración del retraso. La partida es local (`src/baile/model.js`): cuatro carriles con D F J K, botones táctiles o los cuatro botones de la cara del mando, ventanas de 50, 100 y 160 ms, pulso visible en la línea y en las luces de la tarima, puntaje sobre el propio reloj con el retraso guardado en `localStorage`. La música es propia y sintetizada con WebAudio (`src/baile/music.js`), sin grabaciones; sin sonido se juega igual. La acción F y su aviso comparten prioridad: trabajo en el hotel, puerta, bus, baile, vehículo y objetivo habitual. La tarima se instala en terreno llano y la cámara deja la cabeza por debajo del marcador. La medición queda en el menú de calibración, no sobre la pista. `Listo`, `Parar`, Esc, el final, la pérdida de pareja, la caída, la detención y el teletransporte cierran el contexto de audio.

Cada invitación dura quince segundos. Solo cuenta el sí de un invitado conectado con el mismo `id`, ritmo, modalidad y destinatario. En pareja se espera hasta cinco segundos tras el sí por un `dance:start` dirigido por quien invitó. En grupo se muestran las respuestas y se decide al contestar todos, al vencer el plazo o con `Empezar` si hay algún sí. Sin aceptaciones se ofrece bailar solo. Una única confirmación `dance:start` lleva `members` (quien invita primero) e `inicio` (milisegundos de época, con 800 ms de margen). Cada participante ajusta la cuenta atrás si su reloj coincide; si no, usa la entrada local. Se reservan cinco segundos para recibir la decisión de grupo, nunca para votar tarde. Un anuncio de ritmo sin identificador no confirma nada. `dance:cancel` cierra la invitación y se puede ignorar en clientes anteriores. La espera se revisa incluso en pausa, también al salir la última conexión. Prueba con tres mundos: `node test/baile-p2p.mjs`.

En pareja o en grupo solo se baila después de un sí, por mensaje entre jugadores o con uno de los tres personajes ficticios del local, y Esc o `Parar` corta al instante. Los pasos son ciclos propios horneados en `data/modellen/mensen.bin` (`scripts/data/mensen.mjs`, dos tiempos por ciclo, `tempo` en ciclos por segundo); quien baila viaja como `mode: 'baile'` y lo dibuja siempre la vista de red, con el paso del ritmo que le presta el módulo (`ctx.baile.peerStep`), así un espectador también lo ve y nadie queda dibujado dos veces. La música avanza por cuartos de tiempo (`events` en `src/baile/music.js`, probado sin audio en `test/baile.music.test.mjs`); con sonido el reloj de la ronda es el del audio, para que notas y música no se separen.

Mar: `ctx.drive.space.shore(x, z)` da los metros desde la costa y `ground(x, z)` el suelo visible, también bajo el agua. Los vehículos se apagan si el agua es muy profunda; a pie sigue `water:enter`. Ratón: arrastrar con el botón derecho para acelerar, frenar y girar; con el izquierdo para mirar. Zoom: rueda del ratón o pellizco con dos dedos. Teclas: F acción, E subir y bajar, C vista, R volver a la vía, M mapa, B mar, Esc menú. En el bus: F sentarse o pararse, E bajar.

Los perfiles `suv`, `pickup` y `golfkar-lang` se pueden usar también en `stand`. La red anuncia el modelo con `drive:model` antes de la pose compatible (auto o carrito).

A pie, F abre las opciones del vehículo a 4,5 m o menos (máximo 1 m/s, nunca el bus). El tráfico usa una reserva por solicitante y vehículo, identificada por anfitrión, solicitante, id, modalidad y turno con inicio aleatorio por sesión:

1. `drive:reserve` abre una solicitud de 4 s. No se usa la operación destructiva anterior. Si el anfitrión no entiende la petición, vence sin efecto.
2. El anfitrión valida la pose, inmoviliza la fila durante un máximo de 6 s y difunde `drive:hold`. Antes de enviar `drive:offer` exige `drive:ready` del solicitante y de los demás pares compatibles para que el siguiente anfitrión conozca la reserva. Sin respuesta no hay entrega. `drive:deny` rechaza una petición; `drive:cancel` libera la reserva.
3. Solo el solicitante que aún espera esa oferta puede subir. Si falla, cancela. Si sube, difunde `drive:confirm` y reintenta cada 750 ms hasta `drive:done` o el fin del plazo. Si vence una reserva ya ofrecida, o heredada de otro anfitrión, la fila se retira y no se entrega de nuevo: alguien pudo subir. Una reserva sin oferta o cancelada vuelve al tráfico. La confirmación retira la fila una sola vez; las instantáneas atrasadas no la recrean. Al cambiar de anfitrión se reenvían las confirmaciones propias y se conservan las reservas pendientes mientras se reconstruyen los carriles. El protocolo presupone una sala conectada y no resuelve particiones permanentes entre anfitriones independientes.

`drive:version` 2 anuncia la octava columna de `life.snapshot` (casco, pasajeros, equipaje y caída). Sin anuncio se envían siete columnas. `drive.source` distingue un uso temporal y no sustituye `parked`. Al salir de un vehículo tomado se deja de usar. Solo un peatón a 24 m o menos sin paredes interpuestas genera `police:theft`. Devolución, multa de juego o reclamo ante el agente.

Taxi: a pie, pedir uno en el menú o elegir Viajar junto a un taxi detenido. `game/mobility.js` calcula las rutas por la red vial y enseña el precio de juego antes de confirmar. Antes de cobrar se comprueba que se puede subir y que el punto está libre y seco, sin contar el propio taxi. El pago es la última condición de entrada; si falla no se inicia la ruta ni se retira el taxi. Al bajar se busca suelo seco en los costados, alrededor o en la vía más próxima. Después de subir, `drive` sigue los puntos de la ruta, deja libre la cámara y permite bajar antes con E sin nuevo cobro.

Conducción automática: marcar un punto en el mapa y pulsar «Conducción automática». Sin marca nueva se usa el destino actual. P o la derecha de la cruceta permiten iniciar y parar durante la marcha. En el mapa, la cruceta vertical recorre los botones y A confirma al soltar. El botón «Parar» frena; al acelerar, frenar o girar se recupera el mando, sin afectar la cámara. No hay cobro ni excepción policial. El piloto no se ofrece a pie, durante una caída, en taxi o bus, al pasajero ni con préstamo vencido.

`drive/automatic.js` pide a `game/map.js` la misma ruta con datos de carril y cruce. En cada paso físico entrega solo acelerador, freno y volante. Si en 17 s no avanza 80 cm por la ruta, frena y avisa. Usa el freno de mano al llegar para no rodar cuesta abajo. `life/pass.js` comprueba el espacio antes de adelantar: recta suficiente sin cruces, ancho, paredes y trayectorias previstas. Si no hay visibilidad se espera. Solo el anfitrión decide las maniobras del tráfico. Con `traffic:version` 1, una fila de 22 enteros conserva la parada y sus tiempos, la fase, la geometría y el objetivo del adelantamiento. Para pares sin esa capacidad se reducen las filas a ocho o siete columnas y se estima el desplazamiento lateral. En el mapa se marca un punto con las flechas o con izquierda y derecha de la cruceta y los botones superiores del mando para subir y bajar. El punto amarillo indica dónde se detendrá el vehículo. El alto local `police:signal` frena y desconecta el piloto sin terminar el control. El evento local `traffic:horn` pide un pitido a `drive/audio.js`, con un mínimo de cinco segundos entre sonidos.

Taller Brisa: el menú indica el camino hasta el punto de alquiler. A pie se contrata o se recoge el modelo; al bajar queda disponible otra vez en el taller hasta devolverlo allí. `rental` (cadena vacía en partidas anteriores) y el pago se guardan juntos sin modificar `ride`. Los valores son propuestas de equilibrio del juego.

En el menú, a pie junto al conductor parado, pedir prestado o viajar de pasajero. `game/sharing.js` vincula `ride:request`, `ride:accept` y `ride:end` al par, modelo, modalidad y número de solicitud. El dueño acepta expresamente y durante el préstamo no puede volver a subir al original. Al bajar o perder al par se libera el acuerdo. `ride:alive` confirma la entrada y se renueva cada segundo con respuesta del dueño. El viajero espera hasta 4 s y el dueño hasta 7 s; las poses normales no prolongan el permiso. El controlador consulta `ctx.loanValid()` antes de simular: si vence el permiso, inmoviliza el vehículo hasta que termine la caída y haya una salida libre. La pose `buszit` representa al pasajero remoto sin dibujar otra carrocería. El anfitrión del tráfico no interviene.

## Interiores

`src/interiors/san-andres/tiendas.json` contiene los puntos de © OpenStreetMap contributors (ODbL 1.0) y la configuración ficticia de juego (MIT). Se importa con esbuild para no pedir archivos al entrar. `puerta` es `[x, z, yaw]` sobre la fachada, orientada hacia la calle. En la planta local se entra por `(0, 0)` hacia `-z`. Cada estante es `[x, z, ancho, ...productos]` y reparte el frente en partes iguales. El catálogo define `[nombre, pesos de juego, energía, forma, color]`. El ciclo ficticio de festivos se repite cada 30 días de juego. Los cierres comprobados se anotan en `correcciones-tiendas.json` con `id`, `fuente` y `fecha`.

Al entrar a pie, `drive` sigue leyendo controles y deja al jugador público en la puerta. `interiors` dibuja una sola sala, con cámara en primera persona y colisiones independientes de la calidad. Al salir libera sus mallas y texturas, descarta la canasta y pide un `teleport` a la acera, incluso después del cierre. F o X toma o paga; E o Y devuelve el último producto o consume uno comprado. También hay botones y se puede consumir desde la bitácora.

`ctx.inventory.change` confirma en un solo guardado el saldo, el recibo único de `pay` y los productos en `found`. La red no interviene. El mensaje opcional `interior` usa `net:msg` con `[id, x, z, yaw]` locales o `null` al salir. Se descartan posiciones imposibles y visitas caducadas. Los clientes antiguos siguen viendo la posición exterior. `node test/interiors-p2p.mjs` comprueba dos jugadores con señalización real.

### La Olla Azul

Desde el menú de pausa se marca la ruta al corrientazo ficticio de North End. Se entra a pie. E o Y selecciona y F o X confirma. También se puede tocar cada opción. El organizador pide mesa, espera a sus amigos y elige «Sentarse». Cada persona pide su plato y acepta una parte fija de los patacones. La propina individual empieza en No. El turno individual de mesero se juega con un cliente ficticio.

`mesa3` distingue la reserva revocable del acuerdo firme sobre el reparto. Cada invitado guarda su ficha y el organizador elegido al unirse. Al sentarse se guarda la lista ordenada de fichas y remitentes, hasta seis. Ver todas las reservas solo permite elegir «Aceptar reparto» o cancelar. Ni el silencio ni una reserva anterior a una baja en tránsito cuentan como aceptación.

El acuerdo fija el número de porciones, no obliga a pedir y no mueve dinero. Solo se anuncia después de guardarlo. Cada jugador guarda las aceptaciones recibidas directamente de los titulares de esa misma lista. Para pedir en grupo hacen falta todas, incluso tras recargar. Si falta una se puede esperar o elegir «Dejar mi porción sin costo», incluso sin anfitrión. La porción queda sin consumir: no se retira el acuerdo ni se traslada el importe a nadie. Un pedido compartido antiguo sin acuerdos verificables y todavía sin pagar tampoco se cobra.

Tras pedir, la partida conserva la lista, el plato y el paso alcanzado. La cuenta visible suma solo pedidos presentes, sin propinas. La salida de alguien no reparte su deuda. Al volver al local se retoma el pedido o se muestra el recibo. Saldo, energía y recibo `mesa:grupo:puesto` se guardan en la misma operación. El turno sin terminar no se guarda. `node test/mesa-p2p.mjs` prueba la entrega parcial, una cancelación retrasada, la recarga antes de pedir y la caída del anfitrión entre pagos.

### Noche compartida

El anfitrión consulta a los presentes durante 30 segundos. La solicitud lleva un identificador que el anfitrión devuelve en la consulta. Solo se vota automáticamente si coinciden la solicitud, el anfitrión y el amanecer. Una salida deja de contar; una incorporación reinicia la consulta. El reloj `w` incluye para pares con `night:version` 1 la última decisión `{id,day,hours:7}`. Los clientes anteriores reciben la terna habitual. Si el sucesor perdió `commit`, un testigo rechaza el reloj anterior al amanecer y devuelve la decisión. El sucesor solo la recupera si votó sí en esa consulta y el testigo participó. El objetivo es absoluto: repetirlo no suma otro día. Si nadie conectado recibió la decisión no se puede reconstruir por unanimidad supuesta.

La reserva local tiene una llave por identificador en `localStorage`. Las partidas anteriores con reserva reciben su llave al cargarse. A las 11:00 se retira primero la llave y se descarta la reserva en memoria, incluso si no queda cuota para actualizar la partida. Al cargar, una reserva marcada sin llave no da acceso. La entrega voluntaria sigue siendo transaccional.

### Alojamientos de Bogotá

`data/bogota/hoteles.json` es una capa separada del IDT, no visible en el juego. El filtrado de duplicados y la exclusión de casos concretos no garantizan que se hayan eliminado todos los nombres personales. Antes de mostrar esta capa en el juego se debe revisar la totalidad de los registros, incluidos sus nombres.

## Hud

Cada módulo pone sus elementos en `ctx.hud` con una clase propia como prefijo (`drive-`, `game-`, `net-`, `water-`, `police-`, `futbol-`). Arriba a la izquierda están la calle y el barrio. Arriba a la derecha están el medio de transporte, jugar juntos, el menú, el saldo, la hora y, al conducir, la velocidad. En pantallas táctiles el minimapa pasa de abajo a la izquierda a arriba a la izquierda para dejar libres el volante y los pedales. Abajo en el centro hay como máximo una acción contextual.

Control de policía: un agente de pie en el hombrillo derecho de la Vía Circunvalar, junto al cuartel más cercano (`amenity=police` de `osm.json`). Quien pasa en escúter o moto sin casco a más de 2 m/s dentro de 30 m recibe `¡Alto! Control de policía` y el agente hace señas; si se detiene en 6 s se abre el panel `police-` (siempre en español, como todo lo que se dice en el mundo) con `Mostrar los papeles`; si no, a los 6 s la multa de 180.000 llega por correo. Con casco no hay señal, y parado cerca del agente recibe un `Buen viaje`. A pie, en carrito, carro o taxi no pasa nada. Como máximo un control por minuto. La lógica pura está en `src/police/model.js` y se prueba con `test/police.test.mjs`.

## Arranque y enlaces

`main.js` empieza con terreno, vías y conducción. El módulo de conducción construye de inmediato el índice de colisiones a partir de los contornos. El worker de `src/buildings/worker.js` crea la geometría visible y devuelve los buffers. Nature entrega después el índice de troncos. El mar, la red y la cancha de fútbol se importan solo cuando se usan (la cancha, al acercarse a Spratt Bight); en modo de prueba, por adelantado. Policía arranca justo después de tráfico: es pequeño y no espera a los modelos. Las marcas `rijden` y `volledig` miden el primer frame manejable y el primer frame después de todos los pasos de arranque. `node scripts/meet-hud.mjs [carpeta-dist]` mide cinco visitas en frío y en caliente con gzip, 150 ms, 1,6 Mbit/s y CPU 4 veces más lenta en Chrome.

El script de compilación no modifica los datos de origen y codifica las líneas para distribución como diferencias en decímetros. Solo los archivos con hash pueden entrar en la caché del service worker; las navegaciones van a la red. `?test&sw=1` activa el worker de forma explícita. `test/update.browser.mjs` cambia de publicación dentro de una misma sesión del navegador.

`?plek=12.58420,-81.69440&kijk=90&stand=voet` usa latitud, longitud, rumbo y medio de transporte. El juego lleva los inicios inseguros a la vía libre más cercana. Compartir un lugar crea una URL nueva sin fragmento. Una invitación usa solo la sala del fragmento, nunca los parámetros de ubicación. El documento 404 traduce `/san-andres/lat,lon`, con o sin `/quyca/` delante.

## Calidad y terreno

La calidad (`ctx.gfx`, ver `src/gfx/README.md`) solo cambia el dibujo. `npm run guard` solo avisa si encuentra `gfx` fuera de la lista de dibujo. Puede señalar comentarios o pasar por alto alias. `test/kwaliteit.test.mjs` compara el instante del choque frontal, el obstáculo, la posición y la velocidad al frenar en distintos niveles. No cubre todas las reglas del juego. El perfil del equipo (`ctx.quality`) sí fija cuánto se simula (por ejemplo, 15 o 40 vehículos), pero no cambia con el nivel.

El terreno por bloques (`src/nature/land.js`, bloques de 768 m con detalle fino y grueso, histéresis de 1000 a 1200 m y solo los bloques que ve la cámara) se midió en los tres puntos de `test/land.browser.mjs`, con el perfil móvil `medio`, en el mismo Mac y con la misma cámara: antes (27c324e, una sola malla) 101.806 triángulos en los tres puntos con 1 llamada; después 1.943, 2.571 y 41.027 triángulos (1,9 %, 2,5 % y 40 %) con 1, 2 y 9 llamadas. La altura para conducir y caminar no cambia: la prueba compara 12.000 pares de `makeBed` y `ground`. Falta medirlo en teléfonos reales (`docs/PRUEBAS-TELEFONO.md`).

## Presupuesto

Móvil (`quality: 'laag'`): máximo 120 draw calls, 600.000 triángulos y 250 MB de memoria. No reconstruyas nada en cada frame y usa instancing.

### Nivel gráfico

`ctx.gfx` (`src/gfx.js`) contiene el nivel y sus opciones: `level` (`basico`, `medio`, `alto`, `escritorio`), `pixelRatio`, `minRatio`, `water` (0 a 2), `view` (factor de distancia), `crowd` (factor de cantidad visible), `antialias` y `shadows`. Solo `main.js` y `src/gfx.js` lo modifican. El evento `gfx` de `ctx.bus` avisa de un cambio; cada módulo lee los valores actuales y se adapta sin recargar cuando sea posible. Nunca puede cambiar reglas, colisiones ni la simulación compartida. `ctx.quality` sigue siendo el perfil general: `laag` (móvil) u `hoog` (computador).

## Modelos

Los modelos compartidos están en `src/models/` y sus archivos en `data/modellen/`. `life`, `drive` y `net` usan la misma biblioteca. El frente local es `+Z`, el origen está en el suelo y las medidas son en metros.

- `people.js`: `await people(ctx, max)` devuelve `{ add(p), flush(dt) }`. `p = { x, y, z, yaw, look, clip, phase, speed, helmet, shirt }`. `look` es un número entero que fija apariencia y ropa. `clip`: `idle`, `walk`, `run`, `sit`, `drive`, `ride`, `wave`, `fall`.
- `vehicles.js`: `await vehicles(ctx, max)` devuelve `{ add(v), flush(dt), seats(kind) }`. `v = { x, y, z, yaw, pitch, roll, kind, paint, speed, steer, night }`. `seats` da `{ x, y, z, clip }` por asiento; `y` es la altura de la cadera.
- `animals.js`: `await animals(ctx, max)` devuelve `{ add(a), flush(dt) }`.

En cada frame: registrar todo con `add` y después llamar una vez a `flush`. Solo instancing, con el modelo completo de cerca y uno sencillo de lejos. En el `yaw` de esta biblioteca, 0 mira hacia `+Z`.

Presupuesto adicional en móvil para todos los modelos juntos: 45 draw calls, 250.000 triángulos y 6 MB de descarga. `mensen.bin` (495 KB con los cinco bailes) es la mayor parte.

## Pruebas

`node test/recorridos.browser.mjs` simula 40 trayectos en Chrome con el perfil móvil, tráfico y la física normal. Hay 16 tramos de la Circunvalar y 24 de otras vías, en ambos sentidos cuando se permite. Se alternan siete vehículos. Cada 50 ms se comprueba la calzada; se exige llegar detenido a menos de 7 m del destino, sin golpes ni salidas de vía, en menos de tres minutos. El informe muestra cada fallo y calcula la velocidad global con los metros y segundos de los viajes completos. El mínimo es 38 llegadas. `node test/automatico.browser.mjs` comprueba las entradas del mapa, mando, teclado y pantalla táctil.

`node test/movilidad.browser.mjs` cubre las dos pantallas sin red. Tras construir, `node test/movilidad.p2p.mjs` usa tres clientes y relés reales: dos solicitan el mismo vehículo, sale el anfitrión y los otros dos prueban un viaje y un préstamo. Con `RELEVO=1` se pierde la primera confirmación y sale el anfitrión antes de que se retire la fila en el sucesor. Solo se congela la simulación local para sincronizar las solicitudes; las poses, decisiones y permisos viajan por el canal de la sala.

`?test` en la URL hace que el juego sea predecible: sin red, sin datos en vivo y sin sonido. `window.quyca` ofrece `ctx`, `step(dt)`, `errors` e `info`. Cada módulo tiene `test/<module>.test.mjs` para la lógica pura y, si hace falta, `test/<module>.browser.mjs` con `test/browser.mjs`. En modo de prueba el bus, el mar, la red, el baile y el fútbol se cargan por adelantado (`modules.bus.door(bus)` da la puerta; `modules.net.draw()` dibuja a los demás jugadores; `modules.futbol.state()` da la fase, el marcador, el balón y los puestos, `kick(power, shot)` patea, `place({ ball, me, players })` coloca el balón y los jugadores y `step(dt, n)` avanza el partido sin esperar; `modules.baile.state()` e `hit(lane)` permiten jugar una ronda sin esperar).

### Sombras al bucear

En escritorio `nature` pone a cero la intensidad de las luces exteriores y pausa `sun.shadow.autoUpdate` bajo el agua. Mantiene las luces y `castShadow` en el programa para no recompilar materiales al entrar o salir. `test/sombras.browser.mjs` cuenta las pasadas de sombra y los programas en los tres modos de profundidad.