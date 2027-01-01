# Quyca

Un mundo abierto de Colombia en el navegador, sin servidor de juego propio. *Quyca* significa mundo, tierra y pueblo en muysccubun, la lengua muisca.

**Juega en [quyca.world](https://quyca.world/).**

**Estado:** prueba temprana en San Andrés. Las ideas y los próximos pasos están en los [issues](https://github.com/meneerkrabs/quyca/issues).

## Qué se puede hacer

En el menú a pie, **Bogotá · Salitre** abre una simulación ilustrada. Compra el tiquete, busca el bus o deja pasar la salida y cámbiala sin costo. Un segundo representa un minuto del recorrido. El calendario independiente solo encadena días hábiles. El regreso requiere otro pasaje: reúne 96.000 COP para ambos trayectos. En Villa de Leyva puedes caminar por etapas hasta la Plaza Mayor. Ni la calle ni la carretera representan aún el trazado real.

En red, esperen a que aparezcan los pasajeros de la misma salida antes de pulsar **Partir**. Solo cuentan quienes abordaron ese bus. Dormir exige unanimidad. Cada pasajero comprueba los votos directos o el tiempo completo. El recibo provisional no permite bajar: hace falta el acta con los recibos de todos. Al reconectar, el juego pide el acta de esa salida a los compañeros y verifica cada recibo. Se conserva la última acta incluso al bajar.

Con un recibo pendiente, usa **Buscar de nuevo** o **Volver a la isla**. El silencio no cancela el viaje. Si eliges **Renunciar al viaje**, puedes seguir esperando o confirmar la renuncia. Al confirmar, anulas solo tu tiquete, recuperas una vez lo que pagaste y permaneces en la terminal de origen. Un acta posterior no cambia esa decisión. Si la llegada ya se confirmó, no puedes renunciar.

En la plaza abre el **Taller de cometas**, elige una cola y un carrete y lanza la cometa roja. Mantén pulsadas las flechas en pantalla o usa el teclado o la palanca izquierda: izquierda y derecha para girar, arriba para soltar hilo y abajo para recogerlo. La manga muestra el viento del juego, con ráfagas que se repiten desde cada lanzamiento. No es un pronóstico local. Los demás pilotos de la sala aparecen en azul; los hilos pueden cruzarse sin enredarse. Esc, B del mando o **Volver a pie** devuelven al paseo.

- Recorrer la isla a pie, en carrito de golf, escúter, moto, carro o taxi.
- En solitario, abrir el menú y elegir **Bogotá · Plaza de Bolívar** para [caminar por una maqueta con relieve real](docs/PLAZA.md). Desde allí, ir al pie de [Monserrate](docs/PLAZA.md#monserrate) y subir en teleférico, en funicular o a pie en una maqueta ilustrada.
- Desde la plaza, abrir **Ciclovía** para [pedalear por la Séptima](docs/CICLOVIA.md), parchar una llanta o vender jugo los domingos y festivos de 07:00 a 14:00.
- Trabajar llevando pasajeros y domicilios, y comprar un escúter y un apartaestudio.
- Comprar un casco y llevarlo puesto o guardado. La policía hace un control en la Vía Circunvalar: sin casco en escúter o moto te para y te pide los papeles, y una caída fuerte sin casco sale más cara.
- Nadar, bucear, navegar y pescar con reglas basadas en las de CORALINA.
- Desde la plaza, elegir **Pintar muro** para [crear un diseño propio en un taller ficticio](docs/MURO.md). Solo se guarda en el navegador.
- A pie, abrir **Bogotá · TransMiCable** en el menú, también en una sala. Recorrer [cuatro estaciones en una cabina ilustrada](docs/CABLE.md). El bus de TransMilenio todavía no está disponible.
- Llevar a Lina en taxi a salidas, resolver **La cinta de equipaje** y [volar a Bogotá junto a la ventanilla](docs/PLAZA.md#vuelo-desde-san-andrés).
- Bailar sola o solo, en pareja o en grupo en un bar ficticio de la playa: un juego de ritmo con cinco ritmos que se bailan en Colombia y música propia.
- Subir al bus de la vía circunvalar en una parada, caminar por el pasillo, sentarse y bajar en la siguiente. Los demás jugadores te ven dentro.
- Jugar con otras personas mediante un enlace de invitación.

## Cómo funciona

- Los jugadores se conectan directamente entre sí por WebRTC ([Trystero](https://github.com/dmotz/trystero), MIT). Los relés públicos solo sirven para que se encuentren.
- Cada mundo admite hasta 20 jugadores. Uno de ellos coordina la hora, el clima y el tráfico; si se va, otro toma su lugar.
- El juego revisa los datos de los demás antes de usarlos.
- Los jugadores pueden ver sus direcciones IP. Juega con gente de confianza.
- Algunas redes bloquean la conexión directa.

## Idioma

Todo lo que está escrito dentro del mundo, como letreros, menús y señales, está en español. La interfaz y los subtítulos pueden estar en varios idiomas; por ahora, español y neerlandés.

## Ejecutar

```sh
npm ci
npm test
npm start           # http://127.0.0.1:8080
npm run test:smoke  # requiere Google Chrome
npm run test:p2p    # requiere Google Chrome e internet
```

Documentación técnica: [arquitectura](docs/ARQUITECTURA.md), [CI y construcción del mapa](docs/CI.md) y [teselas de Colombia](docs/TESELAS.md).

## Reglas de este repositorio

Solo código propio y datos que podemos distribuir, siempre con su fuente. `npm run guard` lo revisa en la CI.

## Fuentes

Investigación fuera del juego: [Muro Intervenido - Distrito Grafiti. Bogotá D.C.](docs/MURO.md), Secretaría Distrital de Cultura, Recreación y Deporte, CC BY 4.0. Selección de metadatos sin imágenes.

[Licencia de Copernicus GLO-30, artículo 6](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf). Relieve de San Andrés (data/san-andres/hoogte.bin) y de las teselas (data/teselas), sin aval oficial: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

La ODbL de OpenStreetMap se aplica a los vectores y la costa de las teselas, no al relieve.

| Archivo | Fuente | Licencia |
|---|---|---|
| `data/bogota/salitre.json` | Horarios laborables y duración aproximada de [ida](https://www.flotavalledetenza.com/destinos-y-horarios/bogota-villa-de-leyva/) y [regreso](https://www.flotavalledetenza.com/destinos-y-horarios/villa-de-leyva-bogota/), consulta 2027-01-01. [Tarifa desde Salitre](https://www.flotavalledetenza.com/wp-content/uploads/2026/11/7.-TARIFAS-2026.pdf#page=1) de 2026. Regreso: precio de juego según [#58](https://github.com/meneerkrabs/quyca/issues/58), no confirmado. | MIT para la elaboración propia; hechos de referencia, páginas sin licencia abierta declarada. |
| `data/modellen/mensen.bin` | Quaternius vía Poly Pizza: [HMnuH5geEG](https://poly.pizza/m/HMnuH5geEG), [XqzeZGB7iU](https://poly.pizza/m/XqzeZGB7iU), [zMyPlQXBzq](https://poly.pizza/m/zMyPlQXBzq), [fjHyMd5Wxw](https://poly.pizza/m/fjHyMd5Wxw); adaptado con `scripts/data/mensen.mjs` | CC0 1.0 |
| `data/san-andres/fauna.json` | iNaturalist contributors, iNaturalist (2026). [iNaturalist Research-grade Observations](https://doi.org/10.15468/ab3s5x) y Navas-Camacho et al. (2022), [SIMAC, Invemar](https://doi.org/10.15472/geltab), vía GBIF.org, 2026-12-31. Resumen regional con `scripts/data/fauna.py`, sin fotos. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) y [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `data/san-andres/osm.json` | © OpenStreetMap contributors (caminos, lugares, paradas de bus del PBF del 30 de diciembre de 2026) | ODbL 1.0 |
| `data/bogota/hoteles.json` | Instituto Distrital de Turismo, [Establecimiento de Alojamiento Turístico](https://datosabiertos.bogota.gov.co/dataset/establecimiento-de-alojamiento-turistico-bogota), 11 de diciembre de 2025. Coordenadas redondeadas. Se excluyeron duplicados y algunos posibles nombres particulares. La capa requiere una revisión completa antes de mostrarse en el juego. | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `data/san-andres/grond.png` | © OpenStreetMap contributors | ODbL 1.0 |
| `data/san-andres/gebouwen.json` | Google Open Buildings v3 (CC BY 4.0), número de pisos del IGAC (CC BY-SA 4.0) | CC BY-SA 4.0 |
| `data/san-andres/hoogte.bin` | Copernicus DEM GLO-30, © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, suministrado en el marco de COPERNICUS por la Unión Europea y la ESA | Condiciones de Copernicus |
| `data/bogota/plaza.json` | [Recorte y remuestreo de alturas](docs/PLAZA.md) de Copernicus DEM GLO-30, © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, suministrado en el marco de COPERNICUS por la Unión Europea y la ESA | [Licencia, atribución y exención](docs/PLAZA.md#condiciones-del-relieve) |
| `data/bogota/cable.json` | TRANSMILENIO S.A., Bogotá: [estaciones](https://datosabiertos.bogota.gov.co/dataset/estaciones-cable), [pilonas](https://datosabiertos.bogota.gov.co/dataset/pilona-cable) y [trazados](https://datosabiertos.bogota.gov.co/dataset/trazados-cable). [Selección y transformación](docs/CABLE.md) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `data/bogota/ciclovia.json` | Instituto Distrital de Recreación y Deporte (IDRD), [Ciclovía. Bogotá D.C.](https://datosabiertos.bogota.gov.co/dataset/ciclovia-bogota-d-c-area-urbana), [recorte de TRM08](docs/CICLOVIA.md) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `data/san-andres/rif.png` | © Allen Coral Atlas Partnership y Arizona State University | CC BY 4.0 |
| `data/san-andres/diepte.bin` | © OpenStreetMap contributors, © Allen Coral Atlas Partnership, ETOPO1 (NOAA) y GMTED2010/SRTM (USGS) vía AWS Terrain Tiles; profundidad adaptada para el juego, no es una carta de navegación | ODbL 1.0, CC BY 4.0, dominio público |
| `data/san-andres/diepte.json` | © OpenStreetMap contributors, © Allen Coral Atlas Partnership, ETOPO1 (NOAA) y GMTED2010/SRTM (USGS) vía AWS Terrain Tiles; profundidad adaptada para el juego, no es una carta de navegación | ODbL 1.0, CC BY 4.0, dominio público |
| `data/teselas/indice.json` | Índice de las cinco teselas de muestra de 0,1°: © OpenStreetMap contributors (extracto de Geofabrik del 30 de diciembre de 2026); alturas de Copernicus DEM GLO-30, © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, suministrado en el marco de COPERNICUS por la Unión Europea y la ESA | Vectores y costa: ODbL 1.0; relieve: condiciones de Copernicus |
| `data/teselas/t-741_45.tesela` | Tesela de muestra de Bogotá (La Candelaria, 0,1°): © OpenStreetMap contributors; Copernicus DEM GLO-30 (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS, Unión Europea y ESA); recortada y cuantizada con `scripts/data/teselas.py` | Vectores y costa: ODbL 1.0; relieve: condiciones de Copernicus |
| `data/teselas/t-756_46.tesela` | Tesela de muestra de Salento y el Valle de Cocora (0,1°): © OpenStreetMap contributors; Copernicus DEM GLO-30 (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS, Unión Europea y ESA); recortada y cuantizada con `scripts/data/teselas.py` | Vectores y costa: ODbL 1.0; relieve: condiciones de Copernicus |
| `data/teselas/t-755_46.tesela` | Tesela de muestra al este de Salento (0,1°): © OpenStreetMap contributors; Copernicus DEM GLO-30 (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS, Unión Europea y ESA); recortada y cuantizada con `scripts/data/teselas.py` | Vectores y costa: ODbL 1.0; relieve: condiciones de Copernicus |
| `data/teselas/t-754_46.tesela` | Tesela de muestra del Nevado del Tolima (0,1°): © OpenStreetMap contributors; Copernicus DEM GLO-30 (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS, Unión Europea y ESA); recortada y cuantizada con `scripts/data/teselas.py` | Vectores y costa: ODbL 1.0; relieve: condiciones de Copernicus |
| `data/teselas/t-756_104.tesela` | Tesela de muestra de Cartagena (0,1°): © OpenStreetMap contributors; Copernicus DEM GLO-30 (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS, Unión Europea y ESA); recortada y cuantizada con `scripts/data/teselas.py` | Vectores y costa: ODbL 1.0; relieve: condiciones de Copernicus |

Los datos se recortaron, simplificaron y convirtieron con `scripts/data/san-andres.py`, `scripts/data/paradas.py` y `scripts/data/diepte.py`. Las paradas estimadas que rellenan huecos largos de la vía circunvalar no son de OpenStreetMap: el juego las marca como estimadas. Las teselas de muestra, con `scripts/data/teselas.py` (ver [docs/TESELAS.md](docs/TESELAS.md)). El tiempo actual viene de [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). El código tiene licencia MIT.
