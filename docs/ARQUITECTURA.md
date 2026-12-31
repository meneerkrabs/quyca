# Arquitectura

Juego de navegador con Three.js, módulos ES estándar y esbuild. Sin servidor de juego propio. Todo lo que se escribe o se habla dentro del mundo está en español: letreros, menús, placas, grafitis, radio y voces. Ahí nunca se usa `ctx.t`. La interfaz y los subtítulos son multilingües mediante `ctx.t(nl, es)`; el README, esta documentación y los issues están en español. No se usan rayas largas en los textos.

## Mundo

- Metros desde 81,715° O, 12,54° N. `x` este, `y` arriba, `z` sur. Yaw 0 mira al norte (`-z`); hacia adelante es `(-sin yaw, -cos yaw)`.
- `ctx.world` es de solo lectura: `height(x,z)`, `onLand(x,z)`, `land`, `roads`, `places`, `areas`, `trees`, `buildings`. Ver `src/world.js`.
- `levels: 0` en un edificio significa desconocido.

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
| `futbol:match`, `futbol:kick`, `futbol:again` | futbol, por `net:msg` | estado del partido (balón, marcador, tiempo, fase, puestos de la IA), toque de otra persona y petición de otra ronda; solo valen los datos acotados por `valid` |
| `net:host` | net | `{ host }`: indica si este jugador es el anfitrión |
| `lang` | context | `'nl'` o `'es'` |
| `gfx` | main | `ctx.gfx` después de un cambio de nivel |

Vehículos (identificadores del código): `golfkar` (carrito de golf), `scooter`, `motor` (moto), `auto` (carro), `taxi`, `voet` (a pie), `bus` (solo como pasajero; `player.mode` es `'bus'` de pie o `'buszit'` sentado).

`ctx.trunks` (troncos), `ctx.sea` (altura de las olas y fondo) y `ctx.life` (`near`, `startCrabs`, `snapshot`, `apply`, `next(bus)` para la parada siguiente) vienen de nature, terrain y life. `ctx.paused` detiene drive, life, water, police y bus mientras se juega a solas. Los eventos `earn`, `buy` y `found` van de water a game; `buy` también viene de drive (la clínica después de una caída, solo si hay saldo) y `police` viene de police.

Zonas reservadas: `ctx.reserved` (`[{ x, z, r }]`, lo fija `main.js` antes de colocar accesorios) saca del bosque las plantas que caen dentro y `props` no pone sombrillas ni lanchas ahí; la cancha de fútbol es la primera. `ctx.quiet` (`[{ x, z, r }]`, lo llenan los módulos con pista propia) es para la vida de la isla: en `life` nadie aparece ni pasea dentro.

Fútbol playa: la cancha está en la arena de Spratt Bight, lejos del salón de baile. `main.js` la busca con `findSpot` (`src/futbol/spot.js`) en espiral desde la semilla del salón: seca, plana (menos de 60 cm de desnivel), de arena, sin edificios ni agua, con el eje largo paralelo a la costa y el eje corto hacia tierra adentro; las coordenadas quedan en `ctx.futbol.spot` y la prueba de navegador las imprime. El recinto es de geometría propia (`src/futbol/pitch.js`): arena rastrillada con líneas pintadas en un canvas, dos arcos con red, banderines, un letrero en español y dos espectadores; los postes son sólidos. La lógica pura está en `src/futbol/model.js` y se prueba con `test/futbol.test.mjs`: tres contra tres (dos de campo y un portero por equipo), balón con gravedad, bote y frenado en la arena, toque corto o F para pasar al compañero de adelante, Espacio mantenido para tirar (la fuerza es el tiempo mantenido, con ayuda de puntería hacia el arco), postes y travesaño que devuelven el balón, gol, fuera con saque para el otro equipo, saque inicial después de cada gol y ronda de dos minutos o hasta tres goles. La IA va al balón, conduce, tira cerca del arco y el portero cubre y despeja. La cámara, por encima de la cancha, se acerca hasta que la cancha entera cabe en la pantalla (en vertical, detrás del arco oeste) y sigue el balón un poco; el aviso de la cancha, el marcador y `Parar` están en una tira `futbol-`, y en pantallas táctiles hay una palanca y el botón `Patear`. Quien juega viaja como `mode: 'futbol'` (solo a pie, ver `valid`); la vista de red lo dibuja siempre, con la camiseta de su equipo y el paso que presta el módulo (`ctx.futbol.peerStep(id)`), así un espectador también lo ve y nadie queda dibujado dos veces. Con otras personas conectadas juegan en el mismo partido: cada pantalla mueve a su jugador y manda su posición normal; quien lleva el partido (el anfitrión si juega, si no la primera persona por id) simula el balón y la IA y manda `futbol:match` diez veces por segundo, las demás mandan `futbol:kick` y `futbol:again`; las demás pantallas siguen ese estado y solo predicen su propio toque un instante. Esc o `Parar` deja la cancha junto al letrero.

Estado del juego (`src/game/state.js`): además de dinero, trabajo y vivienda guarda `helmet` (casco comprado), `wear` (puesto o guardado), `warnings` y `fines`. Son las claves de `added`: una partida guardada antes de que existieran usa el valor por defecto y sigue funcionando; el resto de las claves sigue siendo obligatorio.

Caídas: en `scooter` o `motor`, un choque a más de 7 m/s contra algo hace caer al conductor. Con casco es un tropiezo de 0,8 s sin coste; sin casco son 2,5 s sin poder acelerar y después la clínica cobra 45.000. Durante la caída `player.fall` es mayor que cero, la entrada se ignora y subir o bajar no funciona; no se envía por la red.

Bus de la vía circunvalar: `world.stops` son las paradas de OpenStreetMap (`paradas` en osm.json, `scripts/data/paradas.py`). El tráfico para al lado derecho de cada parada (`dwell`, `stop`); donde faltan más de 2 km añade paradas estimadas, marcadas como tales. Subir: a pie, junto a la puerta y con puertas abiertas, F. Dentro: WASD o botones caminan por el pasillo en el marco del bus (`src/bus/model.js`), F sienta o levanta, E baja solo con el bus parado. Los pasajeros se envían como posición normal con `vehicle: 'bus'`, así que los demás los ven en su asiento.

Mar: `ctx.drive.space.shore(x, z)` da los metros desde la costa y `ground(x, z)` el suelo visible, también bajo el agua. Los vehículos se apagan si el agua es muy profunda; a pie sigue `water:enter`. Zoom: rueda del ratón o pellizco con dos dedos. Teclas: F acción, E subir y bajar, C vista, R volver a la vía, M mapa, B mar, Esc menú. En el bus: F sentarse o pararse, E bajar.

## Interiores

`src/interiors/san-andres/tiendas.json` contiene los puntos de © OpenStreetMap contributors (ODbL 1.0) y la configuración ficticia de juego (MIT). Se importa con esbuild para no pedir archivos al entrar. `puerta` es `[x, z, yaw]` sobre la fachada, orientada hacia la calle. En la planta local se entra por `(0, 0)` hacia `-z`. Cada estante es `[x, z, ancho, ...productos]` y reparte el frente en partes iguales. El catálogo define `[nombre, pesos de juego, energía, forma, color]`. El ciclo ficticio de festivos se repite cada 30 días de juego. Los cierres comprobados se anotan en `correcciones-tiendas.json` con `id`, `fuente` y `fecha`.

Al entrar a pie, `drive` sigue leyendo controles y deja al jugador público en la puerta. `interiors` dibuja una sola sala, con cámara en primera persona y colisiones independientes de la calidad. Al salir libera sus mallas y texturas, descarta la canasta y pide un `teleport` a la acera, incluso después del cierre. F o X toma o paga; E o Y devuelve el último producto o consume uno comprado. También hay botones y se puede consumir desde la bitácora.

`ctx.inventory.change` confirma en un solo guardado el saldo, el recibo único de `pay` y los productos en `found`. La red no interviene. El mensaje opcional `interior` usa `net:msg` con `[id, x, z, yaw]` locales o `null` al salir. Se descartan posiciones imposibles y visitas caducadas. Los clientes antiguos siguen viendo la posición exterior. `node test/interiors-p2p.mjs` comprueba dos jugadores con señalización real.

## Hud

Cada módulo pone sus elementos en `ctx.hud` con una clase propia como prefijo (`drive-`, `game-`, `net-`, `water-`, `police-`, `futbol-`). Arriba a la izquierda están la calle y el barrio. Arriba a la derecha están el medio de transporte, jugar juntos, el menú, el saldo, la hora y, al conducir, la velocidad. En pantallas táctiles el minimapa pasa de abajo a la izquierda a arriba a la izquierda para dejar libres el volante y los pedales. Abajo en el centro hay como máximo una acción contextual.

Control de policía: un agente de pie en el hombrillo derecho de la Vía Circunvalar, junto al cuartel más cercano (`amenity=police` de `osm.json`). Quien pasa en escúter o moto sin casco a más de 2 m/s dentro de 30 m recibe `¡Alto! Control de policía` y el agente hace señas; si se detiene en 6 s se abre el panel `police-` (siempre en español, como todo lo que se dice en el mundo) con `Mostrar los papeles`; si no, a los 6 s la multa de 180.000 llega por correo. Con casco no hay señal, y parado cerca del agente recibe un `Buen viaje`. A pie, en carrito, carro o taxi no pasa nada. Como máximo un control por minuto. La lógica pura está en `src/police/model.js` y se prueba con `test/police.test.mjs`.

## Arranque y enlaces

`main.js` empieza con terreno, vías y conducción. El módulo de conducción construye de inmediato el índice de colisiones a partir de los contornos. El worker de `src/buildings/worker.js` crea la geometría visible y devuelve los buffers. Nature entrega después el índice de troncos. El mar, la red y la cancha de fútbol se importan solo cuando se usan (la cancha, al acercarse a Spratt Bight); en modo de prueba, por adelantado. Policía arranca justo después de tráfico: es pequeño y no espera a los modelos. Las marcas `rijden` y `volledig` miden el primer frame manejable y el primer frame después de todos los pasos de arranque. `node scripts/meet-hud.mjs [carpeta-dist]` mide cinco visitas en frío y en caliente con gzip, 150 ms, 1,6 Mbit/s y CPU 4 veces más lenta en Chrome.

El script de compilación no modifica los datos de origen y codifica las líneas para distribución como diferencias en decímetros. Solo los archivos con hash pueden entrar en la caché del service worker; las navegaciones van a la red. `?test&sw=1` activa el worker de forma explícita. `test/update.browser.mjs` cambia de publicación dentro de una misma sesión del navegador.

`?plek=12.58420,-81.69440&kijk=90&stand=voet` usa latitud, longitud, rumbo y medio de transporte. El juego lleva los inicios inseguros a la vía libre más cercana. Compartir un lugar crea una URL nueva sin fragmento. Una invitación usa solo la sala del fragmento, nunca los parámetros de ubicación. El documento 404 traduce `/san-andres/lat,lon`, con o sin `/quyca/` delante.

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

Presupuesto adicional en móvil para todos los modelos juntos: 45 draw calls, 250.000 triángulos y 6 MB de descarga.

## Pruebas

`?test` en la URL hace que el juego sea predecible: sin red, sin datos en vivo y sin sonido. `window.quyca` ofrece `ctx`, `step(dt)`, `errors` e `info`. Cada módulo tiene `test/<module>.test.mjs` para la lógica pura y, si hace falta, `test/<module>.browser.mjs` con `test/browser.mjs`. En modo de prueba el bus, el mar, la red y el fútbol se cargan por adelantado (`modules.bus.door(bus)` da la puerta; `modules.net.draw()` dibuja a los demás jugadores; `modules.futbol.state()` da la fase, el marcador, el balón y los puestos, `kick(power, shot)` patea, `place({ ball, me, players })` coloca el balón y los jugadores y `step(dt, n)` avanza el partido sin esperar).
