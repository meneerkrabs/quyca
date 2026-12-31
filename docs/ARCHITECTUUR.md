# Architectuur

Browserspel met Three.js, gewone ES-modules en esbuild. Geen eigen spelserver. Alles wat in de wereld geschreven of gesproken wordt is Spaans: borden, menukaarten, kentekens, graffiti, radio en stemmen. Gebruik daar nooit `ctx.t`. Bediening en ondertitels zijn meertalig via `ctx.t(nl, es)`; de README is Spaans. Geen em-dashes in teksten.

## Wereld

- Meters vanaf 81,715° W, 12,54° N. `x` oost, `y` omhoog, `z` zuid. Yaw 0 kijkt naar het noorden (`-z`); vooruit is `(-sin yaw, -cos yaw)`.
- `ctx.world` is alleen-lezen: `height(x,z)`, `onLand(x,z)`, `land`, `roads`, `places`, `areas`, `trees`, `buildings`. Zie `src/world.js`.
- `levels: 0` bij een gebouw betekent onbekend.

## Modules

Elk bestand in `src/modules/` exporteert `create(ctx)` en geeft `{ update(dt)?, ... }` terug. Hulpbestanden staan in `src/<module>/`. Een module importeert geen andere module: overleg gaat via `ctx`.

| Module | Schrijft | Leest |
|---|---|---|
| `terrain`, `roads` | eigen meshes | world |
| `buildings` | eigen meshes, gevels, verlichte ramen | clock |
| `nature` | licht, lucht, mist, zee, bomen, `clock.rate`, `weather` | player |
| `props` | eigen meshes, vult `ctx.trunks` aan met stevige voorwerpen | world, nature |
| `drive` | `player`, `input`, `camera`, invoer van toetsen, touch en gamepad | dynamic, weather, world |
| `water` | zwemmen, duiken, boot, vissen; `player` zolang `player.busy` gelijk is aan `'water'` | sea, world |
| `life` | `dynamic`: verkeer, mensen, dieren | player, peers, clock, net.host |
| `net` | `peers`, `net` | player, clock, weather |
| `game` | opdrachten, geld, bezit, hud, minimap, radio | alles |

## Gebeurtenissen op `ctx.bus`

| Naam | Van | Inhoud |
|---|---|---|
| `hit` | drive | `{ kind, id, speed }` |
| `enter`, `exit` | drive | `{ vehicle }` |
| `vehicle` | game | `{ vehicle }`: drive wisselt van voertuig |
| `teleport` | game, net | `{ x, z, yaw }`: drive verplaatst de speler |
| `notify` | iedereen | `{ text, kind }`: game toont een melding |
| `money` | game | `{ amount, balance, reason }` |
| `net:msg` | net | `{ from, type, data }`; versturen met `ctx.net.send(type, data)` |
| `net:host` | net | `{ host }`: deze speler is wel of niet de host |
| `lang` | context | `'nl'` of `'es'` |

Voertuigen: `golfkar`, `scooter`, `motor`, `auto`, `taxi`, `voet`.

`ctx.trunks` (boomstammen), `ctx.sea` (golfhoogte en bodem) en `ctx.life` (`near`, `startCrabs`, `snapshot`, `apply`) komen uit natuur, terrein en leven. `ctx.paused` zet rijden, leven en water stil zolang je alleen speelt. Bus-events `earn`, `buy` en `found` gaan van water naar spel.

Zee: `ctx.drive.space.shore(x, z)` geeft meters uit de kust en `ground(x, z)` de zichtbare grond, ook onder water. Voertuigen slaan af als het te diep wordt; te voet volgt `water:enter`. Zoomen: scrollen of knijpen met twee vingers. Toetsen: F actie, E in en uit, C zicht, R terug naar de weg, M kaart, B zee, Esc menu.

## Hud

Elke module zet eigen elementen in `ctx.hud` met een eigen klasse als voorvoegsel (`drive-`, `game-`, `net-`). Linksboven staan straat en buurt. Rechtsboven staan vervoermiddel, samen spelen, menu, saldo, tijd en tijdens het rijden de snelheid. De minimap verhuist op touchschermen van linksonder naar linksboven om het stuur en de pedalen vrij te houden. Onder in het midden staat hoogstens één contextactie.

## Opstarten en delen

`main.js` begint met terrein, wegen en rijden. De rijmodule bouwt de botsingsindex meteen op uit de contouren. De worker in `src/buildings/worker.js` maakt de zichtbare geometrie en stuurt buffers terug. Natuur levert later de stamindex. Zee en netwerk worden pas bij gebruik geïmporteerd, in testmodus vooraf. De markeringen `rijden` en `volledig` meten het eerste bestuurbare frame en het eerste frame na alle opstartstappen. `node scripts/meet-hud.mjs [dist-map]` meet vijf koude en warme bezoeken met gzip, 150 ms, 1,6 Mbit/s en CPU-vertraging 4x in Chrome.

Het bouwscript laat de brondata staan en encodeert lijnen voor distributie als verschillen in decimeters. Alleen gehashte assets mogen in de serviceworkercache; navigaties gaan naar het netwerk. `?test&sw=1` activeert de worker expliciet. `test/update.browser.mjs` wisselt in één browsersessie van publicatie.

`?plek=12.58420,-81.69440&kijk=90&stand=voet` gebruikt breedtegraad, lengtegraad, kompasrichting en vervoermiddel. Het spel zet onveilige starts op de dichtstbijzijnde vrije weg. Een plek delen maakt een nieuwe URL zonder fragment. Een uitnodiging gebruikt uitsluitend de kamer in het fragment, nooit de locatieparameters. Het 404-document vertaalt `/san-andres/lat,lon` met of zonder `/quyca/` ervoor.

## Budget

Mobiel (`quality: 'laag'`): hooguit 120 draw calls, 600.000 driehoeken, 250 MB geheugen. Bouw niets per frame opnieuw op en gebruik instancing.

## Modellen

Gedeelde modellen staan in `src/models/`, bestanden in `data/modellen/`. `life`, `drive` en `net` gebruiken dezelfde bibliotheek. Lokale voorkant is `+Z`, oorsprong op de grond, maten in meters.

- `people.js`: `await people(ctx, max)` geeft `{ add(p), flush(dt) }`. `p = { x, y, z, yaw, look, clip, phase, speed, helmet, shirt }`. `look` is een geheel getal dat uiterlijk en kleding vastlegt. `clip`: `idle`, `walk`, `run`, `sit`, `drive`, `ride`, `wave`, `fall`.
- `vehicles.js`: `await vehicles(ctx, max)` geeft `{ add(v), flush(dt), seats(kind) }`. `v = { x, y, z, yaw, pitch, roll, kind, paint, speed, steer, night }`. `seats` geeft per zitplaats `{ x, y, z, clip }`; `y` is de hoogte van de heup.
- `animals.js`: `await animals(ctx, max)` geeft `{ add(a), flush(dt) }`.

Per frame: alles met `add` aanmelden, daarna eenmaal `flush`. Alleen instancing, dichtbij het volle model en verder weg een eenvoudig model. In `yaw` van deze bibliotheek kijkt 0 naar `+Z`.

Extra budget op mobiel voor alle modellen samen: 45 draw calls, 250.000 driehoeken, 6 MB download.

## Testen

`?test` in de URL maakt het spel voorspelbaar: geen netwerk, geen live data en geen geluid. `window.quyca` geeft `ctx`, `step(dt)`, `errors` en `info`. Elke module heeft `test/<module>.test.mjs` voor pure logica en zo nodig `test/<module>.browser.mjs` met `test/browser.mjs`.