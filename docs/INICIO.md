# Elegir entre historia y lugar

Sin enlace, la entrada pide una decisión antes de importar el juego. Los enlaces con `lugar`, `plek`, invitación en el fragmento, `plaza`, `visita` o `regreso` no muestran la portada. En pruebas, `?test` conserva el inicio directo y `?test&inicio=1` abre la portada. La plantilla de precarga de San Andrés se activa únicamente en la isla. El diálogo nativo conserva el foco, admite Tab, flechas, Enter y Escape y permite navegar con la cruceta, A y B. El campo recibe texto del teclado del dispositivo.

En la isla, los pasos 0 a 4 pertenecen al capítulo 01. El viaje guarda la partida y `quyca.game.isla` antes de navegar. En una visita libre a San Andrés, `visita=1` evita reemplazar ese punto de regreso. El continente lee la partida, pero guarda su posición en `quyca.game.continente`. Como antes, las compras del parque tienen saldo de sesión. El historial conserva los cuatro últimos destinos en el dispositivo y solo añade una entrada al completar la carga. No se envía el texto tecleado a ningún servicio de búsqueda.

## Datos y licencias

- DANE, DIVIPOLA, corte del 30 de diciembre de 2024: [cabeceras y centros poblados](https://www.datos.gov.co/d/xaxy-8nri) y [municipios](https://www.datos.gov.co/d/gdxc-w37w). Consulta del 1 de enero de 2027. [Metadatos de centros](https://www.datos.gov.co/api/views/xaxy-8nri.json) y [de municipios](https://www.datos.gov.co/api/views/gdxc-w37w.json). Ambas fichas declaran [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); la tabla adaptada se distribuye bajo esa misma licencia, no bajo la licencia del código.
- `node scripts/data/cabeceras.mjs` conserva los puntos de tipo CM, no los centroides municipales. Convierte comas decimales, normaliza mayúsculas y ordena por código. Para Medellín (05001), las coordenadas de la cabecera tienen separadores repetidos: se toman las mismas cifras bien formadas de la ficha municipal. Se comprueba la correspondencia de códigos. Las 18 áreas no municipalizadas no son municipios y no tienen CM en esta edición.
- `data/cobertura.bin`: disponibilidad de las celdas de 0,1 grados del [índice nacional](https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/indice.json), de norte a sur, un bit por celda. © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). No contiene alturas. **Cabeceras sin tesela: ninguna de 1104**. Tener tesela no implica tener calles para automóviles.

## Validación

`node test/cabeceras-online.mjs` contrasta la máscara con el índice publicado y baraja las cabeceras (semilla 211, configurable mediante `SEMILLA`). Descarga teselas reales, comprueba su integridad, reconstruye los bloques cercanos y prueba que el jugador se pueda desplazar un metro. Sigue hasta comprobar 100 llegadas en vehículo y contabiliza también las peatonales. No sustituye errores. En esta muestra, Francisco Pizarro y Sipí tienen llegada peatonal. No es una prueba de renderizado de 102 ciudades ni una verificación catastral: solo se conocen los obstáculos, zonas restringidas y superficies que representan los datos del juego.

`node test/elegir.browser.mjs` usa Chrome con las muestras locales y las dos resoluciones. `FOTOS` selecciona la carpeta de capturas. La simulación de red limita la descarga a 4 Mbit/s y la subida a 1 Mbit/s, con 120 ms de latencia. La prueba de red y recuperación del continente simula también una tesela ausente.

## Ampliación del buscador

Se pueden pasar fuentes adicionales a `elegir` mediante `fuentes`. Para #178, `sitios(texto => buscar(filas, texto))` adapta los resultados en metros nacionales, excluye los restringidos y crea destinos por coordenadas. No se importa ni descarga esa capa en esta versión.
