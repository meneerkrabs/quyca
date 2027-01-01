# Teselas de Colombia

Diseño medido para construir todo el país por partes (issue #18). Todo lo que sigue se apoya en `scripts/data/teselas.py`: recorre el extracto de OpenStreetMap de Geofabrik (30 de diciembre de 2026, 336.672.140 bytes, sha256 `053f64b8…9be7f`), recorta las cuatro hojas de Copernicus GLO-30 que cubren las muestras (sumas de comprobación en el script) y mide tamaños y tiempos de cada variante. Lo que es estimado se dice expresamente.

## Decisión

- **Tamaño: teselas de 0,1° × 0,1°** (11,06 × 11,12 km, 123 km²), alineadas a los grados. Una tesela de ciudad pesa 1,30 MB, un pueblo 0,25 MB, la montaña vacía 0,19 MB y una ciudad costera 0,38 MB. Las de 0,25° pesan lo mismo por km² pero obligan a bajar 8 MB (el norte entero de Bogotá) al cruzar una sola frontera; las de 0,05° solo ahorran un 19 % en la tesela más densa y cuadruplican archivos e índice.
- **Formato: binario QTS1 con secciones y deflate propio.** Ocupa entre un 5 % y un 22 % menos que el JSON de San Andrés con gzip en los vectores, y un 4 % en el país entero (822 frente a 856 MB) porque las alturas pesan igual en ambos. Gana sobre todo por su estructura: permite descargar y decodificar primero las alturas, después las vías y al final los edificios, y entrega arrays tipados en lugar de texto que parsear.
- **Alturas: retícula nativa del DEM (361 × 361 muestras de GLO-30 por tesela), base int32 y diferencias uint16 en decímetros con predictor** (zigzag, varint, deflate). Los bordes compartidos son la misma muestra, así que no hay grietas entre teselas. El predictor ahorra entre un 26 % y un 30 % en las alturas frente al uint16 plano.
- **País entero: entre 0,4 y 1,8 GB según el relieve, 0,8 GB en el escenario central** (30 % de montaña), más 2 MB de índice. Se mantiene por debajo de 1 GB con la retícula a 60 m en los llanos si hiciera falta.
- **Almacenamiento: GitHub Pages de un repositorio público de datos**, con CORS, gzip y un límite de 1 GB por sitio, en paquetes de 0,5° con nombre versionado e inmutable. Los releases de GitHub no sirven para el juego porque no envían CORS. La alternativa con coste (Cloudflare R2, Backblaze B2) queda solo como texto.
- **Construcción: 16 trabajos de GitHub Actions, uno por franja de 1° de longitud**, cada uno con un solo recorrido de OSM, sus hojas DEM y todas sus teselas; el trabajo final valida los bordes, escribe el índice y publica. Tiempo estimado en la sección 8, medido sobre el runner en este PR.

## 1. Qué se midió y qué se estima

| Medido (este PR, Apple M4, Python 3.12, numpy 2.6, rasterio 1.4, shapely 2.2, pyosmium 4.4, deflate y gzip nivel 6) | Estimado |
|---|---|
| Bytes de cada sección y de cada formato para 12 teselas (4 muestras × 3 rejillas), con y sin compresión. | Bytes por unidad de todo el país: bytes por edificio, km de vía, lugar, zona y árbol de la muestra de su clase multiplicados por el recuento nacional. |
| Tiempos por tesela: recorte y proyección, lectura del DEM, raster de costa, codificación JSON y gzip, codificación QTS1. | Tiempo de construcción en Actions: tiempos del runner medidos en `teselas.yml` escalados a las 9.301 teselas con tierra. |
| Un recorrido completo del país: 92 a 104 s, y el recuento por celda de 0,1° (edificios, km de vías, lugares, zonas, árboles, costa, tierra). | Reparto del relieve: 30 % de teselas de montaña (157 a 168 KB de alturas) y 70 % de llano (21 KB). Es una suposición sobre la geografía, no una medición. |
| El límite de Colombia según la propia relación de OSM (`admin_level=2`, `ISO3166-1=CO`), que recorta el recuadro del país: 9.301 celdas de 0,1° con tierra, de las 27.360 del recuadro de -81,9 a -66,8 y de -4,4 a 13,5. | |

El mismo script corre en el runner de GitHub Actions (`teselas.yml`, manual y en los PR que tocan el script), así que la tabla de tiempos tiene una segunda columna de máquina.

## 2. Muestras

| Muestra | Punto de anclaje | Celda (x, y) | Altura mín. y máx. (m) | Edificios | Vías | km de vías | Lugares | Zonas | Árboles |
|---|---|---|---|---:|---:|---:|---:|---:|---:|
| ciudad | Bogotá, Plaza de Bolívar (La Candelaria) | -741, 45 | 2.519 y 3.671 | 41.380 | 8.629 | 1.005 | 1.800 | 3.689 | 13.847 |
| pueblo | Salento y Boquía, Valle de Cocora | -756, 46 | 1.657 y 3.072 | 1.893 | 465 | 198 | 389 | 54 | 2 |
| montañas | Nevado del Tolima y páramo de Letras | -754, 46 | 2.509 y 5.219 | 4 | 71 | 71 | 58 | 52 | 0 |
| costa | Cartagena, ciudad amurallada | -756, 104 | -4,5 y 157 | 8.117 | 4.571 | 578 | 1.534 | 803 | 1.212 |

Para las rejillas de 0,05° y 0,25° se construyó la tesela que contiene el mismo punto. La de 0,25° del pueblo incluye Armenia y la de las montañas incluye Fresno, así que no son muestras puras de su clase: solo valen para comparar tamaños.

## 3. Resultados

### 3.1 Tamaño por rejilla y formato (bytes comprimidos con deflate o gzip)

| Muestra | Rejilla | JSON crudo | JSON gzip | QTS1 crudo | QTS1 deflate | QTS1 sin predictor |
|---|---|---:|---:|---:|---:|---:|
| ciudad | 0,05° | 4,04 MB | 1,36 MB | 1,98 MB | 1,05 MB | 1,06 MB |
| ciudad | 0,1° | 4,77 MB | 1,69 MB | 3,75 MB | 1,30 MB | 1,37 MB |
| ciudad | 0,25° | 33,46 MB | 10,18 MB | 23,90 MB | 8,00 MB | 8,37 MB |
| pueblo | 0,05° | 0,26 MB | 0,12 MB | 0,61 MB | 0,10 MB | 0,11 MB |
| pueblo | 0,1° | 0,53 MB | 0,33 MB | 2,24 MB | 0,25 MB | 0,31 MB |
| pueblo | 0,25° | 9,40 MB | 3,74 MB | 16,20 MB | 2,85 MB | 3,31 MB |
| montañas | 0,05° | 0,08 MB | 0,06 MB | 0,53 MB | 0,05 MB | 0,06 MB |
| montañas | 0,1° | 0,33 MB | 0,25 MB | 2,15 MB | 0,19 MB | 0,25 MB |
| montañas | 0,25° | 1,94 MB | 1,59 MB | 13,44 MB | 1,17 MB | 1,59 MB |
| costa | 0,05° | 1,11 MB | 0,34 MB | 0,90 MB | 0,29 MB | 0,30 MB |
| costa | 0,1° | 1,48 MB | 0,40 MB | 2,51 MB | 0,38 MB | 0,38 MB |
| costa | 0,25° | 3,90 MB | 0,84 MB | 13,67 MB | 0,85 MB | 0,90 MB |

El JSON es el esquema de San Andrés (`osm.json` más `gebouwen.json` con diferencias en decímetros, como `src/compact.js`) más un `hoogte.bin` con base int32 y uint16; en la variante «sin predictor» el uint16 va plano. Lo crudo del QTS1 incluye el raster de costa (1,92 MB por tesela de 0,1°), que en el JSON no existe porque hoy se calcula en el navegador.

### 3.2 Secciones de la tesela de 0,1° (bytes con deflate)

| Sección | ciudad | pueblo | montañas | costa | Qué lleva |
|---|---:|---:|---:|---:|---|
| alturas | 157.055 | 168.185 | 167.362 | 20.751 | 361 × 361 muestras, diferencias en dm |
| nombres | 23.590 | 4.498 | 1.181 | 16.876 | tabla de cadenas de vías, lugares y zonas |
| vías | 217.861 | 32.551 | 7.329 | 105.002 | 217, 164, 103 y 182 bytes por km |
| edificios | 603.978 | 27.738 | 89 | 126.520 | 14,6 a 15,6 bytes por edificio |
| lugares | 13.440 | 3.061 | 525 | 11.817 | 7,5 bytes por lugar |
| zonas | 226.078 | 15.404 | 11.437 | 41.517 | 61 bytes por polígono en ciudad, 220 a 285 en el campo |
| árboles | 56.676 | 26 | 12 | 5.483 | 4,1 bytes por árbol |
| costa | 1.891 | 1.891 | 1.891 | 47.053 | raster uint8 de 8 m, constante lejos del mar |
| **Total** | **1.300.673** | **253.458** | **189.930** | **375.123** | |

En el llano las alturas cuestan 21 KB y en la montaña 168 KB: la montaña vacía es sobre todo altura. Los edificios son baratos (15 bytes cada uno); las vías y las zonas de una ciudad pesan más que sus edificios.

### 3.3 Variantes de diseño medidas

| Variante | ciudad | pueblo | montañas | costa |
|---|---:|---:|---:|---:|
| alturas a paso doble (60 m, 181 × 181) | 45.745 | 47.600 | 47.855 | 6.157 |
| raster de costa a 4 m | 7.484 | 7.484 | 7.484 | 111.068 |

El raster de costa de una tesela costera cuesta 47 KB a 8 m y 111 KB a 4 m; en el interior es constante (1,9 KB). Las 91 teselas con costa del país añaden unos 4 MB.

### 3.4 Tiempos por tesela (segundos)

| Paso | ciudad 0,05° | ciudad 0,1° | ciudad 0,25° | pueblo 0,1° | montañas 0,1° | costa 0,1° |
|---|---:|---:|---:|---:|---:|---:|
| leer el DEM y cuantizar | 0,02 | 0,02 | 0,05 | 0,00 | 0,00 | 0,00 |
| recortar y proyectar OSM (con índice espacial) | 0,19 | 0,27 | 1,13 | 0,04 | 0,03 | 0,10 |
| raster de costa (8 m) | 0,01 | 0,03 | 0,17 | 0,03 | 0,03 | 0,03 |
| JSON más gzip | 0,40 | 0,45 | 2,32 | 0,02 | 0,00 | 0,10 |
| QTS1 con deflate | 0,40 | 0,37 | 1,69 | 0,03 | 0,01 | 0,08 |

Un recorrido del PBF completo cuesta entre 92 y 104 s y es un gasto fijo por trabajo de Actions. Sin el índice espacial (`STRtree`) cada tesela comparaba contra el millón de edificios recogidos y el recorte costaba 6 s en el runner; con él, la codificación del país entero son unos 730 s (12 min) en el M4, 0,69 s por tesela de ciudad y 0,07 s por la de montaña.

## 4. Extrapolación al país

Recuento del 30 de diciembre de 2026 por celda de 0,1° dentro del límite de OSM (`cuenta`): 9.301 celdas con tierra, de las cuales 109 son ciudad (5.000 edificios o más), 691 pueblo (entre 500 y 5.000) y 8.501 rural; 91 tienen costa. En total 3,48 millones de edificios, 485.680 km de vías, 222.579 lugares, 290.300 zonas y 124.471 árboles.

| Escenario de relieve | Alturas | Vectores | Total QTS1 | Total JSON gzip (mismas alturas) |
|---|---:|---:|---:|---:|
| todo llano (21 KB por tesela) | 193 MB | 218 MB | 411 MB | 445 MB |
| 30 % de montaña, 70 % de llano | 604 MB | 218 MB | 822 MB | 856 MB |
| todo montaña (168 KB por tesela) | 1.564 MB | 218 MB | 1.782 MB | 1.816 MB |
| 30 % de montaña y 60 m en el llano | 509 MB | 218 MB | 727 MB | 761 MB |

El JSON con el `hoogte.bin` en int16 plano, como se midió primero, llega a 2.376 MB. El índice JSON crudo de las 9.301 teselas ocupa unos 2 MB (215 bytes por registro). Lo medido son los bytes por unidad y los recuentos; lo estimado es el reparto del relieve, que decide entre 0,4 y 1,8 GB. El escenario central deja un 20 % de margen bajo el límite de 1 GB de Pages.

## 5. Formato QTS1

El lector acepta la versión 2 a 0,1°. Las tablas de medición anteriores describen el experimento original (versión 1). El constructor también publica una quinta tesela, al este de Salento, solo para comprobar la unión; no entra en la extrapolación. Las otras rejillas son experimentales.

Little-endian. Cabecera de 40 bytes y una tabla de ocho secciones de (uint32 bytes crudos, uint32 bytes comprimidos); después, las secciones en orden, cada una con deflate propio (zlib, nivel 9 para edificios y 6 para el resto) para poder descomprimirlas por separado.

| Offset | Tipo | Campo |
|---|---|---|
| 0 | char[4] | `QTS1` |
| 4 | uint16 | versión (2) |
| 6 | uint16 | rejilla en milésimas de grado (100) |
| 8 | int32 | x de la rejilla: `floor(lon / rejilla)` |
| 12 | int32 | y de la rejilla: `floor(lat / rejilla)` |
| 16 | uint16 | nx (360 celdas de ancho, 361 muestras) |
| 18 | uint16 | nz (360) |
| 20 | int32 | X0: esquina NO en cm desde (-81,9; 13,5) |
| 24 | int32 | Z0: igual, z hacia el sur |
| 28 | uint32 | reserva, cero; el paso ya no se redondea |
| 32 | uint8 | banderas: bit 0 alturas con predictor, bit 1 lleva raster de costa |
| 33 | 7 | reserva |
| 40 | 8 × (uint32, uint32) | tabla de secciones |

Marco nacional: equirectangular, metros desde la esquina NO (-81,9; 13,5), x al este, z al sur, 110.585,9 m por grado de longitud (esfera autálica de WGS84 con paralelo estándar de 6°) y 111.195,1 m por grado de latitud. El error frente al elipsoide queda por debajo del 2,2 % en Providencia y del 0,4 % en Leticia. San Andrés pasará a este marco cuando deje de ser un archivo único.

La esquina en centímetros se calcula con enteros: `X0 = (ix + 819) × 1105859`, `Z0 = (134 − iz) × 1111951`. Para las alturas, `dx = KX / 3600` y `dz = KZ / 3600` en metros. Se consulta `altura(x, z)` en metros nacionales, sin restar el origen local. Sobre el borde se interpola entre dos muestras absolutas, aunque las bases de las teselas sean distintas.

El archivo completo debe medir menos de 5 MB. Antes de descomprimir se valida toda la tabla, incluidas las secciones no solicitadas. Límites crudos: 2 MB para nombres, lugares y árboles, 8 MB para vías, edificios y zonas, tamaño exacto para la costa a 8 m y entre uno y tres bytes por muestra con predictor (dos sin él), más cuatro de base. No se admite un varint no mínimo ni una acumulación fuera de uint16. Se cancela la lectura en cuanto se supera la longitud declarada.

Secciones y codificación:

1. `alturas`: int32 con la base en dm y (nx+1)·(nz+1) diferencias uint16 en dm; con el predictor, diferencias respecto a la muestra anterior en zigzag varint. Fila 0 al norte. El constructor comprueba que el relieve de la tesela no supera 6.553,5 m (la cumbre más alta de Colombia deja margen). La muestra (i, j) está en el píxel GLO-30 de columna `round(lon0 · 3600) + i` y latitud `lat0 + g − j · g/nz`, así que dos teselas vecinas comparten exactamente la misma fila o columna y la interpolación lineal en el borde da la misma altura en el borde (la comprobación de `proef.py` se repite en el trabajo final de la construcción).
2. `nombres`: uint16 con el número de cadenas y, por cadena, uint16 de longitud y UTF-8. Las demás secciones se refieren a ella por índice (0xFFFF, sin nombre).
3. `vías`: uint32 con el número; por vía, `uint64 id, uint8 clase, uint8 ancho en medios metros, int8 sentido, uint8 banderas (puente, túnel), uint8 superficie, uint16 nombre, uint16 puntos`; después los puntos como varint zigzag: el primero absoluto en dm, los demás como diferencia. Una vía que cruza el borde se recorta y conserva su id en las dos teselas.
4. `edificios`: uint32 y, por edificio, `uint8 niveles (0, desconocido), uint8 anillos`; un uint16 de puntos por anillo (exterior y patios) y los puntos como en las vías. Los multipolígonos de OSM se separan en polígonos.
5. `lugares`: uint32 y, por lugar, `uint16 clase, uint16 nombre`; después los puntos en varint zigzag absolutos.
6. `zonas`: como edificios con `uint16 clase, uint16 nombre, uint8 anillos` y uint32 de puntos por anillo, recortadas a la tesela.
7. `árboles`: uint32 y pares en varint zigzag absolutos, ordenados por z y x.
8. `costa`: `uint16 ancho, uint16 alto, uint8 paso (8 m)` y un uint8 por píxel: 128 en la línea de costa, más alto en tierra y más bajo en el mar, en unidades de píxel hasta 126 (1 km). La fila 0 es el norte. Es la misma distancia con signo que hoy calcula `coastline()` en `src/nature/coast.js`, pero hecha una vez en la construcción.

La máscara de tierra sale de la costa de OSM cerrada con el borde de la tesela. En Cartagena la costa de OSM tiene hoy cabos sueltos en la bahía y el mar se une a la tierra en una sola cara; el script recurre entonces a la tierra grosera de Natural Earth (dominio público) para decidir qué cara es tierra. La construcción nacional debe usar los polígonos de tierra de osmdata (derivados de la costa de OSM con los cabos cerrados) o arreglar esos cabos en OSM; hasta entonces la costa fina de esas teselas es grosera.

### 5.1 Identidad y propiedad en la frontera

- **Vías.** La sección contiene primero todas las cabeceras de 17 bytes y después los puntos en ese mismo orden. Cada fragmento conserva el `id` uint64 de la vía OSM (no convertirlo en `Number`), su sentido y atributos. El recorte usa la misma frontera en grados en ambos lados. Se cuantiza el punto en dm nacionales antes de restar el ancla vectorial `floor((origen_cm + 5) / 10)` por eje. Al cargar se suma esa ancla entera. Se enlazan el final de un fragmento y el inicio del siguiente por `(id, x_dm, z_dm)` compartidos, respetando el sentido. No se deduplica por id solo: una vía puede salir y volver a entrar. Dos vías superpuestas con distinto id no se conectan por mera proximidad.
- **Edificios.** Por cada polígono de un multipolígono se toma el centro de su envolvente en coordenadas OSM (unidades de 10⁻⁷ grados). La tesela propietaria es `floor(10 × lon), floor(10 × lat)`: en caso de empate gana el este o el norte. Solo ella guarda y dibuja el polígono entero, incluso si el centro cae en un patio. Se permiten coordenadas locales negativas o fuera de la caja. Tras el contador van todas las parejas `(niveles, anillos)`, luego las longitudes y finalmente los puntos de cada anillo, primero el exterior y después los patios. El cargador de #48 debe conservar la propietaria mientras la geometría sea visible; el borde no genera paredes.

`python scripts/data/test_teselas.py` comprueba el id y los extremos codificados en dos teselas y la presencia de un solo edificio con patio al cruzar la misma frontera.

## 6. Índice y versionado

`indice.json` (muestra en `data/teselas/`): formato y versión, rejilla, marco (origen y metros por grado), fecha, fuentes con sus sumas de comprobación (nombre, bytes y sha256 del PBF; sha256 de cada hoja DEM), atribución y licencias, y una entrada por tesela: `id, ix, iz, archivo, bytes, sha256, alturas_m (mínima y máxima), edificios, vias_km, lugares, zonas, arboles`. Unos 215 bytes por tesela en JSON; para las 9.301 se puede pasar a registros fijos de 16 bytes (x, y, desplazamiento, bytes) sin cambiar el diseño.

Cada publicación del mapa vive en una ruta con versión, `mapa/v2026-12-30/`, que no se sobrescribe nunca. El futuro cargador de #48 guardará la versión en la caché del service worker por el sha256 de cada tesela, así una partida que sigue con la versión antigua la conserva mientras dura y la nueva entra solo al recargar el índice. La versión queda fijada por la fecha del extracto de OSM y por las sumas de las hojas DEM: una nueva fecha, una nueva ruta.

Hoy no se precargan ni se incluyen en la lista del service worker. `src/teselas.js` lee el índice (`leerIndice`, `teselaEn(lon, lat)`), descomprime una sección con `DecompressionStream` y decodifica las alturas (`abrirAlturas`), con la misma triangulación que `world.makeHeight`. `test/teselas.test.mjs` comprueba cada archivo de muestra contra su bytes y sha256 del índice, decodifica las alturas, y verifica la cima de cada muestra y la altura de la Plaza de Bolívar.

## 7. Carga por alrededores (#48) y terreno por bloques (#46)

El terreno por bloques (#46) construye bloques de 768 m (96 celdas de 8 m) llamando a `altura(x, z)` y `distancia(x, z)` por vértice, con dos niveles de detalle. Con teselas, esas dos funciones las sirve la tesela que contiene el punto:

- **Un bloque solo se construye cuando todas las teselas que toca tienen sus alturas y su costa.** Como la retícula de alturas es compartida, los vértices de un bloque que cruza dos teselas obtienen la misma altura por ambos lados y no aparecen grietas (es la garantía que hoy existe entre bloques y que la prueba de Providencia ya comprobó entre teselas).
- **Orden de descarga por secciones**: `alturas` y `costa` primero (en una ciudad 159 KB; en el llano 23 KB), con eso el terreno y la playa se dibujan; después `vías` (colisiones y tráfico); después `edificios`, `lugares`, `zonas` y `árboles`. Con una conexión de 2 Mbit/s el suelo de una tesela de ciudad está en 0,6 s.
- **Alrededores**: la vista del terreno llega a 1,2 km (hasta 2 km con `gfx.view` alto), una tesela mide 11 km. El cargador de #48 mantiene la tesela actual y pide la vecina cuando el jugador está a menos de R del borde, con R = 1,5 km más la velocidad por 15 s (280 m a 100 km/h), mirando también la dirección de marcha. La memoria descodificada de 9 teselas de ciudad es de unos 30 MB (3,7 MB crudos por tesela) y de 20 MB en el campo: muy por debajo de los 250 MB del perfil móvil. El radio y el detalle siguen el nivel gráfico (#44).
- **Red lenta**: si la sección de alturas no ha llegado, el vehículo espera en el borde (regla de #48). El índice permite saber antes de pedir cuántos bytes faltan.

## 8. Tubería en GitHub Actions

Límites de GitHub que condicionan el diseño (documentación de GitHub, diciembre de 2026): 256 trabajos por matriz, 6 h por trabajo, 20 trabajos a la vez en la cuenta gratuita, 10 GB por artefacto y 500 por trabajo, caché de 10 GB por repositorio, 1 GB por sitio de Pages, 10 compilaciones de Pages por hora, 1.000 archivos por release y 2 GiB por archivo. Los runners estándar son gratuitos en repositorios públicos; los artefactos cuentan para la cuota de almacenamiento del plan, así que se usan con retención de un día y solo como paso intermedio.

`mapa.yml` (manual, `workflow_dispatch`), con las acciones fijadas por sha como en `ci.yml`:

1. `fuentes`: descarga el PBF de Geofabrik de la fecha pedida (la URL con fecha, no `-latest`) y lo guarda en la caché de Actions con la fecha como clave; `teselas.py download` baja y comprueba las hojas DEM que haga falta (43 MB cada una). Un único recorrido del PBF corta después 16 extractos, uno por franja de longitud (`osmium.SimpleWriter`), para que ningún trabajo vuelva a leer los 336 MB enteros.
2. `franja` (matriz de 16, una por grado de longitud, de -82 a -66): restaura su extracto y sus hojas DEM, recorre OSM una vez con el recuadro de la franja y construye todas sus teselas con tierra (de 100 a 1.500 por franja). Escribe paquetes de 0,5° (25 teselas, ver sección 9) y sube un artefacto `franja-W075` con retención de un día. La matriz nunca pasa de 16 trabajos y ninguno de 6 h.
3. `indice`: baja los 16 artefactos, compara las filas y columnas compartidas entre teselas vecinas (como `proef.py check`), comprueba las cimas, escribe `indice.json`, y publica en Pages del repositorio de datos con `actions/deploy-pages` (necesita el permiso de Pages, que ya usa `pages.yml`). Solo este trabajo tiene permisos de escritura.
4. Reconstrucciones: cada franja guarda una clave con la fecha del PBF y las sumas de sus hojas DEM; si no cambió nada, el trabajo se salta. Un país nuevo cuesta lo mismo que la primera vez solo cuando cambia OSM.

`teselas.yml` ya existe en este PR: corre la medición de las cuatro muestras en el runner (`ubuntu-latest`, 4 CPU, 16 GB, Python 3.13) y deja `medicion.json` como artefacto. Tiempos:

| Paso | M4 (medido) | Runner de Actions (medido en este PR) |
|---|---:|---:|
| recorrido completo del PBF | 92 a 104 s | 225 a 240 s |
| instalar paquetes y bajar las fuentes (172 MB de DEM, 336 MB de PBF, 11 MB de Natural Earth) | | 8 s y 48 s |
| codificación de una tesela de ciudad | 0,69 s | 2,50 s |
| codificación de una tesela de pueblo o de montaña | 0,07 a 0,09 s | 0,13 a 0,23 s |

Con esos números: el recorrido entero del PBF una vez (240 s, porque el paso 1 corta los extractos) más 9.301 teselas a 0,17 s por tesela dan unos 30 min de cómputo (1.548 s de codificación; 90 min si cada franja volviera a recorrer el PBF entero, por eso se corta). Repartidos en 16 trabajos en paralelo, el más largo, la franja de Bogotá con sus 109 teselas de ciudad y unas 700 rurales, tarda unos 10 min con la descarga de sus hojas DEM. Una construcción completa del país cabe en unos 10 a 15 min de reloj y 30 min de runners, gratis en un repositorio público.

## 9. Almacenamiento del mapa completo

| Opción (dentro de lo gratuito) | Sirve para el juego (`fetch` desde quyca.world) | Límite | Veredicto |
|---|---|---|---|
| GitHub Pages, sitio de proyecto en un repositorio público de datos | Sí: `access-control-allow-origin: *`, gzip, caché de 10 minutos (comprobado en quyca.world) | 1 GB por sitio publicado, 100 GB al mes de ancho de banda (blando), 10 compilaciones por hora, 10 min por despliegue | **Decisión.** 0,8 GB en el escenario central. |
| GitHub Releases | No: los archivos de release responden 302 sin cabeceras CORS (comprobado con `Origin`), aunque sí aceptan `Range` | 1.000 archivos por release, 2 GiB por archivo, sin límite total | Archivo y respaldo descargable, no para el juego. |
| El propio repositorio `quyca` | Sí, pero cada archivo en Git | 5 MB por archivo (guard), 1 GB recomendado por repositorio, clonación lenta | No: el mapa no es código. |
| jsDelivr sobre un repositorio | Sí, CORS | 20 MB por archivo de GitHub y sus términos prohíben usarlo como alojamiento general | Descartado. |
| Git LFS | | 1 GB de cuota gratuita y 1 GB de ancho de banda al mes | No. |

Decisión: un repositorio público `meneerkrabs/quyca-mapa` con GitHub Pages (sitio de proyecto, `meneerkrabs.github.io/quyca-mapa`), con una carpeta por versión `mapa/v2026-12-30/` que contiene `indice.json` y paquetes de 0,5°: 25 teselas de 0,1° concatenadas con una cabecera de desplazamientos, de modo que una tesela se extrae con `ArrayBuffer.slice` sin comprimir dos veces. Un paquete de ciudad pesa unos 5 MB y uno rural menos de 1 MB; el cargador de #48 pide el paquete entero y guarda en `Cache Storage` cada tesela por su sha256. El índice lleva, por tesela, el paquete, el desplazamiento y los bytes. Si la construcción real pasa de 1 GB, la primera medida es la retícula de 60 m en los llanos (−95 MB) y la segunda, dos sitios de Pages (Andés y resto) eligiendo el dominio por la franja de longitud.

Alternativa con coste, solo como texto (precios del informe 06 de `colombia-3d`, no se contrató nada): Cloudflare R2 Standard incluye 10 GB gratis y cobra USD 0,015 por GB al mes por encima (USD 0,0185 desde 2027) con salida gratuita; Backblaze B2 US West incluye 10 GB y cobra USD 0,006 por GB al mes; DigitalOcean Spaces vale USD 5 al mes con 250 GB. Con 1 GB de mapa, R2 y B2 salen gratis y solo facturan el tráfico de clase A o B si se pasa de un millón de peticiones al mes.

## 10. Lo que falta o se sabe frágil

- `mapa.yml` no está escrito: publica con permisos de Pages y escritura que decide Sander; el diseño de la sección 8 es el plan.
- La máscara de tierra depende de la costa de OSM; en Cartagena tiene cabos sueltos. La construcción nacional debe usar los polígonos de tierra de osmdata o arreglar la costa en OSM.
- El reparto del relieve (30 % de montaña) es una suposición; la construcción real medirá las alturas de cada hoja y sabrá el total exacto antes de publicar.
- La decodificación de varints en un teléfono no está medida; en Node 24 las alturas de una tesela (130.321 muestras, descompresión incluida) tardan 1,6 ms (mediana de 8 ejecuciones en el M4).
- El marco nacional cambia el de San Andrés; la isla se reconstruirá como una tesela de 0,1° cuando el cargador de #48 esté.
