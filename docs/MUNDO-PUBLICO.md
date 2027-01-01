# Mundo público sin servidor de juego

Al iniciar por primera vez, **Jugar en público** permite conexiones directas. Una persona desconocida puede conocer tu IP, nombre y posición en el juego. **A solas** no abre la plaza. La elección y el nombre se guardan en el navegador. En Jugar juntos puedes cambiar de modo, editar el nombre y bloquear a alguien. El contador indica cuántas personas ves por conexión directa, no el total regional. Un enlace `#wereld=…&sleutel=…` entra directamente al grupo privado. No lo publiques.

## Encuentro y coste

Trystero usa `quyca/publico/v1/<región>` (por defecto `isla`). En prueba se añade `/prueba` o `/lab`; `?test` sin `net=1&publico` no inicia una plaza. La versión de esta rama incluye San Andrés; la integración del continente corresponde a #132.

* La sala `todos` admite diez usuarios. A partir de ocho enlaces o al recibir aviso de sala llena se abre además `x:z/1`, con sectores de 800 m y 80 m de margen al cambiar. Si se llena se prueba `/2`, luego `/3`. Se vuelve a tantear una sala inferior después de un minuto. La demanda persiste 20 s; se vuelve a pedir entrada en la plaza regional aunque aún haya vecinos en el sector.
* Los enlaces se solapan hasta recibir las poses en destino, con un límite de 12 s y un máximo transitorio de salas para evitar crecimiento. Se presenta una sola pose por identidad. No hay directorio global ni garantía de ver a todos en un lugar lleno. Una conexión lenta o un sector sin cupos puede interrumpir la vista.
* Máximo de 20 conexiones con descripción remota por equipo, 10 con puntero grueso, incluidas las negociaciones en curso. No se cuentan las ofertas locales sin interlocutor. Las salas comparten ese presupuesto; dos enlaces a la misma identidad consumen dos cupos. Al saturarse se libera periódicamente un enlace lejano. Se envía como máximo cada 80 ms, cada 330 ms a más de 400 m y cada 950 ms sin movimiento.
* Sin interlocutores se juega localmente. Se reintenta con espera creciente de 30 a 180 s y desfase aleatorio de 1 a 6 s. Los relés de señalización no retransmiten la partida ni sustituyen TURN. Una NAT estricta puede impedir el encuentro indefinidamente (#3, #29).

## Qué se acepta

La hora del día deriva de UTC, un día de juego por hora real, y el clima de la misma marca de tiempo y la región. Se difiere el ajuste de hora durante una misión. El calendario de progreso, el tráfico, la policía y los animales son locales. Un reloj del sistema incorrecto produce diferencias.

`ctx.visitantes` solo alimenta la vista y el menú. No participa en colisiones, reservas, elecciones ni mensajes de juego. No hay chat. No se comparten dinero, inventario, guardados ni vehículos. Noche de grupo, dormitorio compartido, préstamo y baile entre jugadores requieren confianza y no están disponibles con desconocidos. Descansar en un hotel no adelanta la hora pública. En privado sigue vigente el protocolo de grupo.

El transporte admite hasta 4096 bytes para incluir la negociación de identidad. La única acción pública de juego es `pose`: cadena de hasta 256 bytes, sin metadatos, hasta 24 mensajes por segundo y enlace. Se comprueban estructura, coordenadas finitas, rumbo, modo, vehículo, velocidad y desplazamiento contra las últimas 16 muestras (5 m de tolerancia más 80 m/s). Un salto local grande también puede causar una desconexión. Los nombres admiten hasta 20 caracteres, con lista de caracteres y filtro básico. Una infracción en la acción bloquea la identidad localmente. Se recuerdan hasta 512 bloqueos en la sesión. El presupuesto inicial de altas equivale al límite de conexiones y se recupera a dos por segundo. No identifica personas: identidades nuevas, mensajes descartados por el transporte y saturación durante la negociación siguen siendo límites del diseño.

## Señalización y uso responsable

Solo para descubrimiento y negociación. No enviar cargas de prueba masivas a los relés. Consulta reproducible: `curl -H 'Accept: application/nostr+json' https://nos.lol` y el mismo encabezado para los otros dos dominios ([NIP-11](https://github.com/nostr-protocol/nips/blob/master/11.md)). Los operadores pueden cambiar los límites.

* [nos.lol](https://nos.lol/) y [condiciones](https://nos.lol/terms.txt): servicio gratuito sin garantía, filtra spam. Anuncia 70 conexiones por IP, 100 eventos y 200 solicitudes por IP cada 10 s, 200 suscripciones y longitud máxima de mensaje 131072.
* [relay.snort.social](https://relay.snort.social/): anuncia 300 suscripciones, longitud máxima 524288, `max_limit` 5000 e `idle_timeout` 10. No anuncia condiciones específicas en NIP-11.
* [freelay.sovbit.host](https://freelay.sovbit.host/): declara `payment_required:false` y `restricted_writes:false`. No publica cuotas numéricas ni condiciones en la respuesta consultada. No implica capacidad ilimitada ni permiso para pruebas de carga.

## Mediciones locales

Con `npm run build` y Chrome en el mismo Mac M5, `node test/publico-p2p.mjs` lanzó seis navegadores independientes en el laboratorio con los relés reales. Cada uno vio cinco visitantes; primera presencia tras el clic en 3273, 1381, 1411, 1206, 1262 y 1351 ms, respectivamente. Los arranques fueron escalonados. Es tiempo hasta la primera pose en el laboratorio, no una medición entre redes distintas ni del primer fotograma 3D.

`node scripts/medir-publico.mjs`: un navegador central y un segundo con los extremos WebRTC locales, poses a 10 Hz. Ventanas de 10 s, kB/s decimales por dirección, porcentaje de un núcleo ocupado por tareas del renderizador según CDP y heap de JS tras recolección. No incluye cabeceras de red, señalización, CPU de otros procesos, GPU ni mundo 3D.

| Enlaces | Subida | Bajada | CPU % | Heap MB |
|---:|---:|---:|---:|---:|
| 5 | 2,94 | 2,94 | 0,88 | 2,91 |
| 10 | 5,87 | 5,87 | 1,03 | 2,95 |
| 20 | 11,74 | 11,74 | 1,46 | 2,98 |

`node test/publico-carga.mjs` ejercita además el ciclo de `plaza` con ecos WebRTC locales en una página y reparto fijo de salas, sin relés. Para 5, 10 y 20 enlaces: 2,74 / 5,44 / 10,86 kB/s por dirección, 0,72 / 0,94 / 1,25 % de tareas y 2,69 / 2,74 / 2,76 MB de heap. No equivale a veinte navegadores completos ni valida un teléfono físico.

`node --test test/plaza.test.mjs` ejecuta 200 clientes con transporte simulado, cuatro zonas, desbordamiento, cruce de una pareja, salida masiva, reunión y límites de abuso. Simula aforo y entrega, no ICE, pérdidas ni congestión. `node test/publico.browser.mjs` comprueba la vista 3D, el aviso, el mando, el teléfono emulado, la invitación y la separación de modos. `FOTOS` indica el directorio de capturas. No hay evidencia de que 200 usuarios reales puedan establecer la malla: la señalización, la NAT y los cupos pueden fragmentarla mucho antes.