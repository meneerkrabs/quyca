# TransMiCable en Ciudad Bolívar

Desde el menú a pie, en solitario o después de conectar la sala, elegir Bogotá · TransMiCable. Es una ilustración interactiva independiente de la Plaza de Bolívar, no una conexión geográfica entre la isla y la ciudad. La plaza y el vuelo siguen siendo locales. El personaje de la isla queda quieto; no se envían coordenadas del corredor ni se cobra un pasaje.

Caminar al andén de Tunal. Elegir la misma estación contigua en ambos equipos. El primero espera a que aparezca el segundo y pulsa Partir. Hay dos cupos por sentido y tramo, ocho segundos de viaje y descenso al llegar. Son reglas del juego, no horarios ni capacidades reales. En Mirador del Paraíso se puede visitar la tienda y la cancha. El paisaje, las alturas, los habitantes y el comercio son ficticios.

## Transbordo desde la ruta 3

Después de bajar en Portal Tunal en [la ruta 3](../src/transmilenio/README.md), elegir **Ir a TransMiCable**. Tras devolver los controles al personaje a pie, fuera de cualquier otra actividad, el juego emite `ctx.bus.emit('transmilenio:anden',{portal:'Tunal'})` localmente. Se abre el menú con el acceso enfocado. Se requiere una acción del jugador y se comprueba de nuevo el acceso al terminar la carga. Bajar en Biblioteca o Parque no ofrece este enlace.

## Datos

Antes de compilar, `node scripts/data/cable.mjs` permite reconstruir la copia versionada de TRANSMILENIO S.A. del 1 de enero de 2027. Capas 11, 13 y 14 del servicio indicado en `bron`, salida EPSG:4326, selección de campos, orden por identificador y SHA-256 del JSON resultante comprobado por el script. Se empaqueta la copia local, sin consultas en el navegador. Véanse enlaces y licencia en Fuentes del README. Se normalizan las tildes y mayúsculas del último nombre en pantalla. El dibujo proyecta las posiciones sobre el eje de cada tramo. Hay 23 registros de pilonas en la extracción, no una comprobación del total construido: no se añade una supuesta número 24.

## Red

`cable:bolivar:2` usa mensajes directos de la sala. Subir solicita una oferta, sin bloquear cupos. Solo si el viajero sigue esperando y confirma esa oferta, el anfitrión vuelve a comprobar la disponibilidad y publica la lista y la fase. Una cancelación invalida la oferta. Cada intento, oferta y cabina tiene su propio identificador. Se descartan secuencias antiguas. Sin confirmación no se cambia de andén. Al cambiar de anfitrión o vencer la espera se vuelve al último andén confirmado, sin reanudar automáticamente.

Pruebas: `npm test`, `node test/cable.browser.mjs` y `node test/cable-p2p.mjs` (requiere señalización externa).
