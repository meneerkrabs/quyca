# TransMilenio por dentro: tramo de la ruta 3 (#11)

Maqueta lateral por turnos. Solo las últimas tres estaciones en el sentido Corferias a Portal Tunal. El triángulo marca al jugador. El bus abre las puertas en cada estación; pedir parada deja un aviso, no cambia el recorrido. La venta tiene dos arepas, un cliente por tramo. Comprar, rechazar y vender son alternativas. Cerrar la maleta evita perder una ficha ficticia. No se señala a ninguna figura. El relato es propio, con subtítulos y voz española solo si hay una voz local disponible y libre. Sin música.

## Fuentes

Consulta: 1 de enero de 2027. TRANSMILENIO S.A., Bogotá, Colombia.

- [Buscador oficial, servicio 686](https://buscador-rutas.transmilenio.gov.co/rutas/686/3/TransMilenio/Corferias%20-%20Portal%20Tunal): la consulta local mostró la línea y el sentido, pero no cargó el detalle de paradas ni horarios. Antes de integrar, volver a comprobar el tramo propuesto Santa Lucía, Biblioteca, Portal Tunal y las franjas provisionales del simulador: lunes a sábado 04:00 a 23:00; domingos y festivos 04:30 a 22:00, hora de Bogotá. No son salidas confirmadas.
- Datos Abiertos Bogotá, [Estaciones Troncales](https://datosabiertos.bogota.gov.co/dataset/estaciones-troncales-de-transmilenio1) y [Servicios](https://datosabiertos.bogota.gov.co/dataset/servicios-rutas-troncales-y-zonales), metadatos del 29 de diciembre de 2026: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La ficha de estaciones sin el sufijo `1` tiene otra licencia. No se incorpora ninguna de las capas ni un archivo GTFS. Solo se representan tres nombres, el sentido y una regla horaria en minutos, sin coordenadas ni geometría real.
- La licencia de las capas no se extiende al [sitio del operador](https://www.transmilenio.gov.co/comunicaciones/publicaciones/2025/terminos-y-condiciones-en-el-sitio-web-de-transmilenio). No se redistribuyen su base, textos, mapas ni imágenes. La ilustración y el guion son originales. No hay aval del operador ni consultas del juego al portal.

No se conocen las salidas individuales. El reloj avanza con las acciones: espera, salida, llegada, salida y llegada en los minutos ficticios 1, 2, 5, 6 y 9. Solo se ofrece la escena si cabe completa antes del cierre. No representa posiciones en vivo, frecuencias, tiempos reales de paso ni excepciones operativas. No sirve para planear viajes.

## Integración pendiente

```js
import { create } from './transmilenio/index.js'
const tm = create(ctx, async enlace => {
  // Funciones del anfitrión, no de esta maqueta.
  await restaurarControles()
  if (enlace && aPieEnPortalTunal() && !hayActividad()) {
    ctx.bus.emit('transmilenio:anden',{portal:'Tunal'})
  }
})
const panel = tm.open({ dia: 2, festivo: false, minuto: 600 })
// Consultar al salir; no es una orden ni concede premios.
const enlace = panel.transbordo()
```

`open()` usa por defecto ese martes ficticio. El anfitrión debe aportar el día local (0 domingo a 6 sábado), la condición de festivo y el minuto inicial del escenario si desea otro calendario. No se deducen festivos de la fecha del dispositivo. Reutilizar la misma entrada para reanudar. `panel.estado()` da una copia; `panel.transbordo()` devuelve `null` salvo tras bajar en Portal Tunal, cuando devuelve `{ desde: 'Portal Tunal', destino: 'TransMiCable' }`. También se exporta `transbordo(estado)` como consulta pura. `panel.close()` o Escape cierran el diálogo y devuelven el foco. El anfitrión debe suspender la entrada del mundo y decidir cómo ofrecer el enlace antes de iniciar otro viaje. No se cambia el menú, el mapa, el multijugador ni la economía compartida.

El segundo argumento es opcional. Se llama una vez al cerrar, después de quitar el diálogo y devolver el foco. Solo recibe el enlace si se bajó en Portal Tunal durante esa apertura y no se inició otro viaje. Recibe `null` al cancelar, cerrar a mitad de camino o volver a abrir y cerrar un viaje terminado. La consulta pura sigue disponible al recargar, pero no dispara el evento. El anfitrión debe restaurar los controles y verificar que se está a pie en el portal y sin actividad antes de emitir. Esta maqueta no emite eventos por su cuenta.

Una sola escritura síncrona por acción en `sessionStorage` por pestaña y escenario. El diario conserva decisiones y revisión, no saldos editables. Se valida al reanudar. Si falla la escritura no hay cambio en memoria. Una revisión antigua no se aplica. No es un protocolo entre pestañas. Nuevo viaje reinicia fichas y existencias; cerrar la pestaña puede eliminar la sesión.

## Pruebas aisladas desde la raíz

```sh
node --test src/transmilenio/viaje.test.mjs
node src/transmilenio/ruta.browser.mjs
TM_SWIFT=1 node src/transmilenio/ruta.browser.mjs
```

El navegador usa un paquete en memoria y una página interceptada, no el menú real. `TM_CAPTURAS` cambia el directorio de imágenes. Estas pruebas locales no están en las listas de CI del proyecto.
