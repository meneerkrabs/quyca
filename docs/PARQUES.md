# Parque Central Simón Bolívar (#167 y #168)

En el mapa nacional: `?lugar=simon-bolivar`. Se llega a pie. Usar E junto al vehículo, caminar por la orilla y usar los botones para trotar, pedalear, sentarse o comprar una arepa cerca del puesto. El vendedor, el precio y la afluencia son ficticios. El gasto solo dura la sesión continental. La bicicleta usa el control a pie con velocidad de trote, pose de montar y dos contactos adicionales. El pedaleo se anima sobre la pose existente, sin simular transmisión ni equilibrio.

## Datos y reproducción

1. Guardar como `sector.json` la respuesta de [Overpass](https://overpass.kumi.systems/api/interpreter) para esta consulta. Para otra vía cerrada cambiar el recuadro y el identificador; incluir también los objetos del entorno. Una consulta actual devuelve una revisión distinta.

```overpass
[out:json][timeout:60];(way(4.650,-74.101,4.667,-74.086);node(4.650,-74.101,4.667,-74.086)[~"^(natural|amenity|barrier|entrance|highway)$"~"."];rel(4.650,-74.101,4.667,-74.086)[natural=water];);out geom;
```

2. Con Python 3 y Shapely 2: `python scripts/data/parque.py 23592328 sector.json data/parques/23592328.json`. No hace peticiones. El origen son metros nacionales de QTS1 y las parejas locales son `[este,sur]` con resolución de un decímetro. El borde se identifica por `id`. En las demás listas cada fila empieza por `[id,puntos]`. Positivo indica posición cartografiada, no certificación topográfica. Negativo indica posición estimada, reproducible a partir del identificador del parque. En senderos y puentes siguen ancho en metros, superficie, dos indicadores de dato conocido (ancho, superficie) y clase de vía. La anchura y el material solo constan en 16 y 88 de los 143 senderos respectivamente.
3. `npm test` y, con Chrome y red, `FOTOS=ruta_existente node scripts/probar-parque.mjs` después de construir. Usa la base nacional sin las capas opcionales. La muestra de CI contiene `-741_45`, no `-741_46`. En prueba se puede añadir `&dia=1&hora=7` o `&dia=0&hora=14`. La memoria suma montones y búferes de página y trabajadores tras recolección más lotes, no la residencia de Chrome ni toda la GPU. Se comparan tres entradas; no es una prueba de duración ilimitada.

## Procedencia y decisiones

- © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/way/23592328), [ODbL 1.0](https://www.openstreetmap.org/copyright). Corte del 1 de enero de 2027, 13:28:36 UTC. El lago es la relación 4000415 con exterior 23592329 e interior 61758988. Los totales del recuadro **no** son los del parque. Se conservaron 165 posiciones de árboles tras excluir conflictos; 3.426 se estimaron. Las 13 canchas son del entorno, a menos de 85 m en su punto más próximo, no se atribuyen al Parque Central. Las rejas se recortan con ese mismo margen.
- Copernicus GLO-30, base nacional `v2026-12-30`, licencia y atribución en el [README](../README.md). La mediana de las muestras del DEM en el anillo exterior es 2.551,16 m. El fondo a 2 m, el borde 34 cm más alto, la explanación y la transición al DEM son **estimaciones**, no sondeos. El agua tiene malla y sombreado propios, con hueco para la isla. No se usa el mar de la isla. `superficie` admite otros contornos con huecos; la integración actual solo activa este lago.
- [Sistema Distrital de Parques y Escenarios Públicos Deportivos, IDRD](https://datos.gov.co/dataset/Sistema-Distrital-de-Parques-y-Escenarios-P-blicos/g85e-eay9), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), catálogo consultado el 1 de enero de 2027. Referencia para contrastar en Bogotá, no mezclada con los vectores OSM.
- [Jardín Botánico de Bogotá](https://jbb.gov.co/reverdece-el-parque-urbano-mas-grande-de-bogota), consulta del 1 de enero de 2027: nogal, pino romerón y yarumo entre las especies plantadas. Referencia factual sin licencia de reutilización asumida. Especie individual, altura, copa, viento y sombra son aproximaciones.
- [Parque Simón Bolívar, IDRD](https://www.idrd.gov.co/parques-y-escenarios/parque-simon-bolivar), consulta del 1 de enero de 2027. Fotografías solo para comparación local, sin licencia de redistribución confirmada. Se compararon plaza, corredor arbolado, borde de la plaza, juegos, extremo sur, orilla, pradera oriental y vista del lago hacia el norte. Encuadres aproximados, no cámaras calibradas. El perfil de los cerros usa el ángulo máximo de elevación del DEM residente en 1.024 direcciones; la silueta de la ciudad se proyecta desde las huellas reales de la tesela oriental (tres metros por piso y dos pisos donde no hay dato). El reflejo aproxima cielo y copas mediante una textura de alturas, no reproduce embarcaciones ni edificios.
- `scripts/data/copas.py` crea seis variantes de follaje con Pillow (obra propia, MIT). La variante colgante se inspira en los sauces de otros lagos de Bogotá, no en un censo del parque: [Jardín Botánico, Timiza](https://jbb.gov.co/historias-del-verde-urbano-nutricion-arborea-en-el-parque-timiza), 1 de enero de 2027, referencia factual sin reutilización de fotos.

## Vida de la plaza

El domingo hay familias, patinadores y ventas en la plaza. Solo con `&evento=sabana` el sábado de 19 a 22 aparece el concierto ficticio Sabana. Para revisarlo: `?test&lugar=simon-bolivar&evento=sabana&dia=6&hora=20`. Las seiscientas figuras del público son decorativas. La prueba de separación muestrea cada minuto de un domingo, usando discos de ocupación en el suelo, no la intersección entre siluetas proyectadas.

## Botes de pedal

Confirmación local: «melding van de gebruiker, 1 januari 2027». El [IDRD](https://idrd.gov.co/parques/parques-estructurantes/parque-metropolitano-simon-bolivar) menciona botes de pedal. [Canal Capital](https://canalcapital.gov.co/actualidad/cinco-actividades-para-disfrutar-de-el-parque-simon-bolivar) cita unos 20.000 COP por paseo según bote y tiempo. Consultas del 1 de enero de 2027, referencias informativas sin licencia de redistribución asumida. Solo se simulan pedales, no remos.

La capacidad de 2 y 4 personas y los 20 minutos proceden de una guía no oficial y **no están confirmados**. Son estimaciones el muelle, los recorridos, el horario de alquiler de 7 a 17, los tamaños y los cobros de 20.000 y 25.000 COP. Al lado de la pasarela, a pie, elegir la capacidad. Usar el acelerador para pedalear, freno para retroceder y dirección para girar. E o el botón de regreso devuelven al punto seco de partida, también al agotarse el tiempo.

Todo lo que no figure en las filas cartográficas es estimado: cuatro bancas adicionales, puestos, escenario temporal, accesos elevados, juncos, aparatos, porterías, líneas, alzados y colores. El templete y la concha tienen huella real pero construcción esquemática. Faltan el relieve fino del parque, vegetación de ribera detallada y la densidad de público de un evento. Las imágenes no prueban coincidencia métrica. Las pruebas comparan cuatro vértices de control independientes con la fuente y la malla, no cada edificio de la ciudad.

## Pasar al país

El generador acepta vías cerradas. La vista aún conoce el lago, el paseo principal y los hitos de este parque. Para 14.982 parques no se debe ejecutar una consulta remota por parque:

1. Fijar una revisión del PBF de Colombia. Resolver nodos, vías, relaciones, anillos fragmentados y patios. Separar plazas, reservas y parques nacionales; detectar superposiciones. Crear un índice espacial por franja y recortar las geometrías, no solo seleccionar vías que tocan el borde.
2. Asignar titular por `floor(lon*10), floor(lat*10)`, referenciar vecinos sin duplicar geometrías. Exportar por lotes con versión, atribución, tamaños y sumas como en `TESELAS.md`. Reemplazar la comparación cuadrática entre troncos por celdas. Inferir bioma y cotas por lago, no copiar la cota de Bogotá. Generalizar la vista para cero o varios lagos y elegir rutas y mobiliario por atributos.
3. Revisar una muestra estratificada de 100 parques en 20 municipios, medir presupuestos y corregir los lugares únicos a mano. Ninguna de esas validaciones nacionales se da por hecha.

El ejemplo pesa 131.945 bytes (44.250 con gzip). Al ejecutar el generador sobre las otras 16 vías de parque del mismo extracto, la mediana comprimida fue de 903 bytes y la media de 3.473. Aplicadas a 14.982 unidades dan escenarios de 13,5 y 52,0 MB, sin índice. **No es un intervalo de confianza**: la muestra local incluye polígonos anidados y puede estar incompleta en el borde. Si todos pesaran como el Simón Bolívar serían 663 MB, un escenario de referencia, no una predicción.