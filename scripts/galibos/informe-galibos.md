# Avisos de altura de la capa vias/v1

Revisión uno por uno de los 416 registros de `galibos.json` de la capa publicada [quyca-vias vias/v1](https://meneerkrabs.github.io/quyca-vias/vias/v1/galibos.json), hecha desde los archivos publicados y del extracto de OpenStreetMap con el que se construyó el mapa v2026-12-30. No se modificó ninguna capa publicada ni el mapa.

## Resultado

Los 416 registros corresponden a 308 cruces distintos (108 registros repiten el mismo cruce: la detección de quyca-vias recorre celdas de 32 m y registra el cruce una vez por celda, y también al tocar un vértice; el README de la capa ya lo advierte).

| Clase | Registros | Qué significa |
|---|---:|---|
| `galibo_bajo` | 162 | La rasante publicada deja menos separación de la que exige la vía inferior, o la bóveda del túnel queda al descubierto. |
| `error_de_datos` | 17 | El aviso no describe un paso a desnivel real: la topología o el trazado de OSM contradicen el cruce. |
| `sin_problema` | 237 | La separación cumple la referencia real o no afecta a ningún vehículo. |

- Certeza: alta 391, media 25.
- Severidad: sin_efecto 254, bajo_referencia 105, bloquea_bus 26, aprieta_bus 21, invertido 3, boveda_expuesta 7.
- Reglas: `cumple_referencia` 226, `bajo_referencia` 152, `nodo_comun_en_cruce` 10, `cobertura_suficiente` 9, `cobertura_insuficiente` 7, `trazado_paralelo` 5, `tunel_sobre_superficie` 3, `boveda_bajo_dem` 2, `atajo_entre_nodos` 2.

Comprobación: se recalcularon los cruces de las 96 teselas implicadas con la misma geometría, subdivisión de 18 m y detección de intersecciones que el proceso nacional, usando las cotas publicadas en los perfiles QV1. Los 416 registros se encontraron de nuevo y la mayor diferencia con la lista publicada es de 0,0009 m (redondeo de las cotas QV1 a milímetros). En esas teselas el algoritmo encuentra 7708 cruces; 7292 no están en la lista porque su holgura supera el umbral de 6,4 m o quedan a menos de 4 m del extremo de la obra.

## Cómo se clasificó

Para cada registro se miden las cotas y la altura libre en el punto exacto del aviso y se cruzan con la evidencia de OpenStreetMap (etiquetas, nodos compartidos, rutas de autobús) y con el relieve de la tesela:

1. **Topología**: si la obra es un atajo entre dos nodos de la misma vía inferior, o si las dos vías comparten un nodo a 1,5 m o menos del cruce, en OSM están unidas justo donde el modelo supone un paso a desnivel. `error_de_datos`, certeza alta.
2. **Trazado paralelo** (ángulo menor de 10 grados): el cruce es un roce en planta y no un cruce transversal. `error_de_datos`, certeza alta.
3. **Túneles**: la holgura publicada es la cobertura sobre la bóveda. Si es negativa, el túnel queda por encima de la vía de superficie (`galibo_bajo`, invertido). Si la cobertura alcanza la bóveda de 5,8 m que dibuja el juego (`src/continente/malla.js`), con 0,5 m de tolerancia, es `sin_problema`. La bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. Si no llega, se mira el relieve en el cruce: si queda por encima de la bóveda, el túnel está enterrado en el juego (`sin_problema`, certeza media por el DEM de 30 m); si no, la bóveda sobresale del terreno (`galibo_bajo`, certeza media).
4. **Puentes**: la referencia es el `maxheight` de la vía inferior en OSM si existe, y si no 4,5 m, el valor más frecuente en esas vías; 2,5 m si la vía inferior es peatonal. Igual o por encima de la referencia, `sin_problema`. Por debajo, `galibo_bajo`, con severidad `bloquea_bus` si no pasa el bus del juego (2,77 m de techo), `aprieta_bus` si pasa con menos de 0,33 m de margen, `bajo_referencia` si el bus pasa pero el tablero queda bajo la referencia, o `bloquea_peaton` si no pasa una persona (2,0 m).
5. El objetivo de la lista publicada es de 6,4 m (5,5 m libres más 0,9 m de tablero, según `red.mjs` de quyca-vias). Lo que queda entre la referencia real y ese objetivo es `sin_problema`: el aviso refleja el margen del modelo y no un problema de altura.

| Clase | Tipo | Registros |
|---|---|---:|
| gálibo bajo | puente de calzada sobre calzada | 12 |
| gálibo bajo | puente peatonal sobre calzada | 140 |
| gálibo bajo | túnel de calzada sobre calzada | 2 |
| gálibo bajo | túnel peatonal sobre calzada | 8 |
| error de datos | puente de calzada sobre calzada | 8 |
| error de datos | puente peatonal sobre calzada | 6 |
| error de datos | túnel peatonal sobre calzada | 3 |
| sin problema | puente de calzada sobre calzada | 21 |
| sin problema | puente peatonal sobre calzada | 201 |
| sin problema | puente peatonal sobre vía peatonal | 4 |
| sin problema | túnel de calzada sobre calzada | 5 |
| sin problema | túnel peatonal sobre calzada | 6 |

## Casos de `error_de_datos`

| # | Tesela | Obra | Inferior | Holgura | Regla | Motivo |
|---:|---|---|---|---:|---|---|
| 9 | -767_77 | secondary 788040873 | service 1222395700 | 6,16 m | nodo_comun_en_cruce | La obra y la vía inferior comparten un nodo a 0,1 m del cruce; la vía inferior termina en ese nodo: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 10 | -767_77 | secondary 788040873 | service 1222395700 | 6,16 m | nodo_comun_en_cruce | La obra y la vía inferior comparten un nodo a 0,1 m del cruce; la vía inferior termina en ese nodo: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 11 | -767_77 | secondary 788040873 | service 1222395700 | 6,16 m | nodo_comun_en_cruce | La obra y la vía inferior comparten un nodo a 0,1 m del cruce; la vía inferior termina en ese nodo: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 64 | -758_48 | footway 1587443736 | residential 78776394 | 6,16 m | trazado_paralelo | El trazado de la obra corta la vía inferior con un ángulo de 0 grados: corre casi paralelo a ella y el cruce es un artificio de la proyección en planta. |
| 65 | -758_48 | footway 1587443736 | residential 78776394 | 6,16 m | trazado_paralelo | El trazado de la obra corta la vía inferior con un ángulo de 0 grados: corre casi paralelo a ella y el cruce es un artificio de la proyección en planta. |
| 99 | -757_62 | path 1588840361 | residential 388207462 | 2,10 m | trazado_paralelo | El trazado de la obra corta la vía inferior con un ángulo de 2 grados: corre casi paralelo a ella y el cruce es un artificio de la proyección en planta. |
| 177 | -752_83 | footway 941601820 | residential 193818960 | 5,53 m | trazado_paralelo | El trazado de la obra corta la vía inferior con un ángulo de 0 grados: corre casi paralelo a ella y el cruce es un artificio de la proyección en planta. |
| 178 | -752_83 | footway 941601820 | residential 193818960 | 5,63 m | trazado_paralelo | El trazado de la obra corta la vía inferior con un ángulo de 1 grados: corre casi paralelo a ella y el cruce es un artificio de la proyección en planta. |
| 185 | -749_107 | unclassified 1581569530 | unclassified 87646710 | 0,88 m | atajo_entre_nodos | La obra tiene solo dos nodos y los dos pertenecen a la vía inferior: es un atajo entre dos nodos de la misma carretera, no un paso a desnivel. |
| 186 | -749_107 | unclassified 1581569530 | unclassified 87646710 | 0,88 m | atajo_entre_nodos | La obra tiene solo dos nodos y los dos pertenecen a la vía inferior: es un atajo entre dos nodos de la misma carretera, no un paso a desnivel. |
| 196 | -747_54 | tertiary 838403116 | residential 812948392 | 0,79 m | nodo_comun_en_cruce | La obra y la vía inferior comparten 2 nodos a 0,0 m del cruce; 2 nodos de la obra están en la vía inferior: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 197 | -747_54 | tertiary 838403116 | residential 812948392 | 0,79 m | nodo_comun_en_cruce | La obra y la vía inferior comparten 2 nodos a 0,0 m del cruce; 2 nodos de la obra están en la vía inferior: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 198 | -747_54 | tertiary 838403116 | residential 812948392 | 0,79 m | nodo_comun_en_cruce | La obra y la vía inferior comparten 2 nodos a 0,0 m del cruce; 2 nodos de la obra están en la vía inferior: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 247 | -742_47 | cycleway 1526886819 | trunk 918759732 | 2,64 m | nodo_comun_en_cruce | La obra y la vía inferior comparten un nodo a 0,1 m del cruce: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 248 | -742_47 | cycleway 1526886819 | trunk 918759732 | 2,64 m | nodo_comun_en_cruce | La obra y la vía inferior comparten un nodo a 0,1 m del cruce: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 249 | -742_47 | cycleway 1526886819 | trunk 918759732 | 2,64 m | nodo_comun_en_cruce | La obra y la vía inferior comparten un nodo a 0,1 m del cruce: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |
| 250 | -742_47 | cycleway 1526886819 | trunk 918759732 | 2,64 m | nodo_comun_en_cruce | La obra y la vía inferior comparten un nodo a 0,1 m del cruce: en OSM están unidas en el punto donde el modelo supone un paso a desnivel. |

## Casos de `galibo_bajo`

Ordenados por altura libre creciente. Los registros repetidos del mismo cruce aparecen juntos.

| # | Tesela | Obra | Inferior | Holgura | Ref. | Falta | Severidad | Certeza | Motivo |
|---:|---|---|---|---:|---:|---:|---|---|---|
| 77 | -757_45 | trunk 299715445 (Vía Armenia - La Línea) | trunk 939792700 (Vía Armenia - La Línea) | -5,42 m | - | - | invertido | alta | La boca del túnel queda 5,42 m por encima de la vía de superficie (holgura negativa): la rasante publicada invierte la relación de subterráneo. |
| 78 | -757_45 | trunk 299715445 (Vía Armenia - La Línea) | trunk 939792700 (Vía Armenia - La Línea) | -5,42 m | - | - | invertido | alta | La boca del túnel queda 5,42 m por encima de la vía de superficie (holgura negativa): la rasante publicada invierte la relación de subterráneo. |
| 265 | -741_46 | footway 68784079 | primary 1064111881 (Avenida Carrera 7) | -1,32 m | - | - | invertido | alta | La boca del túnel queda 1,32 m por encima de la vía de superficie (holgura negativa): la rasante publicada invierte la relación de subterráneo. |
| 134 | -756_62 | footway 280954001 | primary 910678897 (Autopista Norte) | 0,10 m | 4,50 m | 4,40 m | bloquea_bus | alta | Altura libre de 0,10 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 4,40 m. El bus del juego (2,77 m de techo) no pasa. |
| 292 | -741_50 | footway 1589601814 | track 161573331 | 0,64 m | 4,50 m | 3,86 m | bloquea_bus | alta | Altura libre de 0,64 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 3,86 m. El bus del juego (2,77 m de techo) no pasa. |
| 370 | -731_58 | pedestrian 745521988 | secondary 42500683 (Avenida de Las Américas) | 0,82 m | 4,50 m | 3,68 m | bloquea_bus | alta | Altura libre de 0,82 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 3,68 m. El bus del juego (2,77 m de techo) no pasa. |
| 397 | -726_62 | tertiary 1042072288 (La Uvita - Chita) | track 744992318 | 0,87 m | 4,50 m | 3,63 m | bloquea_bus | alta | Altura libre de 0,87 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 3,63 m. El bus del juego (2,77 m de techo) no pasa. |
| 371 | -731_58 | pedestrian 745521988 | residential 1263590546 (Carrera 25) | 1,38 m | 4,50 m | 3,12 m | bloquea_bus | alta | Altura libre de 1,38 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 3,12 m. El bus del juego (2,77 m de techo) no pasa. |
| 400 | -726_78 | footway 1046631604 | trunk 1046641874 (Vía Pamplona - Cúcuta) | 1,68 m | 4,50 m | 2,82 m | bloquea_bus | alta | Altura libre de 1,68 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 2,82 m. El bus del juego (2,77 m de techo) no pasa. |
| 401 | -726_78 | footway 1046631604 | trunk 1046641874 (Vía Pamplona - Cúcuta) | 1,68 m | 4,50 m | 2,82 m | bloquea_bus | alta | Altura libre de 1,68 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 2,82 m. El bus del juego (2,77 m de techo) no pasa. |
| 354 | -732_71 | steps 1327090453 | residential 1506893225 (Calle 37) | 1,70 m | 4,50 m | 2,81 m | bloquea_bus | alta | Altura libre de 1,69 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,81 m. El bus del juego (2,77 m de techo) no pasa. |
| 369 | -731_58 | pedestrian 745521988 | secondary 441842632 (Avenida de Las Américas) | 1,82 m | 4,50 m | 2,68 m | bloquea_bus | alta | Altura libre de 1,82 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,68 m. El bus del juego (2,77 m de techo) no pasa. |
| 267 | -741_46 | footway 1012175879 | primary 681896219 (Transversal 4 Este) | 2,00 m | 4,50 m | 2,50 m | bloquea_bus | alta | Altura libre de 2,00 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 2,50 m. El bus del juego (2,77 m de techo) no pasa. |
| 355 | -732_71 | steps 1382880732 | residential 26227210 (Calle 37) | 2,06 m | 4,50 m | 2,44 m | bloquea_bus | alta | Altura libre de 2,06 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,44 m. El bus del juego (2,77 m de techo) no pasa. |
| 304 | -738_39 | footway 1096019819 | primary 392823261 (Carrera 23) | 2,19 m | 4,50 m | 2,31 m | bloquea_bus | alta | Altura libre de 2,19 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,31 m. El bus del juego (2,77 m de techo) no pasa. |
| 326 | -734_55 | footway 532402714 | primary 913671672 (Avenida Oriental) | 2,30 m | 4,50 m | 2,20 m | bloquea_bus | alta | Altura libre de 2,30 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,20 m. El bus del juego (2,77 m de techo) no pasa. |
| 264 | -741_46 | footway 61157879 | primary 1596122068 (Avenida Carrera 5 Este) | 2,39 m | 4,50 m | 2,11 m | bloquea_bus | alta | Altura libre de 2,39 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 2,11 m. El bus del juego (2,77 m de techo) no pasa. |
| 190 | -748_107 | footway 323321158 | primary 998800544 (Calle 11) | 2,41 m | 4,50 m | 2,09 m | bloquea_bus | alta | Altura libre de 2,41 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,09 m. El bus del juego (2,77 m de techo) no pasa. |
| 302 | -739_43 | trunk 505897304 (Vía Bogotá - Villavicencio) | unclassified 279805930 | 2,46 m | 4,50 m | 2,04 m | bloquea_bus | alta | Altura libre de 2,46 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,04 m. El bus del juego (2,77 m de techo) no pasa. |
| 24 | -766_34 | footway 214363984 | tertiary 534108541 (Calle 10 Oeste) | 2,49 m | 4,50 m | 2,01 m | bloquea_bus | alta | Altura libre de 2,49 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,01 m. El bus del juego (2,77 m de techo) no pasa. |
| 25 | -766_34 | footway 214363984 | tertiary 534108541 (Calle 10 Oeste) | 2,49 m | 4,50 m | 2,01 m | bloquea_bus | alta | Altura libre de 2,49 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,01 m. El bus del juego (2,77 m de techo) no pasa. |
| 26 | -766_34 | secondary 475308859 (Calle 1) | tertiary 534108546 (Calle 10 Oeste) | 2,49 m | 4,50 m | 2,01 m | bloquea_bus | alta | Altura libre de 2,49 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,01 m. El bus del juego (2,77 m de techo) no pasa. |
| 27 | -766_34 | secondary 475308859 (Calle 1) | tertiary 534108546 (Calle 10 Oeste) | 2,49 m | 4,50 m | 2,01 m | bloquea_bus | alta | Altura libre de 2,49 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,01 m. El bus del juego (2,77 m de techo) no pasa. |
| 30 | -766_34 | footway 1235907097 | tertiary 534108546 (Calle 10 Oeste) | 2,49 m | 4,50 m | 2,01 m | bloquea_bus | alta | Altura libre de 2,49 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,01 m. El bus del juego (2,77 m de techo) no pasa. |
| 28 | -766_34 | footway 1235907097 | tertiary 659358539 (Calle 10 Oeste) | 2,50 m | 4,50 m | 2,00 m | bloquea_bus | alta | Altura libre de 2,50 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,00 m. El bus del juego (2,77 m de techo) no pasa. |
| 29 | -766_34 | footway 1235907097 | tertiary 659358539 (Calle 10 Oeste) | 2,50 m | 4,50 m | 2,00 m | bloquea_bus | alta | Altura libre de 2,50 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 2,00 m. El bus del juego (2,77 m de techo) no pasa. |
| 319 | -737_41 | footway 1053149910 | secondary 1053149907 (Calle 44) | 2,64 m | 4,50 m | 1,86 m | bloquea_bus | alta | Altura libre de 2,64 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,86 m. El bus del juego (2,77 m de techo) no pasa. |
| 339 | -732_70 | footway 1046856583 | tertiary 46964757 (Carrera 33) | 2,65 m | 4,50 m | 1,85 m | bloquea_bus | alta | Altura libre de 2,65 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,85 m. El bus del juego (2,77 m de techo) no pasa. |
| 340 | -732_70 | footway 1047230473 | tertiary 46964709 (Avenida Antigua a Floridablanca) | 2,65 m | 4,50 m | 1,85 m | bloquea_bus | alta | Altura libre de 2,65 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,85 m. El bus del juego (2,77 m de techo) no pasa. |
| 173 | -753_44 | footway 60446020 | primary 1068485712 (Avenida Guabinal) | 2,78 m | 4,50 m | 1,72 m | aprieta_bus | alta | Altura libre de 2,78 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,72 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 174 | -753_44 | footway 60446020 | primary 1068485712 (Avenida Guabinal) | 2,78 m | 4,50 m | 1,72 m | aprieta_bus | alta | Altura libre de 2,78 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,72 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 46 | -765_34 | footway 568626811 | residential 35109805 (Calle 78) | 2,80 m | 4,50 m | 1,70 m | aprieta_bus | alta | Altura libre de 2,80 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,70 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 48 | -765_34 | footway 568626811 | residential 35109805 (Calle 78) | 2,80 m | 4,50 m | 1,70 m | aprieta_bus | alta | Altura libre de 2,80 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,70 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 215 | -744_47 | footway 66213063 | primary 395675093 (Transversal 1B) | 2,86 m | 4,50 m | 1,64 m | aprieta_bus | alta | Altura libre de 2,86 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,64 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 216 | -744_47 | footway 66213063 | primary 395675093 (Transversal 1B) | 2,86 m | 4,50 m | 1,64 m | aprieta_bus | alta | Altura libre de 2,86 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,64 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 399 | -726_78 | footway 1046631604 | trunk 1046641872 (Vía Pamplona - Cúcuta) | 2,87 m | 4,50 m | 1,63 m | aprieta_bus | alta | Altura libre de 2,87 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,63 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 43 | -765_34 | footway 568626811 | tertiary 205851577 (Carrera 8) | 2,87 m | 4,50 m | 1,63 m | aprieta_bus | alta | Altura libre de 2,87 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,63 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 44 | -765_34 | footway 568626811 | tertiary 205851577 (Carrera 8) | 2,87 m | 4,50 m | 1,63 m | aprieta_bus | alta | Altura libre de 2,87 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,63 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 45 | -765_34 | footway 568626811 | tertiary 205851577 (Carrera 8) | 2,87 m | 4,50 m | 1,63 m | aprieta_bus | alta | Altura libre de 2,87 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,63 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 47 | -765_34 | footway 568626811 | tertiary 205851577 (Carrera 8) | 2,87 m | 4,50 m | 1,63 m | aprieta_bus | alta | Altura libre de 2,87 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,63 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 222 | -743_111 | footway 686922190 | tertiary 1007541854 (Carrera 2) | 2,88 m | 4,50 m | 1,62 m | aprieta_bus | alta | Altura libre de 2,88 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,62 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 263 | -741_45 | footway 763270784 | tertiary 116755063 (Avenida Calle 7) | 2,89 m | 4,50 m | 1,61 m | aprieta_bus | alta | Altura libre de 2,89 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5 m); faltan 1,61 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 385 | -731_70 | footway 628131047 | trunk 1047302995 (Autopista Floridablanca) | 2,91 m | 4,50 m | 1,59 m | aprieta_bus | alta | Altura libre de 2,91 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,59 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 373 | -731_58 | footway 341917218 | secondary 441839864 (Avenida Circunvalar) | 2,92 m | 4,50 m | 1,58 m | aprieta_bus | alta | Altura libre de 2,92 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,58 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 274 | -741_46 | footway 75495060 | service 294376932 (TransMilenio) | 2,92 m | 5,80 m | - | boveda_expuesta | media | Cobertura de 2,92 m y relieve en el cruce de 2599,9 m: la bóveda (2640,8 m) sobresale 40,8 m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. |
| 276 | -741_46 | footway 75495060 | service 508879573 (TransMilenio) | 2,98 m | 5,80 m | - | boveda_expuesta | media | Cobertura de 2,98 m y relieve en el cruce de 2599,8 m: la bóveda (2641,2 m) sobresale 41,4 m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. |
| 277 | -741_46 | footway 75495060 | service 508879573 (TransMilenio) | 2,98 m | 5,80 m | - | boveda_expuesta | media | Cobertura de 2,98 m y relieve en el cruce de 2599,8 m: la bóveda (2641,2 m) sobresale 41,4 m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. |
| 224 | -742_45 | footway 758412811 | primary 1595529258 (Avenida Carrera 14) | 3,00 m | 4,50 m | 1,50 m | aprieta_bus | alta | Altura libre de 3,00 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,50 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 225 | -742_45 | footway 758412811 | primary 1595529258 (Avenida Carrera 14) | 3,00 m | 4,50 m | 1,50 m | aprieta_bus | alta | Altura libre de 3,00 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,50 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 135 | -756_62 | footway 280954001 | primary 343211416 (Autopista Norte) | 3,07 m | 4,50 m | 1,43 m | aprieta_bus | alta | Altura libre de 3,07 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,43 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 136 | -756_62 | footway 280954001 | primary 343211416 (Autopista Norte) | 3,07 m | 4,50 m | 1,43 m | aprieta_bus | alta | Altura libre de 3,07 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,43 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 310 | -737_41 | footway 1053649653 | secondary 98164154 (Avenida 19) | 3,09 m | 4,50 m | 1,41 m | aprieta_bus | alta | Altura libre de 3,09 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,41 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 208 | -744_43 | footway 1054897306 | primary 1596670829 (Avenida Antigua Panamericana) | 3,10 m | 4,50 m | 1,41 m | aprieta_bus | alta | Altura libre de 3,09 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,41 m. El bus del juego (2,77 m) pasa con menos de 0,33 m de margen. |
| 125 | -756_62 | footway 442830235 | primary 1297789225 (Avenida El Poblado) | 3,11 m | 4,40 m | 1,29 m | bajo_referencia | alta | Altura libre de 3,11 m frente a la referencia de 4,40 m (maxheight=4.40 en OSM); faltan 1,29 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 126 | -756_62 | footway 442830235 | primary 1297789225 (Avenida El Poblado) | 3,11 m | 4,40 m | 1,29 m | bajo_referencia | alta | Altura libre de 3,11 m frente a la referencia de 4,40 m (maxheight=4.40 en OSM); faltan 1,29 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 131 | -756_62 | footway 987767549 | trunk 572200058 (Conexión vial Guillermo Gaviria Correa) | 3,14 m | 4,50 m | 1,36 m | bajo_referencia | alta | Altura libre de 3,14 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,36 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 133 | -756_62 | footway 571827704 | trunk 571827702 (Conexión vial Guillermo Gaviria Correa) | 3,14 m | 4,50 m | 1,36 m | bajo_referencia | alta | Altura libre de 3,14 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.9); faltan 1,36 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 293 | -740_43 | footway 1053951854 | trunk 677176668 (Vía Bogotá - Villavicencio) | 3,16 m | 4,50 m | 1,34 m | bajo_referencia | alta | Altura libre de 3,16 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,34 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 117 | -756_62 | footway 971099738 | tertiary 571862046 (Avenida Guayabal) | 3,18 m | 4,50 m | 1,32 m | bajo_referencia | alta | Altura libre de 3,18 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,32 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 118 | -756_62 | footway 971099738 | tertiary 571862046 (Avenida Guayabal) | 3,18 m | 4,50 m | 1,32 m | bajo_referencia | alta | Altura libre de 3,18 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,32 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 269 | -741_46 | footway 1472213875 | residential 89526844 (Calle 97A) | 3,20 m | 4,50 m | 1,30 m | bajo_referencia | alta | Altura libre de 3,20 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,30 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 140 | -756_62 | footway 182779994 | trunk 807409654 (Avenida Regional) | 3,25 m | 4,50 m | 1,25 m | bajo_referencia | alta | Altura libre de 3,25 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,25 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 13 | -766_33 | footway 268505105 | trunk 268505108 (Panamericana) | 3,25 m | 4,50 m | 1,25 m | bajo_referencia | alta | Altura libre de 3,25 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,25 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 396 | -727_75 | footway 1046954873 | trunk 810571027 (Vía Pamplona - Cúcuta) | 3,26 m | 4,50 m | 1,24 m | bajo_referencia | alta | Altura libre de 3,26 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=5); faltan 1,24 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 363 | -732_71 | footway 1046353133 | primary 1381433361 (Autopista La Virgen - La Cemento) | 3,27 m | 4,50 m | 1,23 m | bajo_referencia | alta | Altura libre de 3,27 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,23 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 364 | -732_71 | footway 272967584 | primary 541933610 (Autopista La Virgen - La Cemento) | 3,27 m | 4,50 m | 1,23 m | bajo_referencia | alta | Altura libre de 3,27 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,23 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 365 | -732_71 | footway 1046233102 | primary 541933610 (Autopista La Virgen - La Cemento) | 3,27 m | 4,50 m | 1,23 m | bajo_referencia | alta | Altura libre de 3,27 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,23 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 366 | -732_71 | footway 1046233102 | primary 541933610 (Autopista La Virgen - La Cemento) | 3,27 m | 4,50 m | 1,23 m | bajo_referencia | alta | Altura libre de 3,27 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,23 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 212 | -744_45 | footway 1052689505 | trunk 24913707 (Fusagasugá - Silvania - Soacha) | 3,31 m | 4,50 m | 1,19 m | bajo_referencia | alta | Altura libre de 3,31 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,19 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 288 | -741_47 | footway 68748993 (Puente Calle 163) | primary 1202076195 (Avenida Carrera 7) | 3,32 m | 4,50 m | 1,18 m | bajo_referencia | alta | Altura libre de 3,32 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,18 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 256 | -741_45 | footway 867396713 | secondary 1157214887 (Avenida Carrera 15 Este) | 3,35 m | 4,50 m | 1,15 m | bajo_referencia | alta | Altura libre de 3,35 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,15 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 257 | -741_45 | footway 867396713 | secondary 1157214887 (Avenida Carrera 15 Este) | 3,35 m | 4,50 m | 1,15 m | bajo_referencia | alta | Altura libre de 3,35 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,15 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 251 | -742_47 | footway 528857050 | primary 275861564 (Vía Cota - Siberia) | 3,36 m | 4,50 m | 1,14 m | bajo_referencia | alta | Altura libre de 3,36 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,14 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 156 | -756_63 | footway 579388925 | primary 375277382 (Autopista Norte) | 3,39 m | 4,50 m | 1,11 m | bajo_referencia | alta | Altura libre de 3,39 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,11 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 404 | -725_78 | footway 166776552 | trunk 1049338877 (Autopista Internacional) | 3,40 m | 4,50 m | 1,10 m | bajo_referencia | alta | Altura libre de 3,40 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.8); faltan 1,10 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 405 | -725_78 | footway 166776552 | trunk 1049338877 (Autopista Internacional) | 3,40 m | 4,50 m | 1,10 m | bajo_referencia | alta | Altura libre de 3,40 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.8); faltan 1,10 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 331 | -732_70 | footway 745334783 | trunk 587944351 (Paralela Oriental) | 3,44 m | 4,50 m | 1,06 m | bajo_referencia | alta | Altura libre de 3,44 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,06 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 333 | -732_70 | footway 91299242 | trunk 587944351 (Paralela Oriental) | 3,44 m | 4,50 m | 1,06 m | bajo_referencia | alta | Altura libre de 3,44 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,06 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 410 | -725_78 | footway 1051070245 | primary 1050372508 | 3,44 m | 5,80 m | - | boveda_expuesta | media | Cobertura de 3,44 m y relieve en el cruce de 300,1 m: la bóveda (303,1 m) sobresale 3,0 m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. |
| 332 | -732_70 | footway 91299242 | service 1089528580 | 3,45 m | 4,50 m | 1,05 m | bajo_referencia | alta | Altura libre de 3,45 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,05 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 408 | -725_78 | footway 1049446774 | secondary 1049446771 (Avenida 3) | 3,45 m | 4,50 m | 1,05 m | bajo_referencia | alta | Altura libre de 3,45 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,05 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 305 | -738_39 | footway 1096019819 | primary 225171015 (Carrera 23) | 3,45 m | 4,50 m | 1,05 m | bajo_referencia | alta | Altura libre de 3,45 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,05 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 403 | -726_79 | footway 1042984404 | primary 1046934944 (Autopista Atalaya) | 3,47 m | 4,50 m | 1,03 m | bajo_referencia | alta | Altura libre de 3,47 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 1,03 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 316 | -737_41 | footway 185095083 | trunk 185095074 | 3,49 m | 4,50 m | 1,01 m | bajo_referencia | alta | Altura libre de 3,49 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 1,01 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 298 | -740_49 | footway 82352734 (Puente de La Diana) | secondary 47062841 (Carrera 4) | 3,56 m | 4,50 m | 0,94 m | bajo_referencia | alta | Altura libre de 3,56 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,94 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 299 | -740_49 | footway 82352734 (Puente de La Diana) | secondary 47062841 (Carrera 4) | 3,56 m | 4,50 m | 0,94 m | bajo_referencia | alta | Altura libre de 3,56 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,94 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 12 | -766_32 | footway 1003733785 | trunk 1590465680 (Carrera 3) | 3,61 m | 4,50 m | 0,89 m | bajo_referencia | alta | Altura libre de 3,61 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,89 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 155 | -756_63 | footway 579388925 | primary 1528753734 (Autopista Norte) | 3,62 m | 4,50 m | 0,88 m | bajo_referencia | alta | Altura libre de 3,62 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,88 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 236 | -742_46 | footway 371272586 | trunk 1595995847 (Avenida Carrera 72) | 3,62 m | 4,50 m | 0,88 m | bajo_referencia | alta | Altura libre de 3,62 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,88 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 237 | -742_46 | footway 371272586 | trunk 1595995847 (Avenida Carrera 72) | 3,62 m | 4,50 m | 0,88 m | bajo_referencia | alta | Altura libre de 3,62 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,88 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 238 | -742_46 | footway 371272586 | trunk 1595995847 (Avenida Carrera 72) | 3,62 m | 4,50 m | 0,88 m | bajo_referencia | alta | Altura libre de 3,62 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,88 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 239 | -742_46 | footway 371272586 | trunk 1595995847 (Avenida Carrera 72) | 3,62 m | 4,50 m | 0,88 m | bajo_referencia | alta | Altura libre de 3,62 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,88 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 294 | -740_47 | footway 314051165 | primary 1049222403 (Avenida Carrera 2) | 3,63 m | 4,50 m | 0,87 m | bajo_referencia | alta | Altura libre de 3,63 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,87 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 295 | -740_47 | footway 314051165 | primary 1049222403 (Avenida Carrera 2) | 3,63 m | 4,50 m | 0,87 m | bajo_referencia | alta | Altura libre de 3,63 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,87 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 296 | -740_47 | footway 314051165 | primary 1049222403 (Avenida Carrera 2) | 3,63 m | 4,50 m | 0,87 m | bajo_referencia | alta | Altura libre de 3,63 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,87 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 297 | -740_47 | footway 314051165 | primary 1049222403 (Avenida Carrera 2) | 3,63 m | 4,50 m | 0,87 m | bajo_referencia | alta | Altura libre de 3,63 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,87 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 409 | -725_78 | footway 1050332921 | primary 69201199 (Rotonda Arnulfo Briceño) | 3,67 m | 5,80 m | - | boveda_expuesta | media | Cobertura de 3,67 m y relieve en el cruce de 298,3 m: la bóveda (304,3 m) sobresale 6,0 m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. |
| 266 | -741_46 | footway 443793852 | service 1059330740 | 3,71 m | 4,50 m | 0,79 m | bajo_referencia | alta | Altura libre de 3,71 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,79 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 241 | -742_46 | footway 371272586 | trunk 1595992771 (Avenida Carrera 72) | 3,75 m | 4,50 m | 0,74 m | bajo_referencia | alta | Altura libre de 3,76 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,74 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 242 | -742_46 | footway 371272586 | trunk 1595992771 (Avenida Carrera 72) | 3,75 m | 4,50 m | 0,74 m | bajo_referencia | alta | Altura libre de 3,76 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,74 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 387 | -731_70 | footway 1036118581 (Puente Peatonal Papi Quiero Piña) | trunk 87507433 (Autopista Floridablanca) | 3,77 m | 4,50 m | 0,73 m | bajo_referencia | alta | Altura libre de 3,77 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,73 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 122 | -756_62 | footway 569350773 | residential 1016836534 (Carrera 52) | 3,78 m | 4,50 m | 0,72 m | bajo_referencia | alta | Altura libre de 3,78 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,72 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 90 | -757_49 | footway 533073553 | primary 533072708 | 3,80 m | 4,50 m | 0,70 m | bajo_referencia | alta | Altura libre de 3,80 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,70 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 32 | -766_34 | footway 356673310 | tertiary 571062822 (Autopista Sur) | 3,81 m | 4,50 m | 0,69 m | bajo_referencia | alta | Altura libre de 3,81 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,69 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 33 | -766_34 | tertiary 184779660 (Transversal 15) | tertiary 571062822 (Autopista Sur) | 3,81 m | 4,50 m | 0,69 m | bajo_referencia | alta | Altura libre de 3,81 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,69 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 34 | -766_34 | tertiary 184779660 (Transversal 15) | tertiary 571062822 (Autopista Sur) | 3,81 m | 4,50 m | 0,69 m | bajo_referencia | alta | Altura libre de 3,81 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,69 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 35 | -766_34 | tertiary 184780152 (Transversal 15) | tertiary 571062822 (Autopista Sur) | 3,81 m | 4,50 m | 0,69 m | bajo_referencia | alta | Altura libre de 3,81 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,69 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 36 | -766_34 | tertiary 184780152 (Transversal 15) | tertiary 571062822 (Autopista Sur) | 3,81 m | 4,50 m | 0,69 m | bajo_referencia | alta | Altura libre de 3,81 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,69 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 37 | -766_34 | footway 1226736949 | tertiary 571062822 (Autopista Sur) | 3,81 m | 4,50 m | 0,69 m | bajo_referencia | alta | Altura libre de 3,81 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,69 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 89 | -757_49 | footway 533073553 | service 533083390 | 3,82 m | 4,50 m | 0,68 m | bajo_referencia | alta | Altura libre de 3,82 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,68 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 170 | -754_92 | footway 199565584 | trunk 1024352857 (Avenida Calle 38) | 3,83 m | 4,50 m | 0,67 m | bajo_referencia | alta | Altura libre de 3,83 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,67 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 158 | -755_62 | footway 605696892 | primary 1018819994 | 3,83 m | 4,50 m | 0,67 m | bajo_referencia | alta | Altura libre de 3,83 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,67 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 14 | -766_33 | footway 268505105 | trunk 443286022 (Panamericana) | 3,85 m | 4,50 m | 0,65 m | bajo_referencia | alta | Altura libre de 3,85 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,65 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 119 | -756_62 | footway 971099738 | tertiary 971099736 (Avenida Guayabal) | 3,85 m | 4,50 m | 0,64 m | bajo_referencia | alta | Altura libre de 3,86 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,64 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 120 | -756_62 | footway 971099738 | tertiary 971099736 (Avenida Guayabal) | 3,85 m | 4,50 m | 0,64 m | bajo_referencia | alta | Altura libre de 3,86 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,64 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 96 | -757_62 | footway 1185622067 | trunk 320096035 (Conexión vial Guillermo Gaviria Correa) | 3,86 m | 4,50 m | 0,64 m | bajo_referencia | alta | Altura libre de 3,86 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,64 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 97 | -757_62 | footway 931893780 | trunk 320096035 (Conexión vial Guillermo Gaviria Correa) | 3,86 m | 4,50 m | 0,64 m | bajo_referencia | alta | Altura libre de 3,86 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,64 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 98 | -757_62 | footway 607458936 | trunk 571827706 (Conexión vial Guillermo Gaviria Correa) | 3,86 m | 4,50 m | 0,64 m | bajo_referencia | alta | Altura libre de 3,86 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,64 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 171 | -754_102 | footway 1023016886 | trunk 1024680457 (Carrera 47) | 3,87 m | 4,50 m | 0,63 m | bajo_referencia | alta | Altura libre de 3,87 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,63 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 76 | -757_45 | trunk 508767619 (Vía Armenia - La Línea) | trunk 939792700 (Vía Armenia - La Línea) | 3,91 m | 4,50 m | 0,59 m | bajo_referencia | alta | Altura libre de 3,91 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,59 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 92 | -757_60 | footway 278713794 | trunk 1497243836 (Carrera 45) | 3,94 m | 4,50 m | 0,56 m | bajo_referencia | alta | Altura libre de 3,94 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,56 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 93 | -757_60 | footway 661060562 | trunk 1497243837 (Carrera 45) | 3,94 m | 4,50 m | 0,56 m | bajo_referencia | alta | Altura libre de 3,94 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,56 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 150 | -756_63 | footway 315164672 | trunk 573773880 (Autopista Bello - El Hatillo) | 3,96 m | 4,50 m | 0,54 m | bajo_referencia | alta | Altura libre de 3,96 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,54 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 309 | -737_41 | footway 1053649653 | secondary 375277271 (Avenida 19) | 4,00 m | 4,50 m | 0,50 m | bajo_referencia | alta | Altura libre de 4,00 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,50 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 200 | -746_45 | footway 955777232 | primary 819585791 (Carrera 5) | 4,01 m | 4,50 m | 0,49 m | bajo_referencia | alta | Altura libre de 4,01 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,49 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 137 | -756_62 | footway 1470351817 | service 945300959 | 4,01 m | 5,80 m | - | boveda_expuesta | media | Cobertura de 4,01 m y relieve en el cruce de 1467,5 m: la bóveda (1581,7 m) sobresale 114,2 m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. |
| 284 | -741_47 | footway 1014412731 | primary 1326223903 (Avenida Carrera 7) | 4,02 m | 4,50 m | 0,48 m | bajo_referencia | alta | Altura libre de 4,02 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,48 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 1 | -771_38 | footway 506287087 | trunk 30512875 (Calle 6) | 4,02 m | 4,50 m | 0,48 m | bajo_referencia | alta | Altura libre de 4,02 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,48 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 62 | -759_48 | footway 507111812 | trunk 673241574 (Vía Cerritos Pereira) | 4,03 m | 4,50 m | 0,47 m | bajo_referencia | alta | Altura libre de 4,03 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,47 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 63 | -759_48 | trunk 335549773 | trunk 673241574 (Vía Cerritos Pereira) | 4,03 m | 4,50 m | 0,47 m | bajo_referencia | alta | Altura libre de 4,03 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,47 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 69 | -758_48 | footway 688039191 | secondary 688039177 | 4,03 m | 4,50 m | 0,47 m | bajo_referencia | alta | Altura libre de 4,03 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,47 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 70 | -758_48 | footway 688039191 | secondary 688039177 | 4,03 m | 4,50 m | 0,47 m | bajo_referencia | alta | Altura libre de 4,03 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,47 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 7 | -771_38 | footway 615913987 | trunk 1318453289 (Calle 6) | 4,05 m | 4,50 m | 0,45 m | bajo_referencia | alta | Altura libre de 4,05 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,45 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 382 | -731_70 | footway 1046373379 | trunk 1595522842 (Autopista Piedecuesta) | 4,08 m | 4,50 m | 0,42 m | bajo_referencia | alta | Altura libre de 4,08 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,42 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 383 | -731_70 | footway 1046373379 | trunk 1595522842 (Autopista Piedecuesta) | 4,08 m | 4,50 m | 0,42 m | bajo_referencia | alta | Altura libre de 4,08 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,42 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 60 | -759_47 | footway 444284568 | trunk 938756603 (Vía Cerritos Cartago) | 4,08 m | 4,50 m | 0,42 m | bajo_referencia | alta | Altura libre de 4,08 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,42 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 61 | -759_47 | footway 444284568 | trunk 938756603 (Vía Cerritos Cartago) | 4,08 m | 4,50 m | 0,42 m | bajo_referencia | alta | Altura libre de 4,08 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,42 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 303 | -739_70 | footway 1043850011 | primary 1043850002 (Avenida Carrera 28) | 4,09 m | 4,50 m | 0,41 m | bajo_referencia | alta | Altura libre de 4,09 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,41 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 138 | -756_62 | footway 1470351816 | service 945300959 | 4,10 m | 5,80 m | - | boveda_expuesta | media | Cobertura de 4,10 m y relieve en el cruce de 1467,7 m: la bóveda (1580,8 m) sobresale 113,1 m del terreno. La rasante del túnel debería bajar; el DEM de 30 m tiene incertidumbre y la bóveda de 5,8 m es una hipótesis del juego, no una medición de campo. |
| 228 | -742_46 | footway 1009987256 | residential 1596148722 (Calle 23C) | 4,11 m | 4,50 m | 0,39 m | bajo_referencia | alta | Altura libre de 4,11 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,39 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 180 | -752_97 | footway 1024370417 | primary 1025029495 (Calle 37) | 4,13 m | 4,50 m | 0,37 m | bajo_referencia | alta | Altura libre de 4,13 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,37 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 181 | -752_97 | footway 1024370417 | primary 1025029495 (Calle 37) | 4,13 m | 4,50 m | 0,37 m | bajo_referencia | alta | Altura libre de 4,13 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=4.5); faltan 0,37 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 154 | -756_63 | footway 579388924 | primary 559877430 (Autopista Norte) | 4,13 m | 4,50 m | 0,37 m | bajo_referencia | alta | Altura libre de 4,13 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,37 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 66 | -758_48 | footway 1056934887 | primary 529539892 (Avenida de las Américas) | 4,14 m | 4,50 m | 0,35 m | bajo_referencia | alta | Altura libre de 4,15 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,35 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 386 | -731_70 | footway 1036118581 (Puente Peatonal Papi Quiero Piña) | trunk 1303531007 (Paralela Occidental) | 4,17 m | 4,50 m | 0,33 m | bajo_referencia | alta | Altura libre de 4,17 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,33 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 176 | -752_62 | footway 605395643 | secondary 605395648 | 4,22 m | 4,50 m | 0,28 m | bajo_referencia | alta | Altura libre de 4,22 m frente a la referencia de 4,50 m (4,5 m habitual; en OSM maxheight=5.1); faltan 0,28 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 315 | -737_41 | footway 185095083 | trunk 1586605493 | 4,23 m | 4,50 m | 0,27 m | bajo_referencia | media | Altura libre de 4,23 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,27 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 79 | -757_45 | trunk 508760554 (Vía Armenia - La Línea) | trunk 622109882 (Vía Armenia - La Línea) | 4,25 m | 4,50 m | 0,24 m | bajo_referencia | media | Altura libre de 4,26 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,24 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 80 | -757_45 | trunk 508760554 (Vía Armenia - La Línea) | trunk 622109882 (Vía Armenia - La Línea) | 4,25 m | 4,50 m | 0,24 m | bajo_referencia | media | Altura libre de 4,26 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,24 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 188 | -748_43 | footway 41672810 | primary 816991419 (Vía Tocaima Girardot) | 4,27 m | 4,50 m | 0,23 m | bajo_referencia | media | Altura libre de 4,27 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,23 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 189 | -748_43 | footway 41672810 | primary 816991419 (Vía Tocaima Girardot) | 4,27 m | 4,50 m | 0,23 m | bajo_referencia | media | Altura libre de 4,27 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,23 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 87 | -757_48 | footway 1056928886 | primary 908719985 (Avenida Simón Bolívar) | 4,33 m | 4,50 m | 0,17 m | bajo_referencia | media | Altura libre de 4,33 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,17 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 88 | -757_48 | footway 1056928886 | primary 908719985 (Avenida Simón Bolívar) | 4,33 m | 4,50 m | 0,17 m | bajo_referencia | media | Altura libre de 4,33 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,17 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 42 | -765_34 | footway 568626811 | primary 36268104 (Carrera 8) | 4,34 m | 4,50 m | 0,16 m | bajo_referencia | media | Altura libre de 4,34 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,16 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 67 | -758_48 | footway 1057245474 | primary 74583875 (Avenida de las Américas) | 4,37 m | 4,50 m | 0,13 m | bajo_referencia | media | Altura libre de 4,37 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,13 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 68 | -758_48 | footway 1057245474 | primary 74583875 (Avenida de las Américas) | 4,37 m | 4,50 m | 0,13 m | bajo_referencia | media | Altura libre de 4,37 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,13 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 321 | -734_55 | footway 82157649 | primary 1595824521 (Avenida Norte) | 4,38 m | 4,50 m | 0,12 m | bajo_referencia | media | Altura libre de 4,38 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,12 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 322 | -734_55 | footway 82157649 | primary 1595824521 (Avenida Norte) | 4,38 m | 4,50 m | 0,12 m | bajo_referencia | media | Altura libre de 4,38 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,12 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 323 | -734_55 | footway 82157649 | primary 1595824521 (Avenida Norte) | 4,38 m | 4,50 m | 0,12 m | bajo_referencia | media | Altura libre de 4,38 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,12 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 324 | -734_55 | footway 82157649 | primary 1595824521 (Avenida Norte) | 4,38 m | 4,50 m | 0,12 m | bajo_referencia | media | Altura libre de 4,38 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,12 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 376 | -731_68 | footway 1379384231 | service 812981890 | 4,43 m | 4,50 m | 0,07 m | bajo_referencia | media | Altura libre de 4,43 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,07 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |
| 377 | -731_68 | footway 1379384231 | service 812981890 | 4,43 m | 4,50 m | 0,07 m | bajo_referencia | media | Altura libre de 4,43 m frente a la referencia de 4,50 m (4,5 m habitual en las vías de la capa); faltan 0,07 m. El bus del juego (2,77 m) pasa, pero el tablero queda por debajo de la referencia. |

## Fuentes y licencias

- Lista de avisos: `https://meneerkrabs.github.io/quyca-vias/vias/v1/galibos.json`, SHA-256 `21a254276a15c65811c9451719e0232aa8e0ddd4b7fe7fbf09953c5f53187c20`. © OpenStreetMap contributors, ODbL 1.0; rasantes derivadas de Copernicus GLO-30 (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, marco COPERNICUS de la Unión Europea y ESA, condiciones del artículo 6), sin aval oficial.
- Índice de rasantes: `vias/v1/indice.json`, SHA-256 `550c70487dbbb5464e75097d96b8120f3bcc32cfe863e4d147d902d1e32f8b07`. Mismo origen y licencia.
- Mapa de entrada: `quyca-mapa/mapa/v2026-12-30/indice.json`, SHA-256 `0b585cd03763066b5f9d71607306dff0938d12ce62ccf0c5840e014ce0df24c9`; teselas QTS1 con © OpenStreetMap contributors (ODbL 1.0) y Copernicus GLO-30.
- Extracto local de OpenStreetMap `colombia-261230.osm.pbf`, SHA-256 `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`, idéntico al que declara el mapa (`fuentes.osm.pbf`). Solo lectura: etiquetas de las vías, coordenadas de sus nodos y etiquetas de relaciones de rutas de autobús.
- Código del juego: `src/models/vehicles/body.js` (techo del bus), `src/continente/malla.js` (bóveda del túnel), `src/continente/vias.js` (lectura QV1), rama `continente`.

## Limitaciones

- La altura real de cada obra no se midió en campo. La referencia es el `maxheight` publicado en OSM, presente en las vías inferiores de 112 registros, o el valor habitual de 4,5 m; sin `maxheight` la certeza es media cuando la falta es menor de 0,3 m.
- La bóveda de 5,8 m es la altura que dibuja el juego (`src/continente/malla.js`), una hipótesis del juego y no una medición de campo.
- El relieve Copernicus GLO-30 tiene celdas de unos 31 m; en laderas urbanas una muestra puede quedar decenas de metros por debajo de la vía. Solo se usó para decidir si la bóveda de un túnel queda enterrada, siempre con certeza media. Los registros 107 y 375 (`boveda_bajo_dem`) dependen solo de ese DEM aproximado; su clasificación es una hipótesis del juego y no una medición de campo.
- OpenStreetMap puede tener errores de etiquetado que no se distinguen sin visita (puentes que son alcantarillas, túneles que son pasos cubiertos, nodos compartidos por descuido). Los casos dudosos llevan certeza media.
- Varios registros pueden describir el mismo cruce; se cuentan los 416 registros y se agrupan en sus cruces.
- Este informe solo mide y clasifica: no corrigió la capa publicada ni el mapa.

## Reproducir

```sh
node scripts/galibos/informe.mjs --pbf RUTA/colombia-261230.osm.pbf
node --test test/galibos.test.mjs
```

La primera orden descarga en la carpeta temporal de la sesión (`$TMPDIR/quyca-galibos`) la lista, los índices y las 96 teselas implicadas con sus perfiles QV1, comprueba las sumas SHA-256, reconstruye los cruces y ejecuta `evidencia_osm.py` (necesita pyosmium) sobre el extracto local. No escribe fuera de la caché y de los dos archivos del informe.

## Tabla completa

| # | Tesela | Lat, Lon | Obra | Inferior | Holgura | Clase | Regla | Certeza |
|---:|---|---|---|---|---:|---|---|---|
| 0 | -773_12 | 1.20790, -77.28848 | footway 91908513 | residential 375278864 | 6,27 m | sin_problema | cumple_referencia | alta |
| 1 | -771_38 | 3.88168, -77.04236 | footway 506287087 | trunk 30512875 | 4,02 m | galibo_bajo | bajo_referencia | alta |
| 2 | -771_38 | 3.88191, -77.04243 | footway 506287087 | trunk 175528416 | 5,46 m | sin_problema | cumple_referencia | alta |
| 3 | -771_38 | 3.88290, -77.04697 | footway 615913989 | trunk 1318453288 | 4,87 m | sin_problema | cumple_referencia | alta |
| 4 | -771_38 | 3.88290, -77.04697 | footway 615913989 | trunk 1318453288 | 4,87 m | sin_problema | cumple_referencia | alta |
| 5 | -771_38 | 3.88290, -77.04697 | footway 615913989 | trunk 1318453288 | 4,87 m | sin_problema | cumple_referencia | alta |
| 6 | -771_38 | 3.88290, -77.04697 | footway 615913989 | trunk 1318453288 | 4,87 m | sin_problema | cumple_referencia | alta |
| 7 | -771_38 | 3.88285, -77.05225 | footway 615913987 | trunk 1318453289 | 4,05 m | galibo_bajo | bajo_referencia | alta |
| 8 | -767_36 | 3.60243, -76.64612 | footway 102214814 | primary 516720498 | 6,28 m | sin_problema | cumple_referencia | alta |
| 9 | -767_77 | 7.74362, -76.66271 | secondary 788040873 | service 1222395700 | 6,16 m | error_de_datos | nodo_comun_en_cruce | alta |
| 10 | -767_77 | 7.74362, -76.66271 | secondary 788040873 | service 1222395700 | 6,16 m | error_de_datos | nodo_comun_en_cruce | alta |
| 11 | -767_77 | 7.74362, -76.66271 | secondary 788040873 | service 1222395700 | 6,16 m | error_de_datos | nodo_comun_en_cruce | alta |
| 12 | -766_32 | 3.25750, -76.53180 | footway 1003733785 | trunk 1590465680 | 3,61 m | galibo_bajo | bajo_referencia | alta |
| 13 | -766_33 | 3.31176, -76.52271 | footway 268505105 | trunk 268505108 | 3,25 m | galibo_bajo | bajo_referencia | alta |
| 14 | -766_33 | 3.31176, -76.52264 | footway 268505105 | trunk 443286022 | 3,85 m | galibo_bajo | bajo_referencia | alta |
| 15 | -766_33 | 3.35310, -76.52333 | footway 262169835 | trunk 502193663 | 6,35 m | sin_problema | cumple_referencia | alta |
| 16 | -766_33 | 3.35310, -76.52344 | footway 262169835 | trunk 677133087 | 5,80 m | sin_problema | cumple_referencia | alta |
| 17 | -766_33 | 3.38973, -76.54497 | footway 410363639 | tertiary 1003283515 | 4,72 m | sin_problema | cumple_referencia | alta |
| 18 | -766_34 | 3.40325, -76.54646 | footway 404165515 | primary 1586954883 | 4,70 m | sin_problema | cumple_referencia | alta |
| 19 | -766_34 | 3.42834, -76.53222 | footway 572954568 | tertiary 25143936 | 5,45 m | sin_problema | cumple_referencia | alta |
| 20 | -766_34 | 3.42834, -76.53222 | footway 572954568 | tertiary 25143936 | 5,45 m | sin_problema | cumple_referencia | alta |
| 21 | -766_34 | 3.43884, -76.53782 | footway 449282586 | primary 406989355 | 6,30 m | sin_problema | cumple_referencia | alta |
| 22 | -766_34 | 3.43884, -76.53782 | footway 449282586 | primary 406989355 | 6,30 m | sin_problema | cumple_referencia | alta |
| 23 | -766_34 | 3.44443, -76.53657 | footway 262197188 | primary 395856923 | 5,94 m | sin_problema | cumple_referencia | alta |
| 24 | -766_34 | 3.44321, -76.54844 | footway 214363984 | tertiary 534108541 | 2,49 m | galibo_bajo | bajo_referencia | alta |
| 25 | -766_34 | 3.44321, -76.54844 | footway 214363984 | tertiary 534108541 | 2,49 m | galibo_bajo | bajo_referencia | alta |
| 26 | -766_34 | 3.44375, -76.54866 | secondary 475308859 | tertiary 534108546 | 2,49 m | galibo_bajo | bajo_referencia | alta |
| 27 | -766_34 | 3.44375, -76.54866 | secondary 475308859 | tertiary 534108546 | 2,49 m | galibo_bajo | bajo_referencia | alta |
| 28 | -766_34 | 3.44376, -76.54862 | footway 1235907097 | tertiary 659358539 | 2,50 m | galibo_bajo | bajo_referencia | alta |
| 29 | -766_34 | 3.44376, -76.54862 | footway 1235907097 | tertiary 659358539 | 2,50 m | galibo_bajo | bajo_referencia | alta |
| 30 | -766_34 | 3.44369, -76.54862 | footway 1235907097 | tertiary 534108546 | 2,49 m | galibo_bajo | bajo_referencia | alta |
| 31 | -766_34 | 3.45327, -76.57058 | footway 388099393 | primary 590802825 | 4,62 m | sin_problema | cumple_referencia | alta |
| 32 | -766_34 | 3.43329, -76.52597 | footway 356673310 | tertiary 571062822 | 3,81 m | galibo_bajo | bajo_referencia | alta |
| 33 | -766_34 | 3.43361, -76.52551 | tertiary 184779660 | tertiary 571062822 | 3,81 m | galibo_bajo | bajo_referencia | alta |
| 34 | -766_34 | 3.43361, -76.52551 | tertiary 184779660 | tertiary 571062822 | 3,81 m | galibo_bajo | bajo_referencia | alta |
| 35 | -766_34 | 3.43366, -76.52544 | tertiary 184780152 | tertiary 571062822 | 3,81 m | galibo_bajo | bajo_referencia | alta |
| 36 | -766_34 | 3.43366, -76.52544 | tertiary 184780152 | tertiary 571062822 | 3,81 m | galibo_bajo | bajo_referencia | alta |
| 37 | -766_34 | 3.43366, -76.52543 | footway 1226736949 | tertiary 571062822 | 3,81 m | galibo_bajo | bajo_referencia | alta |
| 38 | -766_34 | 3.48752, -76.50191 | footway 572156274 | primary 260617089 | 5,15 m | sin_problema | cumple_referencia | alta |
| 39 | -765_30 | 3.00794, -76.48595 | footway 232589548 | primary 1115214625 | 6,19 m | sin_problema | cumple_referencia | alta |
| 40 | -765_30 | 3.00794, -76.48595 | footway 232589548 | primary 1115214625 | 6,19 m | sin_problema | cumple_referencia | alta |
| 41 | -765_32 | 3.20056, -76.43898 | footway 1003186567 | trunk 268767389 | 6,21 m | sin_problema | cumple_referencia | alta |
| 42 | -765_34 | 3.45056, -76.47962 | footway 568626811 | primary 36268104 | 4,34 m | galibo_bajo | bajo_referencia | media |
| 43 | -765_34 | 3.45063, -76.47953 | footway 568626811 | tertiary 205851577 | 2,87 m | galibo_bajo | bajo_referencia | alta |
| 44 | -765_34 | 3.45063, -76.47953 | footway 568626811 | tertiary 205851577 | 2,87 m | galibo_bajo | bajo_referencia | alta |
| 45 | -765_34 | 3.45063, -76.47953 | footway 568626811 | tertiary 205851577 | 2,87 m | galibo_bajo | bajo_referencia | alta |
| 46 | -765_34 | 3.45063, -76.47953 | footway 568626811 | residential 35109805 | 2,80 m | galibo_bajo | bajo_referencia | alta |
| 47 | -765_34 | 3.45063, -76.47953 | footway 568626811 | tertiary 205851577 | 2,87 m | galibo_bajo | bajo_referencia | alta |
| 48 | -765_34 | 3.45063, -76.47953 | footway 568626811 | residential 35109805 | 2,80 m | galibo_bajo | bajo_referencia | alta |
| 49 | -765_34 | 3.41397, -76.45468 | footway 1206939661 | primary 912842753 | 5,85 m | sin_problema | cumple_referencia | alta |
| 50 | -765_34 | 3.41397, -76.45468 | footway 1206939661 | primary 912842753 | 5,85 m | sin_problema | cumple_referencia | alta |
| 51 | -763_36 | 3.61305, -76.27299 | footway 562074801 | primary 562074800 | 5,68 m | sin_problema | cumple_referencia | alta |
| 52 | -763_39 | 3.99927, -76.22977 | footway 301604110 | trunk 509288468 | 5,62 m | sin_problema | cumple_referencia | alta |
| 53 | -763_39 | 3.95973, -76.26535 | footway 509126130 | trunk 510524996 | 4,62 m | sin_problema | cumple_referencia | alta |
| 54 | -763_39 | 3.95973, -76.26535 | footway 509126130 | trunk 510524996 | 4,62 m | sin_problema | cumple_referencia | alta |
| 55 | -762_40 | 4.07058, -76.17812 | trunk 458338286 | tertiary 1319893276 | 6,12 m | sin_problema | cumple_referencia | alta |
| 56 | -762_40 | 4.07062, -76.17825 | trunk 458338287 | tertiary 1319893276 | 6,08 m | sin_problema | cumple_referencia | alta |
| 57 | -760_47 | 4.73379, -75.90422 | footway 510901720 | trunk 939640944 | 5,88 m | sin_problema | cumple_referencia | alta |
| 58 | -760_47 | 4.75082, -75.90087 | footway 1056944566 | trunk 906163421 | 5,41 m | sin_problema | cumple_referencia | alta |
| 59 | -759_47 | 4.75425, -75.89919 | footway 1056919259 | trunk 906163420 | 4,57 m | sin_problema | cumple_referencia | alta |
| 60 | -759_47 | 4.75918, -75.89950 | footway 444284568 | trunk 938756603 | 4,08 m | galibo_bajo | bajo_referencia | alta |
| 61 | -759_47 | 4.75918, -75.89950 | footway 444284568 | trunk 938756603 | 4,08 m | galibo_bajo | bajo_referencia | alta |
| 62 | -759_48 | 4.80074, -75.84207 | footway 507111812 | trunk 673241574 | 4,03 m | galibo_bajo | bajo_referencia | alta |
| 63 | -759_48 | 4.80070, -75.84213 | trunk 335549773 | trunk 673241574 | 4,03 m | galibo_bajo | bajo_referencia | alta |
| 64 | -758_48 | 4.80122, -75.73814 | footway 1587443736 | residential 78776394 | 6,16 m | error_de_datos | trazado_paralelo | alta |
| 65 | -758_48 | 4.80122, -75.73814 | footway 1587443736 | residential 78776394 | 6,16 m | error_de_datos | trazado_paralelo | alta |
| 66 | -758_48 | 4.80725, -75.72255 | footway 1056934887 | primary 529539892 | 4,14 m | galibo_bajo | bajo_referencia | alta |
| 67 | -758_48 | 4.80781, -75.72641 | footway 1057245474 | primary 74583875 | 4,37 m | galibo_bajo | bajo_referencia | media |
| 68 | -758_48 | 4.80781, -75.72641 | footway 1057245474 | primary 74583875 | 4,37 m | galibo_bajo | bajo_referencia | media |
| 69 | -758_48 | 4.82480, -75.71004 | footway 688039191 | secondary 688039177 | 4,03 m | galibo_bajo | bajo_referencia | alta |
| 70 | -758_48 | 4.82480, -75.71004 | footway 688039191 | secondary 688039177 | 4,03 m | galibo_bajo | bajo_referencia | alta |
| 71 | -758_63 | 6.34579, -75.70417 | footway 1452292516 | trunk 987576661 | 5,06 m | sin_problema | cumple_referencia | alta |
| 72 | -757_16 | 1.61105, -75.60957 | footway 628420087 | secondary 507569946 | 5,59 m | sin_problema | cumple_referencia | alta |
| 73 | -757_16 | 1.61114, -75.60953 | footway 628420087 | secondary 507330664 | 5,79 m | sin_problema | cumple_referencia | alta |
| 74 | -757_16 | 1.61114, -75.60953 | footway 628420087 | secondary 507330664 | 5,79 m | sin_problema | cumple_referencia | alta |
| 75 | -757_16 | 1.61895, -75.60659 | footway 593543955 | primary 1007335331 | 5,70 m | sin_problema | cumple_referencia | alta |
| 76 | -757_45 | 4.52265, -75.60150 | trunk 508767619 | trunk 939792700 | 3,91 m | galibo_bajo | bajo_referencia | alta |
| 77 | -757_45 | 4.52788, -75.61235 | trunk 299715445 | trunk 939792700 | -5,42 m | galibo_bajo | tunel_sobre_superficie | alta |
| 78 | -757_45 | 4.52788, -75.61235 | trunk 299715445 | trunk 939792700 | -5,42 m | galibo_bajo | tunel_sobre_superficie | alta |
| 79 | -757_45 | 4.52805, -75.61385 | trunk 508760554 | trunk 622109882 | 4,25 m | galibo_bajo | bajo_referencia | media |
| 80 | -757_45 | 4.52805, -75.61385 | trunk 508760554 | trunk 622109882 | 4,25 m | galibo_bajo | bajo_referencia | media |
| 81 | -757_45 | 4.53649, -75.64057 | footway 512939321 | trunk 1051940527 | 6,37 m | sin_problema | cumple_referencia | alta |
| 82 | -757_45 | 4.55460, -75.66383 | footway 635783744 | primary 1056107221 | 4,89 m | sin_problema | cumple_referencia | alta |
| 83 | -757_45 | 4.55460, -75.66383 | footway 635783744 | primary 1056107221 | 4,89 m | sin_problema | cumple_referencia | alta |
| 84 | -757_45 | 4.55453, -75.66375 | footway 635783744 | primary 1056107222 | 5,61 m | sin_problema | cumple_referencia | alta |
| 85 | -757_48 | 4.82279, -75.69170 | footway 688039181 | secondary 834356432 | 4,51 m | sin_problema | cumple_referencia | alta |
| 86 | -757_48 | 4.82279, -75.69170 | footway 688039181 | secondary 834356432 | 4,51 m | sin_problema | cumple_referencia | alta |
| 87 | -757_48 | 4.83718, -75.66863 | footway 1056928886 | primary 908719985 | 4,33 m | galibo_bajo | bajo_referencia | media |
| 88 | -757_48 | 4.83718, -75.66863 | footway 1056928886 | primary 908719985 | 4,33 m | galibo_bajo | bajo_referencia | media |
| 89 | -757_49 | 4.95785, -75.61309 | footway 533073553 | service 533083390 | 3,82 m | galibo_bajo | bajo_referencia | alta |
| 90 | -757_49 | 4.95786, -75.61297 | footway 533073553 | primary 533072708 | 3,80 m | galibo_bajo | bajo_referencia | alta |
| 91 | -757_54 | 5.45179, -75.65099 | footway 400512165 | primary 400512275 | 4,80 m | sin_problema | cumple_referencia | alta |
| 92 | -757_60 | 6.08970, -75.63167 | footway 278713794 | trunk 1497243836 | 3,94 m | galibo_bajo | bajo_referencia | alta |
| 93 | -757_60 | 6.08847, -75.63166 | footway 661060562 | trunk 1497243837 | 3,94 m | galibo_bajo | bajo_referencia | alta |
| 94 | -757_61 | 6.16367, -75.60709 | footway 255868071 | service 393886711 | 5,61 m | sin_problema | cumple_referencia | alta |
| 95 | -757_61 | 6.16367, -75.60709 | footway 255868071 | service 393886711 | 5,61 m | sin_problema | cumple_referencia | alta |
| 96 | -757_62 | 6.27248, -75.61787 | footway 1185622067 | trunk 320096035 | 3,86 m | galibo_bajo | bajo_referencia | alta |
| 97 | -757_62 | 6.27363, -75.61447 | footway 931893780 | trunk 320096035 | 3,86 m | galibo_bajo | bajo_referencia | alta |
| 98 | -757_62 | 6.27616, -75.60469 | footway 607458936 | trunk 571827706 | 3,86 m | galibo_bajo | bajo_referencia | alta |
| 99 | -757_62 | 6.28278, -75.61424 | path 1588840361 | residential 388207462 | 2,10 m | error_de_datos | trazado_paralelo | alta |
| 100 | -757_62 | 6.28627, -75.61117 | service 1505926505 | service 1505926507 | 6,38 m | sin_problema | cobertura_suficiente | alta |
| 101 | -757_62 | 6.28627, -75.61117 | service 1505926505 | service 1505926507 | 6,38 m | sin_problema | cobertura_suficiente | alta |
| 102 | -757_62 | 6.28710, -75.61140 | service 1505668668 | service 1505668665 | 6,07 m | sin_problema | cobertura_suficiente | alta |
| 103 | -756_50 | 5.04658, -75.50530 | footway 1056716015 | trunk 1595625064 | 5,39 m | sin_problema | cumple_referencia | alta |
| 104 | -756_50 | 5.06798, -75.51109 | footway 158748886 | primary 960629344 | 4,81 m | sin_problema | cumple_referencia | alta |
| 105 | -756_50 | 5.06798, -75.51109 | footway 158748886 | primary 960629344 | 4,81 m | sin_problema | cumple_referencia | alta |
| 106 | -756_50 | 5.06988, -75.51967 | secondary 635091823 | primary 1587237011 | 4,53 m | sin_problema | cumple_referencia | alta |
| 107 | -756_50 | 5.06963, -75.51908 | primary 46695069 | residential 917397144 | 1,78 m | sin_problema | boveda_bajo_dem | media |
| 108 | -756_50 | 5.06935, -75.51260 | secondary 45742547 | primary 47059738 | 5,19 m | sin_problema | cumple_referencia | alta |
| 109 | -756_61 | 6.17599, -75.59735 | footway 1286930173 | trunk 43157781 | 5,75 m | sin_problema | cumple_referencia | alta |
| 110 | -756_61 | 6.19448, -75.58110 | footway 935657179 | residential 35273739 | 5,12 m | sin_problema | cumple_referencia | alta |
| 111 | -756_61 | 6.19450, -75.58112 | footway 935657179 | trunk 261246155 | 5,70 m | sin_problema | cumple_referencia | alta |
| 112 | -756_61 | 6.19448, -75.58110 | footway 935657179 | residential 35273739 | 5,12 m | sin_problema | cumple_referencia | alta |
| 113 | -756_61 | 6.19450, -75.58112 | footway 935657179 | trunk 261246155 | 5,70 m | sin_problema | cumple_referencia | alta |
| 114 | -756_61 | 6.19459, -75.58259 | footway 1020968997 | trunk 365917015 | 5,83 m | sin_problema | cumple_referencia | alta |
| 115 | -756_61 | 6.19474, -75.58111 | footway 1260732014 | trunk 30679130 | 6,35 m | sin_problema | cumple_referencia | alta |
| 116 | -756_61 | 6.15425, -75.53542 | footway 428572985 | primary 547529559 | 5,80 m | sin_problema | cumple_referencia | alta |
| 117 | -756_62 | 6.20744, -75.58598 | footway 971099738 | tertiary 571862046 | 3,18 m | galibo_bajo | bajo_referencia | alta |
| 118 | -756_62 | 6.20744, -75.58598 | footway 971099738 | tertiary 571862046 | 3,18 m | galibo_bajo | bajo_referencia | alta |
| 119 | -756_62 | 6.20733, -75.58572 | footway 971099738 | tertiary 971099736 | 3,85 m | galibo_bajo | bajo_referencia | alta |
| 120 | -756_62 | 6.20733, -75.58572 | footway 971099738 | tertiary 971099736 | 3,85 m | galibo_bajo | bajo_referencia | alta |
| 121 | -756_62 | 6.21138, -75.58408 | footway 571849871 | tertiary 571849810 | 4,70 m | sin_problema | cumple_referencia | alta |
| 122 | -756_62 | 6.22007, -75.58051 | footway 569350773 | residential 1016836534 | 3,78 m | galibo_bajo | bajo_referencia | alta |
| 123 | -756_62 | 6.22004, -75.58039 | footway 569350773 | tertiary 571496867 | 5,36 m | sin_problema | cumple_referencia | alta |
| 124 | -756_62 | 6.23471, -75.57022 | footway 442830235 | primary 30659295 | 4,64 m | sin_problema | cumple_referencia | alta |
| 125 | -756_62 | 6.23472, -75.57008 | footway 442830235 | primary 1297789225 | 3,11 m | galibo_bajo | bajo_referencia | alta |
| 126 | -756_62 | 6.23472, -75.57008 | footway 442830235 | primary 1297789225 | 3,11 m | galibo_bajo | bajo_referencia | alta |
| 127 | -756_62 | 6.23960, -75.58059 | footway 86579858 | primary 29586652 | 5,27 m | sin_problema | cumple_referencia | alta |
| 128 | -756_62 | 6.25533, -75.57926 | footway 1478576695 | secondary 30614009 | 5,54 m | sin_problema | cumple_referencia | alta |
| 129 | -756_62 | 6.26581, -75.57515 | footway 1132293972 | primary 32115124 | 4,82 m | sin_problema | cumple_referencia | alta |
| 130 | -756_62 | 6.26595, -75.57527 | steps 1474578692 | primary 32115124 | 5,79 m | sin_problema | cobertura_suficiente | alta |
| 131 | -756_62 | 6.27365, -75.59708 | footway 987767549 | trunk 572200058 | 3,14 m | galibo_bajo | bajo_referencia | alta |
| 132 | -756_62 | 6.27224, -75.59414 | trunk 178591263 | trunk 572200137 | 4,62 m | sin_problema | cumple_referencia | alta |
| 133 | -756_62 | 6.27418, -75.59829 | footway 571827704 | trunk 571827702 | 3,14 m | galibo_bajo | bajo_referencia | alta |
| 134 | -756_62 | 6.27957, -75.57201 | footway 280954001 | primary 910678897 | 0,10 m | galibo_bajo | bajo_referencia | alta |
| 135 | -756_62 | 6.27955, -75.57192 | footway 280954001 | primary 343211416 | 3,07 m | galibo_bajo | bajo_referencia | alta |
| 136 | -756_62 | 6.27955, -75.57192 | footway 280954001 | primary 343211416 | 3,07 m | galibo_bajo | bajo_referencia | alta |
| 137 | -756_62 | 6.27938, -75.57143 | footway 1470351817 | service 945300959 | 4,01 m | galibo_bajo | cobertura_insuficiente | media |
| 138 | -756_62 | 6.27948, -75.57140 | footway 1470351816 | service 945300959 | 4,10 m | galibo_bajo | cobertura_insuficiente | media |
| 139 | -756_62 | 6.28008, -75.57238 | footway 344098500 | secondary 578688106 | 4,61 m | sin_problema | cumple_referencia | alta |
| 140 | -756_62 | 6.28978, -75.56561 | footway 182779994 | trunk 807409654 | 3,25 m | galibo_bajo | bajo_referencia | alta |
| 141 | -756_62 | 6.29216, -75.56837 | footway 1469682876 | primary 1582941886 | 6,03 m | sin_problema | cumple_referencia | alta |
| 142 | -756_62 | 6.29216, -75.56837 | footway 1469682876 | primary 1582941886 | 6,03 m | sin_problema | cumple_referencia | alta |
| 143 | -756_62 | 6.29221, -75.56835 | residential 323293858 | primary 1582941886 | 6,03 m | sin_problema | cumple_referencia | alta |
| 144 | -756_62 | 6.29221, -75.56835 | residential 323293858 | primary 1582941886 | 6,03 m | sin_problema | cumple_referencia | alta |
| 145 | -756_62 | 6.29221, -75.56835 | residential 323293858 | primary 1582941886 | 6,03 m | sin_problema | cumple_referencia | alta |
| 146 | -756_62 | 6.29221, -75.56835 | residential 323293858 | primary 1582941886 | 6,03 m | sin_problema | cumple_referencia | alta |
| 147 | -756_62 | 6.29229, -75.56833 | footway 1020076959 | primary 1582941886 | 6,03 m | sin_problema | cumple_referencia | alta |
| 148 | -756_63 | 6.35137, -75.50728 | footway 182297234 | secondary 140465698 | 6,12 m | sin_problema | cumple_referencia | alta |
| 149 | -756_63 | 6.35137, -75.50728 | footway 182297234 | secondary 140465698 | 6,12 m | sin_problema | cumple_referencia | alta |
| 150 | -756_63 | 6.34447, -75.52985 | footway 315164672 | trunk 573773880 | 3,96 m | galibo_bajo | bajo_referencia | alta |
| 151 | -756_63 | 6.34950, -75.51697 | footway 315164673 | trunk 1583259589 | 5,69 m | sin_problema | cumple_referencia | alta |
| 152 | -756_63 | 6.34933, -75.51694 | footway 315164673 | trunk 573797729 | 4,58 m | sin_problema | cumple_referencia | alta |
| 153 | -756_63 | 6.31615, -75.55708 | footway 579388924 | primary 36806086 | 5,84 m | sin_problema | cumple_referencia | alta |
| 154 | -756_63 | 6.31615, -75.55699 | footway 579388924 | primary 559877430 | 4,13 m | galibo_bajo | bajo_referencia | alta |
| 155 | -756_63 | 6.32163, -75.55741 | footway 579388925 | primary 1528753734 | 3,62 m | galibo_bajo | bajo_referencia | alta |
| 156 | -756_63 | 6.32163, -75.55731 | footway 579388925 | primary 375277382 | 3,39 m | galibo_bajo | bajo_referencia | alta |
| 157 | -755_50 | 5.03130, -75.47727 | footway 1056726582 | trunk 1055164602 | 5,75 m | sin_problema | cumple_referencia | alta |
| 158 | -755_62 | 6.20789, -75.43792 | footway 605696892 | primary 1018819994 | 3,83 m | galibo_bajo | bajo_referencia | alta |
| 159 | -755_62 | 6.25287, -75.42935 | trunk 1018658768 | trunk 544008423 | 5,98 m | sin_problema | cumple_referencia | alta |
| 160 | -755_63 | 6.38206, -75.47499 | footway 182467899 | trunk 1587120568 | 5,25 m | sin_problema | cumple_referencia | alta |
| 161 | -755_63 | 6.30625, -75.45899 | trunk 1018395301 | unclassified 1088275033 | 5,88 m | sin_problema | cumple_referencia | alta |
| 162 | -755_63 | 6.30684, -75.45920 | footway 103746053 | trunk 550888815 | 5,88 m | sin_problema | cumple_referencia | alta |
| 163 | -755_103 | 10.38994, -75.49386 | footway 185562438 | primary 1298656600 | 5,15 m | sin_problema | cumple_referencia | alta |
| 164 | -755_103 | 10.33137, -75.40852 | footway 1025615460 | trunk 624798389 | 5,30 m | sin_problema | cobertura_suficiente | alta |
| 165 | -754_62 | 6.22472, -75.39266 | footway 103746062 | trunk 103746059 | 5,67 m | sin_problema | cumple_referencia | alta |
| 166 | -754_62 | 6.22472, -75.39266 | footway 103746062 | trunk 103746059 | 5,67 m | sin_problema | cumple_referencia | alta |
| 167 | -754_62 | 6.20180, -75.38242 | footway 571862787 | trunk 571862784 | 6,36 m | sin_problema | cumple_referencia | alta |
| 168 | -754_92 | 9.28632, -75.39389 | footway 199565584 | trunk 1024352858 | 5,16 m | sin_problema | cumple_referencia | alta |
| 169 | -754_92 | 9.28632, -75.39389 | footway 199565584 | trunk 1024352858 | 5,16 m | sin_problema | cumple_referencia | alta |
| 170 | -754_92 | 9.28638, -75.39395 | footway 199565584 | trunk 1024352857 | 3,83 m | galibo_bajo | bajo_referencia | alta |
| 171 | -754_102 | 10.25373, -75.34945 | footway 1023016886 | trunk 1024680457 | 3,87 m | galibo_bajo | bajo_referencia | alta |
| 172 | -753_44 | 4.44538, -75.23218 | footway 60446020 | primary 938583583 | 4,78 m | sin_problema | cumple_referencia | alta |
| 173 | -753_44 | 4.44548, -75.23214 | footway 60446020 | primary 1068485712 | 2,78 m | galibo_bajo | bajo_referencia | alta |
| 174 | -753_44 | 4.44548, -75.23214 | footway 60446020 | primary 1068485712 | 2,78 m | galibo_bajo | bajo_referencia | alta |
| 175 | -752_44 | 4.43764, -75.19539 | footway 530560107 | primary 375276840 | 4,67 m | sin_problema | cumple_referencia | alta |
| 176 | -752_62 | 6.22952, -75.17862 | footway 605395643 | secondary 605395648 | 4,22 m | galibo_bajo | bajo_referencia | alta |
| 177 | -752_83 | 8.31475, -75.14995 | footway 941601820 | residential 193818960 | 5,53 m | error_de_datos | trazado_paralelo | alta |
| 178 | -752_83 | 8.31475, -75.14986 | footway 941601820 | residential 193818960 | 5,63 m | error_de_datos | trazado_paralelo | alta |
| 179 | -752_97 | 9.70981, -75.11188 | footway 1024648215 | primary 1024991551 | 6,27 m | sin_problema | cumple_referencia | alta |
| 180 | -752_97 | 9.71994, -75.11432 | footway 1024370417 | primary 1025029495 | 4,13 m | galibo_bajo | bajo_referencia | alta |
| 181 | -752_97 | 9.71994, -75.11432 | footway 1024370417 | primary 1025029495 | 4,13 m | galibo_bajo | bajo_referencia | alta |
| 182 | -750_102 | 10.25501, -74.91848 | footway 1247485312 | trunk 323275899 | 4,55 m | sin_problema | cumple_referencia | alta |
| 183 | -749_42 | 4.29342, -74.80477 | footway 289959078 | primary 1055139755 | 4,93 m | sin_problema | cumple_referencia | alta |
| 184 | -749_42 | 4.29764, -74.80977 | residential 130652842 | residential 1055419287 | 4,76 m | sin_problema | cumple_referencia | alta |
| 185 | -749_107 | 10.70408, -74.84886 | unclassified 1581569530 | unclassified 87646710 | 0,88 m | error_de_datos | atajo_entre_nodos | alta |
| 186 | -749_107 | 10.70408, -74.84886 | unclassified 1581569530 | unclassified 87646710 | 0,88 m | error_de_datos | atajo_entre_nodos | alta |
| 187 | -748_42 | 4.25386, -74.74528 | footway 1055751580 | primary 472085494 | 6,13 m | sin_problema | cumple_referencia | alta |
| 188 | -748_43 | 4.39950, -74.73410 | footway 41672810 | primary 816991419 | 4,27 m | galibo_bajo | bajo_referencia | media |
| 189 | -748_43 | 4.39950, -74.73410 | footway 41672810 | primary 816991419 | 4,27 m | galibo_bajo | bajo_referencia | media |
| 190 | -748_107 | 10.78953, -74.75788 | footway 323321158 | primary 998800544 | 2,41 m | galibo_bajo | bajo_referencia | alta |
| 191 | -747_42 | 4.20526, -74.64361 | footway 1053461938 | secondary 71560777 | 4,71 m | sin_problema | cumple_referencia | alta |
| 192 | -747_42 | 4.20522, -74.64356 | footway 1053461938 | primary 631121746 | 5,43 m | sin_problema | cumple_referencia | alta |
| 193 | -747_42 | 4.20525, -74.64360 | footway 1053461938 | primary 72712154 | 4,61 m | sin_problema | cumple_referencia | alta |
| 194 | -747_42 | 4.20522, -74.64356 | footway 1053461938 | primary 631121746 | 5,43 m | sin_problema | cumple_referencia | alta |
| 195 | -747_42 | 4.20525, -74.64360 | footway 1053461938 | primary 72712154 | 4,61 m | sin_problema | cumple_referencia | alta |
| 196 | -747_54 | 5.46536, -74.65646 | tertiary 838403116 | residential 812948392 | 0,79 m | error_de_datos | nodo_comun_en_cruce | alta |
| 197 | -747_54 | 5.46536, -74.65646 | tertiary 838403116 | residential 812948392 | 0,79 m | error_de_datos | nodo_comun_en_cruce | alta |
| 198 | -747_54 | 5.46536, -74.65646 | tertiary 838403116 | residential 812948392 | 0,79 m | error_de_datos | nodo_comun_en_cruce | alta |
| 199 | -746_45 | 4.55145, -74.53653 | footway 955777232 | residential 819588132 | 5,18 m | sin_problema | cumple_referencia | alta |
| 200 | -746_45 | 4.55134, -74.53654 | footway 955777232 | primary 819585791 | 4,01 m | galibo_bajo | bajo_referencia | alta |
| 201 | -744_43 | 4.33337, -74.37025 | footway 509981907 | secondary 917792939 | 5,04 m | sin_problema | cumple_referencia | alta |
| 202 | -744_43 | 4.33329, -74.37021 | footway 509981907 | service 509981910 | 4,94 m | sin_problema | cumple_referencia | alta |
| 203 | -744_43 | 4.33330, -74.37021 | footway 509981907 | secondary 917792940 | 4,78 m | sin_problema | cumple_referencia | alta |
| 204 | -744_43 | 4.33329, -74.37021 | footway 509981907 | service 509981910 | 4,94 m | sin_problema | cumple_referencia | alta |
| 205 | -744_43 | 4.33351, -74.36984 | footway 1052870561 | secondary 917793036 | 4,78 m | sin_problema | cumple_referencia | alta |
| 206 | -744_43 | 4.39454, -74.39093 | footway 261676857 | trunk 1596679492 | 6,29 m | sin_problema | cumple_referencia | alta |
| 207 | -744_43 | 4.39454, -74.39093 | footway 261676857 | trunk 1596679492 | 6,29 m | sin_problema | cumple_referencia | alta |
| 208 | -744_43 | 4.32925, -74.38459 | footway 1054897306 | primary 1596670829 | 3,10 m | galibo_bajo | bajo_referencia | alta |
| 209 | -744_44 | 4.40759, -74.38663 | footway 1051900431 | trunk 936563702 | 4,64 m | sin_problema | cumple_referencia | alta |
| 210 | -744_44 | 4.44063, -74.38087 | footway 1052725240 | trunk 71497147 | 4,86 m | sin_problema | cumple_referencia | alta |
| 211 | -744_44 | 4.45423, -74.37949 | footway 1052722353 | trunk 906539776 | 4,87 m | sin_problema | cumple_referencia | alta |
| 212 | -744_45 | 4.51713, -74.35776 | footway 1052689505 | trunk 24913707 | 3,31 m | galibo_bajo | bajo_referencia | alta |
| 213 | -744_45 | 4.54437, -74.30178 | footway 261679791 | trunk 939808597 | 4,68 m | sin_problema | cumple_referencia | alta |
| 214 | -744_45 | 4.54437, -74.30178 | footway 261679791 | trunk 939808597 | 4,68 m | sin_problema | cumple_referencia | alta |
| 215 | -744_47 | 4.78771, -74.33394 | footway 66213063 | primary 395675093 | 2,86 m | galibo_bajo | bajo_referencia | alta |
| 216 | -744_47 | 4.78771, -74.33394 | footway 66213063 | primary 395675093 | 2,86 m | galibo_bajo | bajo_referencia | alta |
| 217 | -743_45 | 4.53917, -74.28190 | footway 242669749 | trunk 812933015 | 5,82 m | sin_problema | cumple_referencia | alta |
| 218 | -743_47 | 4.70779, -74.21800 | footway 527612435 | primary 1596607216 | 5,76 m | sin_problema | cumple_referencia | alta |
| 219 | -743_47 | 4.71582, -74.20533 | footway 1009705506 | primary 528547892 | 4,46 m | sin_problema | cumple_referencia | alta |
| 220 | -743_47 | 4.71577, -74.20527 | footway 1009705506 | primary 1229048277 | 6,05 m | sin_problema | cumple_referencia | alta |
| 221 | -743_111 | 11.19208, -74.22844 | footway 686922190 | tertiary 341216796 | 4,98 m | sin_problema | cumple_referencia | alta |
| 222 | -743_111 | 11.19202, -74.22837 | footway 686922190 | tertiary 1007541854 | 2,88 m | galibo_bajo | bajo_referencia | alta |
| 223 | -742_45 | 4.55288, -74.13669 | footway 591103858 | trunk 727186654 | 5,43 m | sin_problema | cumple_referencia | alta |
| 224 | -742_45 | 4.51167, -74.11501 | footway 758412811 | primary 1595529258 | 3,00 m | galibo_bajo | bajo_referencia | alta |
| 225 | -742_45 | 4.51167, -74.11501 | footway 758412811 | primary 1595529258 | 3,00 m | galibo_bajo | bajo_referencia | alta |
| 226 | -742_45 | 4.51166, -74.11506 | footway 758412811 | primary 1595529260 | 4,73 m | sin_problema | cumple_referencia | alta |
| 227 | -742_46 | 4.62946, -74.12476 | footway 38910560 | service 541393056 | 6,17 m | sin_problema | cumple_referencia | alta |
| 228 | -742_46 | 4.65863, -74.11593 | footway 1009987256 | residential 1596148722 | 4,11 m | galibo_bajo | bajo_referencia | alta |
| 229 | -742_46 | 4.65983, -74.11758 | footway 31115196 | trunk 983664942 | 5,75 m | sin_problema | cumple_referencia | alta |
| 230 | -742_46 | 4.65960, -74.11733 | footway 31115196 | trunk 1596000005 | 5,65 m | sin_problema | cumple_referencia | alta |
| 231 | -742_46 | 4.65960, -74.11733 | footway 31115196 | trunk 1596000005 | 5,65 m | sin_problema | cumple_referencia | alta |
| 232 | -742_46 | 4.67110, -74.10725 | footway 31115429 | trunk 1012171118 | 6,34 m | sin_problema | cumple_referencia | alta |
| 233 | -742_46 | 4.67110, -74.10725 | footway 31115429 | trunk 1012171118 | 6,34 m | sin_problema | cumple_referencia | alta |
| 234 | -742_46 | 4.67089, -74.10705 | footway 31115429 | trunk 1595998083 | 4,81 m | sin_problema | cumple_referencia | alta |
| 235 | -742_46 | 4.67089, -74.10705 | footway 31115429 | trunk 1595998083 | 4,81 m | sin_problema | cumple_referencia | alta |
| 236 | -742_46 | 4.67892, -74.10125 | footway 371272586 | trunk 1595995847 | 3,62 m | galibo_bajo | bajo_referencia | alta |
| 237 | -742_46 | 4.67892, -74.10125 | footway 371272586 | trunk 1595995847 | 3,62 m | galibo_bajo | bajo_referencia | alta |
| 238 | -742_46 | 4.67892, -74.10125 | footway 371272586 | trunk 1595995847 | 3,62 m | galibo_bajo | bajo_referencia | alta |
| 239 | -742_46 | 4.67892, -74.10125 | footway 371272586 | trunk 1595995847 | 3,62 m | galibo_bajo | bajo_referencia | alta |
| 240 | -742_46 | 4.67886, -74.10117 | footway 371272586 | trunk 1595995849 | 6,20 m | sin_problema | cumple_referencia | alta |
| 241 | -742_46 | 4.67871, -74.10097 | footway 371272586 | trunk 1595992771 | 3,75 m | galibo_bajo | bajo_referencia | alta |
| 242 | -742_46 | 4.67871, -74.10097 | footway 371272586 | trunk 1595992771 | 3,75 m | galibo_bajo | bajo_referencia | alta |
| 243 | -742_47 | 4.71159, -74.11405 | footway 224456674 | trunk 1164817447 | 6,12 m | sin_problema | cumple_referencia | alta |
| 244 | -742_47 | 4.70184, -74.10183 | cycleway 1526886818 | trunk 1178590741 | 5,80 m | sin_problema | cumple_referencia | alta |
| 245 | -742_47 | 4.70184, -74.10183 | cycleway 1526886818 | trunk 1178590741 | 5,80 m | sin_problema | cumple_referencia | alta |
| 246 | -742_47 | 4.70290, -74.10056 | footway 497904317 | trunk 1595452331 | 4,86 m | sin_problema | cumple_referencia | alta |
| 247 | -742_47 | 4.70406, -74.10005 | cycleway 1526886819 | trunk 918759732 | 2,64 m | error_de_datos | nodo_comun_en_cruce | alta |
| 248 | -742_47 | 4.70406, -74.10005 | cycleway 1526886819 | trunk 918759732 | 2,64 m | error_de_datos | nodo_comun_en_cruce | alta |
| 249 | -742_47 | 4.70406, -74.10005 | cycleway 1526886819 | trunk 918759732 | 2,64 m | error_de_datos | nodo_comun_en_cruce | alta |
| 250 | -742_47 | 4.70406, -74.10005 | cycleway 1526886819 | trunk 918759732 | 2,64 m | error_de_datos | nodo_comun_en_cruce | alta |
| 251 | -742_47 | 4.79522, -74.11463 | footway 528857050 | primary 275861564 | 3,36 m | galibo_bajo | bajo_referencia | alta |
| 252 | -741_44 | 4.44294, -74.04144 | footway 1262787704 | trunk 284464291 | 5,84 m | sin_problema | cumple_referencia | alta |
| 253 | -741_44 | 4.44296, -74.04144 | footway 1262787704 | tertiary 284481980 | 5,93 m | sin_problema | cumple_referencia | alta |
| 254 | -741_44 | 4.44294, -74.04144 | footway 1262787704 | trunk 284464291 | 5,84 m | sin_problema | cumple_referencia | alta |
| 255 | -741_44 | 4.45362, -74.04594 | footway 50619233 | trunk 1051390037 | 5,84 m | sin_problema | cumple_referencia | alta |
| 256 | -741_45 | 4.53216, -74.08628 | footway 867396713 | secondary 1157214887 | 3,35 m | galibo_bajo | bajo_referencia | alta |
| 257 | -741_45 | 4.53216, -74.08628 | footway 867396713 | secondary 1157214887 | 3,35 m | galibo_bajo | bajo_referencia | alta |
| 258 | -741_45 | 4.57817, -74.09805 | footway 816730464 | primary 734525200 | 4,69 m | sin_problema | cumple_referencia | alta |
| 259 | -741_45 | 4.57817, -74.09805 | footway 816730464 | primary 734525200 | 4,69 m | sin_problema | cumple_referencia | alta |
| 260 | -741_45 | 4.57817, -74.09805 | footway 816730464 | primary 734525200 | 4,69 m | sin_problema | cumple_referencia | alta |
| 261 | -741_45 | 4.57817, -74.09805 | footway 816730464 | primary 734525200 | 4,69 m | sin_problema | cumple_referencia | alta |
| 262 | -741_45 | 4.59244, -74.07194 | footway 763270784 | tertiary 88848862 | 5,81 m | sin_problema | cumple_referencia | alta |
| 263 | -741_45 | 4.59222, -74.07211 | footway 763270784 | tertiary 116755063 | 2,89 m | galibo_bajo | bajo_referencia | alta |
| 264 | -741_46 | 4.60142, -74.06173 | footway 61157879 | primary 1596122068 | 2,39 m | galibo_bajo | bajo_referencia | alta |
| 265 | -741_46 | 4.62865, -74.06513 | footway 68784079 | primary 1064111881 | -1,32 m | galibo_bajo | tunel_sobre_superficie | alta |
| 266 | -741_46 | 4.62905, -74.06467 | footway 443793852 | service 1059330740 | 3,71 m | galibo_bajo | bajo_referencia | alta |
| 267 | -741_46 | 4.64481, -74.05255 | footway 1012175879 | primary 681896219 | 2,00 m | galibo_bajo | bajo_referencia | alta |
| 268 | -741_46 | 4.66774, -74.06065 | footway 553938787 | trunk 1552154890 | 5,44 m | sin_problema | cumple_referencia | alta |
| 269 | -741_46 | 4.67897, -74.04116 | footway 1472213875 | residential 89526844 | 3,20 m | galibo_bajo | bajo_referencia | alta |
| 270 | -741_46 | 4.61228, -74.07074 | primary 88877864 | primary 1596117365 | 5,92 m | sin_problema | cumple_referencia | alta |
| 271 | -741_46 | 4.61215, -74.07063 | primary 834758698 | primary 1596117365 | 5,92 m | sin_problema | cumple_referencia | alta |
| 272 | -741_46 | 4.61215, -74.07063 | primary 834758698 | primary 1596117365 | 5,92 m | sin_problema | cumple_referencia | alta |
| 273 | -741_46 | 4.61226, -74.07072 | cycleway 978322181 | primary 1596117365 | 6,04 m | sin_problema | cumple_referencia | alta |
| 274 | -741_46 | 4.61269, -74.07035 | footway 75495060 | service 294376932 | 2,92 m | galibo_bajo | cobertura_insuficiente | media |
| 275 | -741_46 | 4.61266, -74.07030 | footway 75495060 | primary 88903125 | 5,47 m | sin_problema | cobertura_suficiente | alta |
| 276 | -741_46 | 4.61271, -74.07037 | footway 75495060 | service 508879573 | 2,98 m | galibo_bajo | cobertura_insuficiente | media |
| 277 | -741_46 | 4.61271, -74.07037 | footway 75495060 | service 508879573 | 2,98 m | galibo_bajo | cobertura_insuficiente | media |
| 278 | -741_46 | 4.65468, -74.07760 | footway 188696748 | service 531534437 | 5,65 m | sin_problema | cumple_referencia | alta |
| 279 | -741_46 | 4.65467, -74.07760 | footway 188696748 | service 531534437 | 5,66 m | sin_problema | cumple_referencia | alta |
| 280 | -741_46 | 4.65473, -74.07785 | footway 188696748 | trunk 541062106 | 5,77 m | sin_problema | cumple_referencia | alta |
| 281 | -741_46 | 4.65473, -74.07785 | footway 188696748 | trunk 541062106 | 5,77 m | sin_problema | cumple_referencia | alta |
| 282 | -741_46 | 4.68123, -74.08266 | footway 42719429 | primary 1167375674 | 5,33 m | sin_problema | cumple_referencia | alta |
| 283 | -741_46 | 4.68123, -74.08266 | footway 42719429 | primary 1167375674 | 5,33 m | sin_problema | cumple_referencia | alta |
| 284 | -741_47 | 4.72917, -74.02402 | footway 1014412731 | primary 1326223903 | 4,02 m | galibo_bajo | bajo_referencia | alta |
| 285 | -741_47 | 4.73519, -74.04877 | footway 1529948603 | trunk 1585578541 | 4,78 m | sin_problema | cumple_referencia | alta |
| 286 | -741_47 | 4.74686, -74.04682 | footway 467208127 | trunk 1585583777 | 5,65 m | sin_problema | cumple_referencia | alta |
| 287 | -741_47 | 4.73753, -74.02303 | footway 68748993 | primary 1326223887 | 6,01 m | sin_problema | cumple_referencia | alta |
| 288 | -741_47 | 4.73746, -74.02288 | footway 68748993 | primary 1202076195 | 3,32 m | galibo_bajo | bajo_referencia | alta |
| 289 | -741_48 | 4.84848, -74.07772 | footway 268643391 | primary 1010045640 | 5,24 m | sin_problema | cumple_referencia | alta |
| 290 | -741_49 | 4.93388, -74.01975 | footway 1010052838 | secondary 1597109482 | 4,55 m | sin_problema | cumple_referencia | alta |
| 291 | -741_49 | 4.93388, -74.01975 | footway 1010052838 | secondary 1597109482 | 4,55 m | sin_problema | cumple_referencia | alta |
| 292 | -741_50 | 5.05497, -74.05478 | footway 1589601814 | track 161573331 | 0,64 m | galibo_bajo | bajo_referencia | alta |
| 293 | -740_43 | 4.37348, -73.90011 | footway 1053951854 | trunk 677176668 | 3,16 m | galibo_bajo | bajo_referencia | alta |
| 294 | -740_47 | 4.71977, -73.96726 | footway 314051165 | primary 1049222403 | 3,63 m | galibo_bajo | bajo_referencia | alta |
| 295 | -740_47 | 4.71977, -73.96726 | footway 314051165 | primary 1049222403 | 3,63 m | galibo_bajo | bajo_referencia | alta |
| 296 | -740_47 | 4.71977, -73.96726 | footway 314051165 | primary 1049222403 | 3,63 m | galibo_bajo | bajo_referencia | alta |
| 297 | -740_47 | 4.71977, -73.96726 | footway 314051165 | primary 1049222403 | 3,63 m | galibo_bajo | bajo_referencia | alta |
| 298 | -740_49 | 4.96377, -73.91432 | footway 82352734 | secondary 47062841 | 3,56 m | galibo_bajo | bajo_referencia | alta |
| 299 | -740_49 | 4.96377, -73.91432 | footway 82352734 | secondary 47062841 | 3,56 m | galibo_bajo | bajo_referencia | alta |
| 300 | -739_43 | 4.33268, -73.87259 | footway 50619237 | trunk 505897290 | 4,80 m | sin_problema | cumple_referencia | alta |
| 301 | -739_43 | 4.33268, -73.87259 | footway 50619237 | trunk 505897290 | 4,80 m | sin_problema | cumple_referencia | alta |
| 302 | -739_43 | 4.33431, -73.87460 | trunk 505897304 | unclassified 279805930 | 2,46 m | galibo_bajo | bajo_referencia | alta |
| 303 | -739_70 | 7.06422, -73.85196 | footway 1043850011 | primary 1043850002 | 4,09 m | galibo_bajo | bajo_referencia | alta |
| 304 | -738_39 | 3.98136, -73.76677 | footway 1096019819 | primary 392823261 | 2,19 m | galibo_bajo | bajo_referencia | alta |
| 305 | -738_39 | 3.98136, -73.76670 | footway 1096019819 | primary 225171015 | 3,45 m | galibo_bajo | bajo_referencia | alta |
| 306 | -738_41 | 4.17758, -73.70674 | footway 882965621 | trunk 867892015 | 5,89 m | sin_problema | cumple_referencia | alta |
| 307 | -738_41 | 4.17758, -73.70674 | footway 882965621 | trunk 867892015 | 5,89 m | sin_problema | cumple_referencia | alta |
| 308 | -738_42 | 4.20230, -73.72713 | footway 1051870648 | trunk 292612909 | 6,38 m | sin_problema | cumple_referencia | alta |
| 309 | -737_41 | 4.13689, -73.62172 | footway 1053649653 | secondary 375277271 | 4,00 m | galibo_bajo | bajo_referencia | alta |
| 310 | -737_41 | 4.13691, -73.62183 | footway 1053649653 | secondary 98164154 | 3,09 m | galibo_bajo | bajo_referencia | alta |
| 311 | -737_41 | 4.13986, -73.65731 | trunk 867883135 | unclassified 105643471 | 5,12 m | sin_problema | cumple_referencia | alta |
| 312 | -737_41 | 4.13986, -73.65731 | trunk 867883135 | unclassified 105643471 | 5,12 m | sin_problema | cumple_referencia | alta |
| 313 | -737_41 | 4.13986, -73.65731 | trunk 867883135 | unclassified 105643471 | 5,12 m | sin_problema | cumple_referencia | alta |
| 314 | -737_41 | 4.13986, -73.65731 | trunk 867883135 | unclassified 105643471 | 5,12 m | sin_problema | cumple_referencia | alta |
| 315 | -737_41 | 4.13331, -73.63670 | footway 185095083 | trunk 1586605493 | 4,23 m | galibo_bajo | bajo_referencia | media |
| 316 | -737_41 | 4.13341, -73.63694 | footway 185095083 | trunk 185095074 | 3,49 m | galibo_bajo | bajo_referencia | alta |
| 317 | -737_41 | 4.14238, -73.66209 | residential 181446313 | trunk 867883138 | 5,50 m | sin_problema | cobertura_suficiente | alta |
| 318 | -737_41 | 4.15729, -73.65102 | footway 1053151522 | secondary 1053151519 | 5,29 m | sin_problema | cumple_referencia | alta |
| 319 | -737_41 | 4.15922, -73.64704 | footway 1053149910 | secondary 1053149907 | 2,64 m | galibo_bajo | bajo_referencia | alta |
| 320 | -737_51 | 5.14780, -73.68545 | footway 788931727 | trunk 816943267 | 5,83 m | sin_problema | cumple_referencia | alta |
| 321 | -734_55 | 5.54911, -73.35410 | footway 82157649 | primary 1595824521 | 4,38 m | galibo_bajo | bajo_referencia | media |
| 322 | -734_55 | 5.54911, -73.35410 | footway 82157649 | primary 1595824521 | 4,38 m | galibo_bajo | bajo_referencia | media |
| 323 | -734_55 | 5.54911, -73.35410 | footway 82157649 | primary 1595824521 | 4,38 m | galibo_bajo | bajo_referencia | media |
| 324 | -734_55 | 5.54911, -73.35410 | footway 82157649 | primary 1595824521 | 4,38 m | galibo_bajo | bajo_referencia | media |
| 325 | -734_55 | 5.55164, -73.35216 | footway 82157723 | primary 128653056 | 5,77 m | sin_problema | cumple_referencia | alta |
| 326 | -734_55 | 5.54076, -73.35645 | footway 532402714 | primary 913671672 | 2,30 m | galibo_bajo | bajo_referencia | alta |
| 327 | -734_55 | 5.54076, -73.35635 | footway 532402714 | primary 128656193 | 5,19 m | sin_problema | cumple_referencia | alta |
| 328 | -733_71 | 7.11139, -73.21566 | footway 1046905489 | trunk 1327566939 | 5,98 m | sin_problema | cumple_referencia | alta |
| 329 | -732_57 | 5.78013, -73.12505 | footway 82153165 | trunk 627858587 | 6,15 m | sin_problema | cumple_referencia | alta |
| 330 | -732_70 | 7.07187, -73.16393 | footway 429267689 | tertiary 1595630341 | 5,92 m | sin_problema | cumple_referencia | alta |
| 331 | -732_70 | 7.06957, -73.10331 | footway 745334783 | trunk 587944351 | 3,44 m | galibo_bajo | bajo_referencia | alta |
| 332 | -732_70 | 7.07185, -73.10562 | footway 91299242 | service 1089528580 | 3,45 m | galibo_bajo | bajo_referencia | alta |
| 333 | -732_70 | 7.07162, -73.10577 | footway 91299242 | trunk 587944351 | 3,44 m | galibo_bajo | bajo_referencia | alta |
| 334 | -732_70 | 7.07224, -73.10663 | trunk 574178584 | tertiary 403901190 | 5,28 m | sin_problema | cumple_referencia | alta |
| 335 | -732_70 | 7.07246, -73.10687 | trunk 574178584 | tertiary 97019417 | 5,61 m | sin_problema | cumple_referencia | alta |
| 336 | -732_70 | 7.08313, -73.10115 | footway 1046605623 | tertiary 809270673 | 4,56 m | sin_problema | cumple_referencia | alta |
| 337 | -732_70 | 7.08552, -73.11197 | footway 1410377192 | secondary 131321285 | 4,93 m | sin_problema | cumple_referencia | alta |
| 338 | -732_70 | 7.09185, -73.10562 | footway 1047205788 | secondary 271586124 | 4,72 m | sin_problema | cumple_referencia | alta |
| 339 | -732_70 | 7.08651, -73.10018 | footway 1046856583 | tertiary 46964757 | 2,65 m | galibo_bajo | bajo_referencia | alta |
| 340 | -732_70 | 7.08657, -73.10075 | footway 1047230473 | tertiary 46964709 | 2,65 m | galibo_bajo | bajo_referencia | alta |
| 341 | -732_70 | 7.08703, -73.10428 | footway 670316908 | tertiary 1460144020 | 5,26 m | sin_problema | cumple_referencia | alta |
| 342 | -732_70 | 7.09966, -73.10799 | footway 1089563450 | tertiary 209113791 | 5,93 m | sin_problema | cumple_referencia | alta |
| 343 | -732_70 | 7.09899, -73.12542 | footway 1050050396 | secondary 1425743488 | 6,33 m | sin_problema | cumple_referencia | alta |
| 344 | -732_70 | 7.08464, -73.14482 | footway 1049365387 | trunk 402896708 | 4,84 m | sin_problema | cumple_referencia | alta |
| 345 | -732_70 | 7.08429, -73.15378 | footway 1049127530 | trunk 402896707 | 4,62 m | sin_problema | cumple_referencia | alta |
| 346 | -732_70 | 7.08402, -73.15378 | footway 1049127530 | unclassified 98651493 | 6,35 m | sin_problema | cumple_referencia | alta |
| 347 | -732_70 | 7.08414, -73.17016 | footway 836200163 | trunk 99236054 | 6,36 m | sin_problema | cumple_referencia | alta |
| 348 | -732_70 | 7.08412, -73.17008 | footway 836200163 | trunk 98651434 | 4,69 m | sin_problema | cumple_referencia | alta |
| 349 | -732_70 | 7.08412, -73.17008 | footway 836200163 | trunk 98651434 | 4,69 m | sin_problema | cumple_referencia | alta |
| 350 | -732_71 | 7.11019, -73.12068 | footway 1387371625 | secondary 850103150 | 4,69 m | sin_problema | cumple_referencia | alta |
| 351 | -732_71 | 7.11022, -73.12062 | footway 1387371625 | secondary 65370494 | 5,86 m | sin_problema | cumple_referencia | alta |
| 352 | -732_71 | 7.11555, -73.13084 | footway 1051325594 | secondary 670032901 | 5,40 m | sin_problema | cumple_referencia | alta |
| 353 | -732_71 | 7.11555, -73.13084 | footway 1051325594 | secondary 670032901 | 5,40 m | sin_problema | cumple_referencia | alta |
| 354 | -732_71 | 7.11728, -73.12624 | steps 1327090453 | residential 1506893225 | 1,70 m | galibo_bajo | bajo_referencia | alta |
| 355 | -732_71 | 7.11733, -73.12606 | steps 1382880732 | residential 26227210 | 2,06 m | galibo_bajo | bajo_referencia | alta |
| 356 | -732_71 | 7.11850, -73.12682 | steps 1382663797 | pedestrian 1382663794 | 5,20 m | sin_problema | cumple_referencia | alta |
| 357 | -732_71 | 7.11850, -73.12682 | steps 1382663797 | pedestrian 1382663794 | 5,20 m | sin_problema | cumple_referencia | alta |
| 358 | -732_71 | 7.11850, -73.12682 | steps 1382663797 | pedestrian 1382663794 | 5,20 m | sin_problema | cumple_referencia | alta |
| 359 | -732_71 | 7.11850, -73.12682 | steps 1382663797 | pedestrian 1382663794 | 5,20 m | sin_problema | cumple_referencia | alta |
| 360 | -732_71 | 7.13384, -73.10550 | footway 1046597828 | residential 70285947 | 5,10 m | sin_problema | cumple_referencia | alta |
| 361 | -732_71 | 7.13385, -73.10547 | footway 1046597828 | trunk 180373426 | 4,96 m | sin_problema | cumple_referencia | alta |
| 362 | -732_71 | 7.13429, -73.11149 | footway 1050313092 | residential 1474591742 | 4,96 m | sin_problema | cumple_referencia | alta |
| 363 | -732_71 | 7.14508, -73.13220 | footway 1046353133 | primary 1381433361 | 3,27 m | galibo_bajo | bajo_referencia | alta |
| 364 | -732_71 | 7.15397, -73.13348 | footway 272967584 | primary 541933610 | 3,27 m | galibo_bajo | bajo_referencia | alta |
| 365 | -732_71 | 7.15523, -73.13424 | footway 1046233102 | primary 541933610 | 3,27 m | galibo_bajo | bajo_referencia | alta |
| 366 | -732_71 | 7.15523, -73.13424 | footway 1046233102 | primary 541933610 | 3,27 m | galibo_bajo | bajo_referencia | alta |
| 367 | -731_58 | 5.80930, -73.01800 | footway 743680689 | trunk 439527898 | 6,18 m | sin_problema | cumple_referencia | alta |
| 368 | -731_58 | 5.80930, -73.01800 | footway 743680689 | trunk 439527898 | 6,18 m | sin_problema | cumple_referencia | alta |
| 369 | -731_58 | 5.81777, -73.03445 | pedestrian 745521988 | secondary 441842632 | 1,82 m | galibo_bajo | bajo_referencia | alta |
| 370 | -731_58 | 5.81789, -73.03438 | pedestrian 745521988 | secondary 42500683 | 0,82 m | galibo_bajo | bajo_referencia | alta |
| 371 | -731_58 | 5.81785, -73.03441 | pedestrian 745521988 | residential 1263590546 | 1,38 m | galibo_bajo | bajo_referencia | alta |
| 372 | -731_58 | 5.82893, -73.02496 | footway 156467519 | trunk 938788185 | 5,72 m | sin_problema | cumple_referencia | alta |
| 373 | -731_58 | 5.83302, -73.03676 | footway 341917218 | secondary 441839864 | 2,92 m | galibo_bajo | bajo_referencia | alta |
| 374 | -731_58 | 5.83313, -73.03678 | footway 129677792 | secondary 438700889 | 4,50 m | sin_problema | cumple_referencia | alta |
| 375 | -731_67 | 6.79002, -73.00292 | footway 1597585152 | service 967993400 | 4,74 m | sin_problema | boveda_bajo_dem | media |
| 376 | -731_68 | 6.85360, -73.06589 | footway 1379384231 | service 812981890 | 4,43 m | galibo_bajo | bajo_referencia | media |
| 377 | -731_68 | 6.85360, -73.06589 | footway 1379384231 | service 812981890 | 4,43 m | galibo_bajo | bajo_referencia | media |
| 378 | -731_69 | 6.99397, -73.04783 | footway 91299259 | trunk 1046369317 | 4,56 m | sin_problema | cumple_referencia | alta |
| 379 | -731_69 | 6.99594, -73.04951 | footway 91299234 | trunk 558683061 | 6,11 m | sin_problema | cumple_referencia | alta |
| 380 | -731_69 | 6.99588, -73.04957 | footway 91299234 | trunk 1043514351 | 4,97 m | sin_problema | cumple_referencia | alta |
| 381 | -731_69 | 6.99251, -73.04670 | footway 1043523763 | trunk 1043829466 | 5,49 m | sin_problema | cumple_referencia | alta |
| 382 | -731_70 | 7.02280, -73.06271 | footway 1046373379 | trunk 1595522842 | 4,08 m | galibo_bajo | bajo_referencia | alta |
| 383 | -731_70 | 7.02280, -73.06271 | footway 1046373379 | trunk 1595522842 | 4,08 m | galibo_bajo | bajo_referencia | alta |
| 384 | -731_70 | 7.03792, -73.07336 | footway 1047230531 | trunk 1595622371 | 6,05 m | sin_problema | cumple_referencia | alta |
| 385 | -731_70 | 7.05820, -73.08784 | footway 628131047 | trunk 1047302995 | 2,91 m | galibo_bajo | bajo_referencia | alta |
| 386 | -731_70 | 7.06074, -73.09148 | footway 1036118581 | trunk 1303531007 | 4,17 m | galibo_bajo | bajo_referencia | alta |
| 387 | -731_70 | 7.06075, -73.09143 | footway 1036118581 | trunk 87507433 | 3,77 m | galibo_bajo | bajo_referencia | alta |
| 388 | -731_70 | 7.06604, -73.09886 | footway 628932965 | trunk 95834201 | 5,23 m | sin_problema | cumple_referencia | alta |
| 389 | -731_70 | 7.06604, -73.09886 | footway 628932965 | trunk 95834201 | 5,23 m | sin_problema | cumple_referencia | alta |
| 390 | -731_70 | 7.06604, -73.09886 | footway 628932965 | trunk 95834201 | 5,23 m | sin_problema | cumple_referencia | alta |
| 391 | -731_70 | 7.06604, -73.09886 | footway 628932965 | trunk 95834201 | 5,23 m | sin_problema | cumple_referencia | alta |
| 392 | -731_70 | 7.06944, -73.09778 | footway 1505296627 | secondary 96097378 | 6,15 m | sin_problema | cumple_referencia | alta |
| 393 | -731_71 | 7.11714, -73.07416 | footway 1046548197 | trunk 1046872056 | 6,24 m | sin_problema | cumple_referencia | alta |
| 394 | -727_73 | 7.37910, -72.63115 | footway 1043467147 | trunk 1043467137 | 6,33 m | sin_problema | cumple_referencia | alta |
| 395 | -727_73 | 7.37910, -72.63115 | footway 1043467147 | trunk 1043467137 | 6,33 m | sin_problema | cumple_referencia | alta |
| 396 | -727_75 | 7.56509, -72.63374 | footway 1046954873 | trunk 810571027 | 3,26 m | galibo_bajo | bajo_referencia | alta |
| 397 | -726_62 | 6.23569, -72.53446 | tertiary 1042072288 | track 744992318 | 0,87 m | galibo_bajo | bajo_referencia | alta |
| 398 | -726_78 | 7.82040, -72.51445 | footway 1046948737 | trunk 1045542998 | 5,87 m | sin_problema | cumple_referencia | alta |
| 399 | -726_78 | 7.81416, -72.51645 | footway 1046631604 | trunk 1046641872 | 2,87 m | galibo_bajo | bajo_referencia | alta |
| 400 | -726_78 | 7.81415, -72.51638 | footway 1046631604 | trunk 1046641874 | 1,68 m | galibo_bajo | bajo_referencia | alta |
| 401 | -726_78 | 7.81415, -72.51638 | footway 1046631604 | trunk 1046641874 | 1,68 m | galibo_bajo | bajo_referencia | alta |
| 402 | -726_79 | 7.90851, -72.52127 | footway 1042984404 | primary 1046934943 | 5,51 m | sin_problema | cumple_referencia | alta |
| 403 | -726_79 | 7.90843, -72.52128 | footway 1042984404 | primary 1046934944 | 3,47 m | galibo_bajo | bajo_referencia | alta |
| 404 | -725_78 | 7.85682, -72.47701 | footway 166776552 | trunk 1049338877 | 3,40 m | galibo_bajo | bajo_referencia | alta |
| 405 | -725_78 | 7.85682, -72.47701 | footway 166776552 | trunk 1049338877 | 3,40 m | galibo_bajo | bajo_referencia | alta |
| 406 | -725_78 | 7.85689, -72.47691 | footway 166776552 | trunk 1049437195 | 5,81 m | sin_problema | cumple_referencia | alta |
| 407 | -725_78 | 7.85689, -72.47691 | footway 166776552 | trunk 1049437195 | 5,81 m | sin_problema | cumple_referencia | alta |
| 408 | -725_78 | 7.88377, -72.48577 | footway 1049446774 | secondary 1049446771 | 3,45 m | galibo_bajo | bajo_referencia | alta |
| 409 | -725_78 | 7.89787, -72.48545 | footway 1050332921 | primary 69201199 | 3,67 m | galibo_bajo | cobertura_insuficiente | media |
| 410 | -725_78 | 7.89792, -72.48496 | footway 1051070245 | primary 1050372508 | 3,44 m | galibo_bajo | cobertura_insuficiente | media |
| 411 | -725_78 | 7.89808, -72.48520 | footway 1050332918 | primary 628633377 | 5,98 m | sin_problema | cumple_referencia | alta |
| 412 | -725_78 | 7.89808, -72.48527 | footway 1050332918 | primary 628633374 | 6,16 m | sin_problema | cumple_referencia | alta |
| 413 | -725_78 | 7.89832, -72.48501 | footway 1050332922 | primary 1050332920 | 5,76 m | sin_problema | cobertura_suficiente | alta |
| 414 | -725_78 | 7.89832, -72.48501 | footway 1050332922 | primary 1050332920 | 5,76 m | sin_problema | cobertura_suficiente | alta |
| 415 | -725_79 | 7.90923, -72.48701 | footway 1046610372 | primary 1592407362 | 6,38 m | sin_problema | cumple_referencia | alta |
