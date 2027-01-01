# Colombia continental, versión preliminar

`?lugar=bogota` arranca otra escena. No inicia red, tráfico, misiones, interiores, policía, bus ni mar de la isla. Comparte controles, cámara, modelos, materiales y la lectura del vehículo; guarda la posición aparte. Los viajes preparan un grupo independiente y lo intercambian solo cuando hay un punto seguro; el cruce de una frontera es continuo.

`?mapa=` selecciona el directorio del índice (mapa nacional por defecto, `./data/teselas/` con `?test`). El transporte de archivos sueltos se separa del lector QTS1. Índice fijo por sesión, caché acotada por SHA-256 y comprobación incluso al leer del disco. Cada tesela activa tiene un trabajador cancelable. Primero relieve y costa, luego vías y por último edificios, zonas y vegetación. Se piden bloques cercanos, no mallas nacionales. El hilo principal incorpora lotes por fotograma y libera geometrías y trabajadores con margen de salida.

Simulación y partidas en metros nacionales de doble precisión. Cada lote resta su ancla antes de pasar a Float32. El origen visual se ajusta a una cuadrícula de 512 m; la cámara recupera su posición nacional tras cada dibujo. Los bordes conservan todas las muestras al simplificar. La física consulta el DEM completo y las geometrías próximas sin depender del detalle visual. Las vías enlazan por identificador de 64 bits y extremo nacional en decímetros. Antes de un bloque ausente se limita la velocidad según la distancia de frenado.

Fuentes: © colaboradores de OpenStreetMap (ODbL 1.0), Copernicus GLO-30 y Natural Earth (dominio público). Véanse `data/teselas/indice.json` y `docs/TESELAS.md`. En zonas rurales faltan casas y la costa de Cartagena es aproximada.

## Uso y límites

- `?lugar=bogota`, `?lugar=salento`, `?lugar=cartagena`, `?lugar=tolima`, `?lugar=-755_46` o `?lugar=continuar`. M abre el mapa, E permite subir y bajar. El menú de pausa de la isla guarda la posición de regreso antes de salir. El continente no escribe el saldo ni cambia la propiedad del vehículo.
- Ejemplo con el índice nacional: `?lugar=bogota&mapa=https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/`. Se respeta `archivo`, incluido un directorio como `W075/`. No se cambia de versión al fallar. Hay dos descargas simultáneas por sesión y hasta 16 entradas de disco. El relieve usa 360 celdas por eje y bloques de 20 celdas. La banda visual intermedia se reduce con presión de memoria (40 y 48 MB de geometrías); no es un límite de memoria de todo el proceso.
- `node test/continente.browser.mjs` mide Bogotá y simula media hora de conducción en la frontera. El barrido adicional desde el pueblo comprueba la rotación de bloques, no la existencia de una carretera continua. Se suman los montones de JS y sus búferes tras recolección, incluidos los trabajadores, más los bytes de geometría. No se mide la memoria residente del navegador. `node test/continente-red.browser.mjs` habilita el trabajador de servicio para que el código del decodificador también esté disponible al desconectar la red durante la partida.
- Las muestras son discontinuas. No demuestran una ruta Bogotá a Medellín. Los puentes tienen una plataforma básica; los edificios usan el contorno exterior, sin interiores ni patios transitables. Los niveles lejanos no representan todos los objetos. El relieve y los datos de costa no sustituyen una medición vial.

## Prueba de carretera con el mapa publicado

Fuera de CI, desde la raíz, con Chrome y un directorio de trabajo desechable:

```sh
npm run build
node scripts/corredores-colombia.mjs .viajes
node scripts/rutas-colombia.mjs .viajes
node scripts/conducir-colombia.mjs .viajes bogota cali cartagena
```

El primer paso de datos guarda el índice y 189 teselas (46.644.551 bytes de QTS1). El segundo es completamente local: Dijkstra con coste por clase de vía, vértices compartidos exactos dentro de cada tesela, extremo e id de 64 bits entre teselas y sentidos de circulación. Salida y llegada dentro de 300 m del centro. No se infieren cruces por cercanía. El tercero abre una sesión móvil por trayecto, vuelve a pedir el mapa nacional y escribe `*-prueba.json`. El piloto solo entrega acelerador, freno y dirección al controlador del juego (moto, pasos de 1/120 s). La posición inicial se fija una vez. La simulación avanza más deprisa que la presentación. Puede frenar y esperar descargas; `esperas` cuenta iteraciones de espera, no interrupciones individuales. Se mide la memoria cada 10 km y al llegar, no el máximo instantáneo. `bytes` suma tamaños publicados de teselas completas; `indice` se cuenta aparte. No incluye cabeceras ni transferencias parciales canceladas.

| Trayecto | km | Puentes / túneles por id | MB máximos muestreados | Pausa máx. ms | Descargas completas con índice | MB con índice |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bogotá a Medellín | 453,48 | 103 / 3 | 170,69 | 28,6 | 48 | 17,36 |
| Cali a Popayán | 139,11 | 26 / 0 | 65,31 | 24,4 | 17 | 6,62 |
| Cartagena a Barranquilla | 126,23 | 24 / 1 | 183,51 | 27,7 | 19 | 10,49 |

En esta pasada sin capa adicional no se registraron choques, pérdida de suelo ni distancia fuera de la vía. Es una comprobación de la trayectoria, no de toda la anchura ni de todos los edificios. No demuestra que el perfil vertical sea correcto: la calzada sigue el DEM de unos 31 m, sin rasante independiente. Los túneles están identificados, no excavados; un puente no reconstruye su alzado real. Máximos de pendiente longitudinal y salto en 1/30 s, con coordenadas (latitud, longitud):

- Vía Honda a Villeta, km 104,39, (5,00371, -74,53611), `-746_50`, vía 372763065: 134 %, 0,53 m.
- Panamericana, km 92,55, (2,72667, -76,54360), `-766_27`, vía 30972188: 82 %, 0,27 m.
- Vía Barranquilla a Cartagena, km 93,86, (10,94884, -75,00331), `-751_109`, vía 1028212722: 39 %, 0,17 m.

Son carreteras asfaltadas sin bandera de túnel o puente en esos tramos. La inclinación del terreno no es una medición de la inclinación de la vía real. No se ha sustituido por un perfil inventado.

## Rasante nacional QV1

Desde enero de 2027 el mapa normal usa [vías v1](https://meneerkrabs.github.io/quyca-vias/vias/v1/indice.json), SHA-256 `550c70487dbbb5464e75097d96b8120f3bcc32cfe863e4d147d902d1e32f8b07`. La comparación anterior corresponde al recorrido histórico sin rasantes. En `?test` no se activa por defecto. Para una prueba manual añadir `&vias=https://meneerkrabs.github.io/quyca-vias/vias/v1/` al mapa nacional. El índice identifica el mapa por versión y suma. Se comprueban la longitud, ambas sumas por tesela, la cabecera y cada muestra en orden de sección 2 antes de modificar las vías. Si falla, toda la tesela conserva el comportamiento anterior. El límite de espera de la capa es 2,1 segundos; no hay intercambio tardío de geometrías.

El perfil estima alturas, no reproduce planos de obra. Las líneas QTS1 ya vienen recortadas. Se reúnen por coordenadas antes del ajuste nacional, no por identificadores de nodos OSM. Las obras se distinguen por banderas. [Gálibos pendientes](https://meneerkrabs.github.io/quyca-vias/vias/v1/galibos.json): 416 registros inferiores a 6,4 m. La malla y la consulta de altura interpolan las mismas cotas; en una superposición se usan nivel, dirección y ancho para elegir la vía. Al abandonar la calzada el terreno vuelve gradualmente al relieve. Una tesela vecina sin capa puede diferir en la frontera.

Máximos del eje sobre los mismos itinerarios, antes con muestras cada 0,5 m o menos y después con cada tramo QV1, sin segmentos perdidos:

| Trayecto | km | DEM | QV1 |
| --- | ---: | ---: | ---: |
| Bogotá a Medellín | 453,48 | 133,48 % | 16,00 % |
| Cali a Popayán | 139,11 | 81,80 % | 12,04 % |
| Cartagena a Barranquilla | 126,23 | 39,08 % | 10,01 % |

No confundir con la pendiente instantánea de la moto al cruzar dos superficies. En una prueba de 27,99 km por sentido entre Honda y Villeta, el máximo por paso de física fue 30,17 % y 19,90 %, con cambios de altura inferiores a 4,6 cm por fotograma de simulación a 30 Hz. Sin colisiones, salida de la vía ni pérdida del suelo. La prueba acelerada duró más de 43 minutos simulados por sentido. La suma de memoria de página, trabajadores y geometrías medida cada 2 km tras recolección no superó 65 MB en esa prueba. No incluye el proceso completo de Chrome.

## Ciudades y segunda capa

M muestra el selector nacional, la búsqueda sin tildes y el mapa local desplegable. Los números de tesela siguen admitidos por URL. Los andenes comparten el lote de las calles; la clasificación del suelo combina zonas, vías residenciales y huellas de la base. El color puede cambiar en zonas de cobertura desigual. La puerta toma la altura del frente, no la cota máxima del solar. Las paletas son aproximaciones por ubicación y altura, no datos socioeconómicos.

El mapa nacional normal solicita después `https://meneerkrabs.github.io/quyca-edificios/edificios/v1/`. En pruebas se activa explícitamente con `&edificios=` y la raíz de esa capa. Se comprueban la versión, la suma de ambos índices publicados y la de cada archivo. El índice de la extensión solo admite referencias a teselas de la base. Se comparte la cola de dos descargas y la caché. Solo se inicia en la tesela ocupada, con suelo disponible y menos de 32 MB de geometría. Se conservan desplazamientos compactos y se materializan hasta 320 contornos por bloque próximo. Se priorizan las huellas cercanas al jugador. La protección del jugador y del vehículo estacionado usa su radio más la semilongitud entre contactos y 8 cm de margen (2,2 m si faltan datos). Se repite antes de publicar. Al iniciar o viajar se esperan hasta 1,6 s adicionales por las fachadas próximas. Las huellas omitidas no se añaden mientras el bloque siga activo. Si falla, se sigue con la base. Fuente: Google Open Buildings v3, adaptado, y © colaboradores de OpenStreetMap (ODbL 1.0).

### Arbolado de calle

Los puntos y radios de colisión siguen en la tesela. No hay un censo de especies: urapán, eucalipto, acacia, saúco y nogal en altura, ceiba y mango en tierra caliente, yarumo y guadua en zonas húmedas son aproximaciones por altitud y región, no identificaciones. El trabajador omite en el dibujo los puntos en la calzada. Cada bloque comparte una malla instanciada y usa el atlas de copas del parque. La distancia repliega ramas y gajos secundarios antes de omitir sus índices. Básico conserva el tronco, la horquilla y tres gajos curvos.
