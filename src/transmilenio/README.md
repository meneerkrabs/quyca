# TransMilenio por dentro: tramo de la ruta 3 (#11)

A pie, abrir **Bogotá · TransMilenio** en el menú. El triángulo marca al jugador. Esperar, subir y comenzar el tramo. El bus abre las puertas en cada estación; pedir parada deja un aviso, no cambia el recorrido. Para bajar hay que volver al pasillo. En Portal Tunal, elegir **Ir a TransMiCable**, confirmar la entrada enfocada en el menú y caminar al andén. No se cobra pasaje ni se trasladan las coordenadas del personaje. La cabina puede compartirse, el bus es una maqueta local por turnos.

La venta tiene dos arepas, como máximo un cliente por tramo. Comprar, rechazar y vender son alternativas. Cerrar la maleta evita perder una ficha ficticia. No se señala a ninguna figura. El relato es propio, con subtítulos y voz española solo si hay una voz local disponible y libre. Sin música.

## Fuentes

Consulta: 1 de enero de 2027. TRANSMILENIO S.A., Bogotá, Colombia.

- [Buscador oficial, servicio 686](https://buscador-rutas.transmilenio.gov.co/rutas/686/3/TransMilenio/Corferias%20-%20Portal%20Tunal): ruta 3 de Corferias a Portal Tunal. Últimas cuatro estaciones verificadas: Santa Lucía → Biblioteca → Parque → Portal Tunal. Franjas de servicio en hora de Bogotá: lunes a sábado 04:00 a 23:00; domingos y festivos 04:30 a 22:00. El festivo tiene prioridad.
- Datos Abiertos Bogotá, [Estaciones Troncales](https://datosabiertos.bogota.gov.co/dataset/estaciones-troncales-de-transmilenio1) y [Servicios](https://datosabiertos.bogota.gov.co/dataset/servicios-rutas-troncales-y-zonales), metadatos del 29 de diciembre de 2026: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No se incorpora ninguna de las capas ni un archivo GTFS. Solo se representan cuatro nombres, el sentido y una regla horaria en minutos, sin coordenadas ni geometría real.
- La licencia de las capas no se extiende al [sitio del operador](https://www.transmilenio.gov.co/comunicaciones/publicaciones/2025/terminos-y-condiciones-en-el-sitio-web-de-transmilenio). No se redistribuyen su base, textos, mapas ni imágenes. La ilustración y el guion son originales. No hay aval del operador ni consultas del juego al portal.

El reloj avanza con las acciones. La espera termina en el minuto ficticio 1; los tres tramos van del 2 al 5, del 6 al 9 y del 10 al 13. Solo se ofrece la escena si cabe completa antes del cierre. No representa posiciones en vivo, frecuencias, salidas confirmadas, tiempos reales de paso ni excepciones operativas. No sirve para planear viajes.

## Integración

`create(ctx, alCerrar).open()` inicia un martes ficticio a las 10:00. Se puede pasar a `open` otro escenario `{ dia: 2, festivo: false, minuto: 600 }` con día local (0 domingo a 6 sábado), condición de festivo y minuto inicial. No se deducen festivos de la fecha del dispositivo. Reutilizar la misma entrada para reanudar. `panel.estado()` da una copia; `panel.transbordo()` devuelve `null` salvo tras bajar en Portal Tunal, cuando devuelve `{ desde: 'Portal Tunal', destino: 'TransMiCable' }`. También se exporta `transbordo(estado)` como consulta pura.

Al cerrar el diálogo, `alCerrar` recibe el enlace solo si se eligió **Ir a TransMiCable**. Cerrar o pulsar Escape devuelve `null`. `src/modules/game.js` restaura los controles y el foco, comprueba que el personaje esté a pie y sin otra actividad y emite `ctx.bus.emit('transmilenio:anden',{portal:'Tunal'})` localmente. El receptor enfoca el acceso, sin embarcar al jugador. Reanudar por sí solo no emite el evento.

Una sola escritura síncrona por acción en `sessionStorage` por pestaña y escenario. El diario conserva decisiones y revisión, no saldos editables. La versión 2 separa este trayecto del prototipo de tres estaciones. Se valida al reanudar. Si falla la escritura no hay cambio en memoria. Una revisión antigua no se aplica. No es un protocolo entre pestañas. Nuevo viaje reinicia fichas y existencias; cerrar la pestaña puede eliminar la sesión.

Si el registro está dañado, **Restablecer este viaje** pide confirmación y deja el foco en **Cancelar**. Solo se reemplaza ese registro si sigue idéntico al leído. No se toca la partida principal ni otro viaje. Si falla la lectura, no se ofrece el restablecimiento.

El relato usa subtítulos aunque no haya una voz local disponible. Al cerrar se interrumpe la narración propia, no la voz de otra actividad. Si hay voces ajenas en espera, no se vacía la cola compartida.

## Pruebas desde la raíz

```sh
npm test
node test/transmilenio.browser.mjs
```

La prueba de navegador utiliza la compilación real, comprueba el transbordo hasta Juan Pablo II y el regreso a Tunal y a la isla. `TM_CAPTURAS` cambia el directorio de imágenes.
