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
| `dance:ask`, `dance:yes`, `dance:no`, `dance:start`, `dance:stop` | baile, por `net:msg` | invitación a bailar (`kind`, `to`, `group`), respuesta, ritmo con el que alguien baila y parada |
| `net:host` | net | `{ host }`: indica si este jugador es el anfitrión |
| `lang` | context | `'nl'` o `'es'` |
| `gfx` | main | `ctx.gfx` después de un cambio de nivel |

Vehículos (identificadores del código): `golfkar` (carrito de golf), `scooter`, `motor` (moto), `auto` (carro), `taxi`, `voet` (a pie), `bus` (solo como pasajero; `player.mode` es `'bus'` de pie o `'buszit'` sentado).

`ctx.trunks` (troncos), `ctx.sea` (altura de las olas y fondo) y `ctx.life` (`near`, `startCrabs`, `snapshot`, `apply`, `next(bus)` para la parada siguiente) vienen de nature, terrain y life. `ctx.paused` detiene drive, life, water, police y bus mientras se juega a solas. Los eventos `earn`, `buy` y `found` van de water a game; `buy` también viene de drive (la clínica después de una caída, solo si hay saldo) y `police` viene de police.

Estado del juego (`src/game/state.js`): además de dinero, trabajo y vivienda guarda `helmet` (casco comprado), `wear` (puesto o guardado), `warnings` y `fines`. Son las claves de `added`: una partida guardada antes de que existieran usa el valor por defecto y sigue funcionando; el resto de las claves sigue siendo obligatorio.

Caídas: en `scooter` o `motor`, un choque a más de 7 m/s contra algo hace caer al conductor. Con casco es un tropiezo de 0,8 s sin coste; sin casco son 2,5 s sin poder acelerar y después la clínica cobra 45.000. Durante la caída `player.fall` es mayor que cero, la entrada se ignora y subir o bajar no funciona; no se envía por la red.

Bus de la vía circunvalar: `world.stops` son las paradas de OpenStreetMap (`paradas` en osm.json, `scripts/data/paradas.py`). El tráfico para al lado derecho de cada parada (`dwell`, `stop`); donde faltan más de 2 km añade paradas estimadas, marcadas como tales. Subir: a pie, junto a la puerta y con puertas abiertas, F. Dentro: WASD o botones caminan por el pasillo en el marco del bus (`src/bus/model.js`), F sienta o levanta, E baja solo con el bus parado. Los pasajeros se envían como posición normal con `vehicle: 'bus'`, así que los demás los ven en su asiento.

Baile: `Rincón del Son` es un bar ficticio en la playa de Spratt Bight (`src/baile/floor.js`, modelos propios). A pie, cerca de la tarima, F abre el menú: cinco ritmos (cumbia 96, salsa 180, champeta 130, reggae 76, vallenato 120 BPM), solo, en pareja o en grupo, y calibración del retraso. La partida es local (`src/baile/model.js`): cuatro carriles con D F J K, botones táctiles o los cuatro botones de la cara del mando, ventanas de 50, 100 y 160 ms, pulso visible en la línea y en las luces de la tarima, puntaje sobre el propio reloj con el retraso guardado en `localStorage`. La música es propia y sintetizada con WebAudio (`src/baile/music.js`), sin grabaciones; sin sonido se juega igual. Cada invitación lleva un identificador: en pareja, quien invita arranca al recibir el sí de esa invitación y confirma con `dance:start`, y quien acepta arranca al recibir esa confirmación; al corro se suma quien acepta dentro de los quince segundos. En pareja o en grupo solo se baila después de un sí, por mensaje entre jugadores o con uno de los tres personajes ficticios del local, y Esc o `Parar` corta al instante. Los pasos son ciclos propios horneados en `data/modellen/mensen.bin` (`scripts/data/mensen.mjs`, dos tiempos por ciclo, `tempo` en ciclos por segundo); quien baila viaja como `mode: 'baile'` y lo dibuja siempre la vista de red, con el paso del ritmo que le presta el módulo (`ctx.baile.peerStep`), así un espectador también lo ve y nadie queda dibujado dos veces. La música avanza por cuartos de tiempo (`events` en `src/baile/music.js`, probado sin audio en `test/baile.music.test.mjs`); con sonido el reloj de la ronda es el del audio, para que notas y música no se separen. `ctx.paused` detiene drive, life y water mientras se juega a solas. Los eventos `earn`, `buy` y `found` van de water a game.

Mar: `ctx.drive.space.shore(x, z)` da los metros desde la costa y `ground(x, z)` el suelo visible, también bajo el agua. Los vehículos se apagan si el agua es muy profunda; a pie sigue `water:enter`. Zoom: rueda del ratón o pellizco con dos dedos. Teclas: F acción, E subir y bajar, C vista, R volver a la vía, M mapa, B mar, Esc menú. En el bus: F sentarse o pararse, E bajar.

## Interiores

`src/interiors/san-andres/tiendas.json` contiene los puntos de © OpenStreetMap contributors (ODbL 1.0) y la configuración ficticia de juego (MIT). Se importa con esbuild para no pedir archivos al entrar. `puerta` es `[x, z, yaw]` sobre la fachada, orientada hacia la calle. En la planta local se entra por `(0, 0)` hacia `-z`. Cada estante es `[x, z, ancho, ...productos]` y reparte el frente en partes iguales. El catálogo define `[nombre, pesos de juego, energía, forma, color]`. El ciclo ficticio de festivos se repite cada 30 días de juego. Los cierres comprobados se anotan en `correcciones-tiendas.json` con `id`, `fuente` y `fecha`.

Al entrar a pie, `drive` sigue leyendo controles y deja al jugador público en la puerta. `interiors` dibuja una sola sala, con cámara en primera persona y colisiones independientes de la calidad. Al salir libera sus mallas y texturas, descarta la canasta y pide un `teleport` a la acera, incluso después del cierre. F o X toma o paga; E o Y devuelve el último producto o consume uno comprado. También hay botones y se puede consumir desde la bitácora.

`ctx.inventory.change` confirma en un solo guardado el saldo, el recibo único de `pay` y los productos en `found`. La red no interviene. El mensaje opcional `interior` usa `net:msg` con `[id, x, z, yaw]` locales o `null` al salir. Se descartan posiciones imposibles y visitas caducadas. Los clientes antiguos siguen viendo la posición exterior. `node test/interiors-p2p.mjs` comprueba dos jugadores con señalización real.

## Hud

Cada módulo pone sus elementos en `ctx.hud` con una clase propia como prefijo (`drive-`, `game-`, `net-`, `water-`, `police-`). Arriba a la izquierda están la calle y el barrio. Arriba a la derecha están el medio de transporte, jugar juntos, el menú, el saldo, la hora y, al conducir, la velocidad. En pantallas táctiles el minimapa pasa de abajo a la izquierda a arriba a la izquierda para dejar libres el volante y los pedales. Abajo en el centro hay como máximo una acción contextual.

Control de policía: un agente de pie en el hombrillo derecho de la Vía Circunvalar, junto al cuartel más cercano (`amenity=police` de `osm.json`). Quien pasa en escúter o moto sin casco a más de 2 m/s dentro de 30 m recibe `¡Alto! Control de policía` y el agente hace señas; si se detiene en 6 s se abre el panel `police-` (siempre en español, como todo lo que se dice en el mundo) con `Mostrar los papeles`; si no, a los 6 s la multa de 180.000 llega por correo. Con casco no hay señal, y parado cerca del agente recibe un `Buen viaje`. A pie, en carrito, carro o taxi no pasa nada. Como máximo un control por minuto. La lógica pura está en `src/police/model.js` y se prueba con `test/police.test.mjs`.

## Arranque y enlaces

`main.js` empieza con terreno, vías y conducción. El módulo de conducción construye de inmediato el índice de colisiones a partir de los contornos. El worker de `src/buildings/worker.js` crea la geometría visible y devuelve los buffers. Nature entrega después el índice de troncos. El mar y la red se importan solo cuando se usan; en modo de prueba, por adelantado. Policía arranca justo después de tráfico: es pequeño y no espera a los modelos. Las marcas `rijden` y `volledig` miden el primer frame manejable y el primer frame después de todos los pasos de arranque. `node scripts/meet-hud.mjs [carpeta-dist]` mide cinco visitas en frío y en caliente con gzip, 150 ms, 1,6 Mbit/s y CPU 4 veces más lenta en Chrome.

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

Presupuesto adicional en móvil para todos los modelos juntos: 45 draw calls, 250.000 triángulos y 6 MB de descarga. `mensen.bin` (495 KB con los cinco bailes) es la mayor parte.

## Pruebas

`?test` en la URL hace que el juego sea predecible: sin red, sin datos en vivo y sin sonido. `window.quyca` ofrece `ctx`, `step(dt)`, `errors` e `info`. Cada módulo tiene `test/<module>.test.mjs` para la lógica pura y, si hace falta, `test/<module>.browser.mjs` con `test/browser.mjs`. En modo de prueba el bus, el mar, la red y el baile se cargan por adelantado (`modules.bus.door(bus)` da la puerta; `modules.net.draw()` dibuja a los demás jugadores; `modules.baile.state()` e `hit(lane)` permiten jugar una ronda sin esperar).
