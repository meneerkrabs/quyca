# De fotos de calle a fachadas: ensayo nacional (#282)

El primer ensayo automático no se distribuye. Desde la tercera prueba hay una capa separada de 60 lecturas por tesela en `data/fachadas/`. El primer lote de La Candelaria ya está integrado; véase el balance al final.

## Inventario y límites

El 1 de enero de 2027 se comprobaron las sumas de los índices y de las teselas con edificios de mapa/v2026-12-30 y edificios/v1. Son 3.566.315 + 7.648.193 = **11.214.508 huellas** del juego, no inmuebles catastrales únicos. El centro de la caja de cada anillo exterior determina su celda z14. Hay **88.326** celdas ocupadas. El departamento es el más próximo al centro de la celda según [geoBoundaries, Colombia ADM1 simplificado](https://github.com/wmgeolab/geoBoundaries/tree/main/releaseData/gbOpen/COL/ADM1), no una asignación predial.

Se consultaron 296 celdas (290 vectoriales y seis contrastes puntuales por caja), con 1.000.765 huellas y 3.886.933 posiciones de imagen. 313.069 centros tienen alguna posición a 30 m o menos en la misma celda. Es un mínimo de proximidad, no visibilidad. Faltan vecinos en los bordes y no se descuenta la antigüedad ni la orientación. En el CSV una consulta vacía es cero y una pendiente no tiene cifra. No extrapolar directamente el porcentaje de las celdas consultadas: incluyen cinco centros urbanos elegidos a propósito.

Muestra independiente del resultado: 300 sorteos con reposición, semilla 282, probabilidad proporcional al número de huellas, 286 celdas distintas. Promediar la fracción cubierta por sorteo, incluidas las repeticiones. Estimación de proximidad intracelda: **14,42 % ± 2,45 puntos** (1,96 errores estándar, unos 1,62 millones); un 4,27 % adicional quedó sin resolver junto al borde. No hay censo nacional de fotos. No se midió la cobertura adicional de Panoramax ni de Commons.

[Mapillary API v4](https://www.mapillary.com/developer/api-documentation): 50.000 teselas al día. Se reservaron 293 intentos, incluidos fallos. La cuota local de 25.000 por ventana de 24 h no cuenta otras herramientas. Se necesita un mínimo de cuatro ventanas con ese tope. La cabecera OAuth devolvió 403 en el servidor de teselas, no en Graph. Los datos vectoriales iniciales proceden de la modalidad documentada con parámetro, anterior a la condición de no poner la clave en ninguna URL. El código actual solo usa cabecera. **La continuación vectorial está bloqueada** hasta que el servidor acepte esa modalidad. No sustituir un barrido nacional por búsquedas Graph. Un recorte de contraste saturado se rechaza.

## Cruce

En un radio de 550 m de los centros piloto se cruzaron panoramas con aristas de al menos 3 m, distancias de 2 a 30 m, incidencia de hasta 60° y rayo libre hasta el punto medio. La confianza es coseno de incidencia por (1 - distancia/50); no es una probabilidad calibrada. El selector admite cámara dirigida con tolerancia de 32°, pero esta corrida solo tomó panoramas. Exclusión previa a la lectura mediante cajas OSM de instalaciones militares y prisiones más 100 m. No garantiza detectar sitios omitidos por OSM. No registrar personas, placas, teléfonos, logotipos ni murales. Conservar únicamente metadatos y rasgos; separar los derivados de Mapillary bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

| Zona | Enlaces candidatos, no edificios únicos |
|---|---:|
| Bogotá, La Candelaria | 4.450 |
| Medellín, centro | 544 |
| Bucaramanga | 7.070 |
| Villa de Leyva | 3.582 |
| Cartagena | 1.528 |

[Carrera 3](FACHADAS.md): frente de mayor puntuación del lado conocido de cada foto, 14 correctos, 4 equivocados y 4 sin candidato de 22. Se evalúa la huella, no su subdivisión. Dos rellenos no existen en el inventario. La búsqueda no salva límites de tesela, vegetación, vehículos ni deriva de GPS. Las cajas de exclusión no convierten el inventario agregado de proximidad en un inventario de inmuebles aptos.

## Lectura y cola ciega

[Qwen3-VL-2B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct), Apache 2.0, [GGUF Q8_0](https://huggingface.co/ggml-org/Qwen3-VL-2B-Instruct-GGUF), llama-server local, tres hilos, un turno. RSS observado hasta 3.520.768 KiB. Media de 1,932 s por inferencia, sin descarga. Se proyectaron vistas de 448 × 384 del panorama de 2.048 px. Se revisaron visualmente 40 vistas de otras huellas. Es una evaluación de la fachada central aparente, no una certificación de parcela. Hay vistas repetidas de la misma escena y oclusiones. Se excluye por campo lo no observable.

| Campo | Carrera 3 | Bucaramanga |
|---|---:|---:|
| Pisos visibles | 13/22 | 16/32 |
| Familia de color | 19/22 | 26/38 |
| Número de huecos | 1/22 | 9/32 |
| Filas, posición y tipo exactos | 0/22 | 0/32 |
| Balcón | 21/22 | 33/35 |
| Remate | 4/22 | 25/29 |

La salida cruda nunca coincidió en número de pisos y filas. En 61 de 62 casos predijo una puerta seguida de filas ciegas. Los balcones son infrecuentes: solo detectó uno de los dos del control. En Bucaramanga pronosticó siempre techo plano. El generador experimental recorta o rellena filas con paños ciegos y las marca estimadas. No usar esa normalización para ocultar fallos del lector ni como aprobación de nivel B.

El lote privado contiene las 22 referencias y 38 vistas adicionales, sin respuestas. `centro_x` es fracción horizontal del panorama, `acimut` y `campo_horizontal` son grados, `fecha` son milisegundos UTC. El encuadre puede ser impreciso, en especial en Bogotá. Las URL caducan; regenerarlas localmente, nunca publicarlas. Entregar al lector solo el lote y el contrato siguiente, no el control ni este informe.

Una línea JSON por respuesta: `{"id":24,"lector":"nombre","version":"1","campos":{"pisos":2,"color":"gris","vanos":"pv/vv","balcon":false,"techo":"plano"}}` (ejemplo de formato, no etiqueta). Pisos 1 a 6, colores blanco, gris, amarillo, azul, verde, rojo, naranja, marron o rosa. Huecos de abajo arriba, por fila de izquierda a derecha, p puerta, v ventana, - ciego. Cubierta plano, teja o fronton. Omitir el registro si no se puede decidir. `medir.py` valida, rechaza duplicados, informa pendientes y genera `.validadas.json` sin URL. Usar un archivo por lector y versión. No hay resultados de Esteban en esta corrida.

## Repetición local

En un entorno Python aparte: numpy, scipy, pillow, shapely, osmium, mapbox-vector-tile y requests. `R` es un directorio privado con `departamentos.json` de geoBoundaries. `MAPA` y `EXTRA` contienen los índices y teselas, `PBF` es el extracto OSM de Colombia. Ejecutar desde la raíz. No llevar los archivos temporales a la instalación pública.

```sh
D=scripts/fachadas
node $D/huellas.mjs "$MAPA" "$EXTRA" "$R/huellas"
node $D/huellas.mjs "$MAPA" "$EXTRA" "$R/huellas" -741_45 -756_62 -732_71 -736_56 -756_104
node $D/control.mjs "$R"/huellas/-741_45.0.*.json > "$R/control.json"
python $D/cobertura.py "$R" preparar
python $D/cobertura.py "$R" v1 pilotos
python $D/cobertura.py "$R" v1 muestra
python $D/excluir.py "$PBF" "$R"
python $D/vincular.py "$R"
python $D/lote.py "$R"
python $D/medir.py "$R" "$R/respuestas.jsonl"
# Alternativa local: llama-server en 127.0.0.1:18972, contexto 2048, -np 1 y --log-disable.
python $D/lector.py "$R" 62
python $D/medir.py "$R"
node $D/generar.mjs "$R" -732_71 "$R/lecturas.json"
python $D/escala.py "$R"
python $D/prueba.py
npm run build
node $D/comparar.mjs "$R"
```

Repetir con la misma revisión omite las celdas terminadas; indicar revisión nueva y claves `x_y` para renovar solo las cambiadas. No se detectan cambios remotos automáticamente. Reservar un directorio nuevo si cambian los índices de huellas. Salidas: `mapa.png`, `tabla.csv`, `cobertura.csv`, por tesela `.enlaces.json`, `.estilo.json` y fichas. `src/bogota/ficha.js` valida la versión 1, la procedencia (visto, registro, estimado) y el ajuste de la arista tras el retiro. A revisada precede a B automática y C estimada. La elección de estilo por semilla conserva correlaciones de una muestra; en el piloto no había todavía una muestra aprobada para aplicar a casas sin foto.

## Coste y decisión

Calle 34 junto al Pasaje La Triada, Bucaramanga. [Panorama 120091943698361 de innerpace360](https://www.mapillary.com/app/?pKey=120091943698361), CC BY-SA 4.0. Solo en prueba con `?test&fachadas=-732_71`, la capa se carga al abrir la tesela y se reduce el detalle a distancia. El jugador no descarga fotos. Las 40 fichas experimentales ocupan 31.137 bytes JSON antes de compresión. No confundir la prueba con la reconstrucción completa de una calle.

Escenario de un frente por centro cercano, sin reintentos: 1,26 GB de fichas por proporción y 343 GB de descargas de imagen (media observada 211.902 bytes en 12 panoramas). Celdas: estimación de 1,64 GB de vectores descomprimidos, no tráfico HTTP. 36,2 días de inferencia local continua; a 420 por hora serían 160,4 días de Esteban sin interrupciones. Este ritmo es una referencia externa de diez fotos, no un compromiso ni una prueba de exactitud. No incluye revisión, esperas, múltiples vistas ni correcciones. El inventario de centros ocupa 179.432.128 bytes binarios. Primero resolver el transporte, las exclusiones y los bordes. Después comparar lectores a ciegas, revisar enlaces y huecos en calles contiguas y solo entonces ampliar por barrio. No escalar la lectura actual.

## Contraste ciego y resolución

En el primer lote, `medir.py` verificó 58 respuestas de Esteban y dos ausencias. Sumando ambos grupos: pisos 44/54, color 39/58, cantidad 16/54, filas y tipo 8/54, balcón 55/57, techo 37/51. Comparar con cautela: son coincidencias con una interpretación, no con un levantamiento. Al mirar los originales antes de comparar respuestas se encontraron tres desacuerdos de referencia claros en las mismas fotos: en 25 se incluyó la casa vecina (`pp/vv` en vez de `p/v`); en 32 se interpretó una vitrina como puerta (`p/v` en vez de `v/v`); en 40 la vista ancha apuntaba a otro cuerpo (`p/-/-` en vez de `vp`). Las tres lecturas de Esteban coincidían con la revisión. En 61 el centro cae en un elemento publicitario y en 50 en un espacio abierto. No se modificó retrospectivamente el primer control. La segunda muestra no corrige la tasa de error del conjunto nacional.

Una fachada de 29° ocupa unos 165 píxeles a 2.048 y 464 a 5.760. En los 38 casos de Bucaramanga del primer lote, mediana de 39,75° y 12 por debajo de 30°. Pero también importa la dirección, la estabilidad del horizonte y la definición de hueco. Se descartó una serie de Cartagena por inclinaciones severas. Se excluyeron encuadres sin sujeto claro y se marcaron campos cortados como desconocidos. Una vitrina continua cuenta una vez, también una puerta doble. El control de una vista central no prueba el identificador de la parcela.

El segundo lote reúne 44 fotos y edificios distintos: 6 revisiones de Bucaramanga y 38 casos nuevos (18 de Villa de Leyva y 20 de Bogotá fuera del control). Se compararon hasta tres candidatos por arista con distancia, incidencia, visibilidad del punto medio, calidad de la fuente y varianza del laplaciano en el recorte. En 12 solo había una opción. Las oclusiones parciales siguen siendo posibles. Se verificó la dimensión del original sin credenciales en el enlace. Control fijado antes de inferir: SHA-256 `613bfcd2ff22bd2101f040bef6721f7db9ded88eb69ad4e3505304981d82f22d` de `referencia-2.json`. El control es independiente del lote privado; no enviarlo al lector. No se conserva la imagen después de revisar.

Mismo modelo y consigna v2 en ambas pasadas, misma proyección cuadrada a 640 px. Se comparó el original con una reducción Lanczos a 2.048 de ese mismo panorama, no con otra captura. El segundo contrato permite `null` en cada campo de la respuesta; la ficha de juego sigue exigiendo datos completos. La vista usa `centro_x`, `campo_vista` y `horizonte_y`. Ocho fachadas superan los 109° disponibles. `segundo.py` separa aciertos, respuestas no nulas y referencias observables. No comparar los porcentajes entre lotes como si lo único que cambiara fuese el tamaño.

| Qwen v2 | Original | Reducido | Original, solo nuevas |
|---|---:|---:|---:|
| Pisos | 27/44 | 27/44 | 23/38 |
| Color | 41/44 | 39/44 | 35/38 |
| Cantidad | 1/31 | 1/31 | 1/26 |
| Filas y tipo | 0/31 | 0/31 | 0/26 |
| Balcón | 44 abstenciones | 44 abstenciones | 38 abstenciones |
| Techo | 8/36 | 8/36 | 6/34 |

Las cadenas de vanos fueron idénticas entre resoluciones en los 44 casos. Las 44 respuestas locales de cada pasada incumplieron la coherencia entre filas y pisos. Se muestran coincidencias por campo para diagnosticar, no fichas aprovechables. El formato restringido puede estar induciendo repetición. No se ha aislado ese efecto. La resolución por sí sola no solucionó las aperturas para este lector. El resultado externo y su revisión se detallan a continuación.

```sh
python $D/originales.py "$R"
# Revisar los recortes en memoria. En revision-2.txt, una fila por vista elegida:
# id pisos color vanos balcon(0/1) techo; ? si no se observa.
python $D/ciego.py "$R"
python $D/segundo.py "$R" original
python $D/segundo.py "$R" 2048
python $D/segundo.py "$R" "$R/local-original.json"
python $D/segundo.py "$R" "$R/respuesta-esteban-2.jsonl"
```

El lector externo devuelve JSONL igual que en el primer contrato, con `version` de tipo cadena. Las vistas con `null` no se imputan. Para renovar enlaces caducados, retirar la caché privada `seleccion-2.json` y verificar las correspondencias y el control antes de reutilizar el lote. No guardar las URL en Git.

### Auditoría del lote 2

Se compararon las 15 cadenas distintas no nulas con el recorte original y bandas de 120° y 180° del mismo panorama. Una abstención adicional queda en el denominador. Se puntúa **la vista entregada**, no el edificio completo. El diagnóstico dominante es una hipótesis visual: no hay registro de la proyección que usó el lector. «Vecino» incluye locales contiguos; «lector» significa que la ampliación no explica la respuesta, no que se conozca su causa.

| Id | Causa probable | Evidencia |
|---|---|---|
| 327 | lector | Cuatro entradas y tres ventanas entre molduras. El tramo rojo continúa, pero ni el paño ampliado justifica seis ventanas altas. |
| 235 | vecino | Tras el portón verde y la puerta de madera cambian alero y altura; siguen otros accesos blancos. |
| 302 | recorte | La ventana izquierda apenas asoma. La banda muestra ventana, puerta y ventana bajo la misma cornisa. |
| 25 | vecino | El segundo local tiene su propio balcón y letrero a la izquierda del comercio central. |
| 328 | recorte | La pared blanca con carpintería verde sigue por la izquierda; la ampliación explica más ventanas, no confirma los dos extremos. |
| 246 | lector | La abertura izquierda bajo el balcón es un local abierto con exhibidor, no se aprecia antepecho fijo. Clasificación menos segura por el coche. |
| 233 | vecino | Se suman el frente del balcón verde y los locales bajos de la derecha al eje sin balcón. |
| 306 | recorte | En la banda aparecen los dos extremos del muro amarillo, con cuatro huecos altos y tres bajos. |
| 324 | recorte | La puerta arqueada derecha está fuera del cuadro, antes del cambio a pared blanca. |
| 202 | referencia | La puerta gris izquierda pertenece al tramo bajo anterior. Bajo la cubierta de esquina se ven ventana, entrada, ventana y acceso derecho. Cambiar `pvpv` a `vpvp`. |
| 226 | vecino | El eje de la puerta de madera y su balcón se distingue de la tienda retranqueada con ventana a la derecha. |
| 220 | recorte | A la izquierda se pierde un vano grande y a la derecha queda cortado el portón. No se confirma todo el patrón propuesto. |
| 225 | recorte | Se ve una cuarta ventana en el extremo izquierdo del mismo muro de piedra y cal. |
| 301 | recorte | La tercera ventana turquesa queda a la izquierda del borde. |
| 309 | recorte | Continúa el paño rojo hacia la izquierda con más huecos en ambas plantas. |

Balance: ocho recortes, cuatro vecinos, dos lecturas y una corrección. No se sustituyó el control original. `referencia-2.1.json` (SHA-256 `d3d8d4e1eb7d4d2abfbb4a37698e0f049a11eb713c50d907370bfa8bbbb0e9d4`) solo cambia 202. Con `python $D/segundo.py "$R" "$R/respuesta-esteban-2.jsonl" 2.1`: 44 válidas, pisos 43/44, color 41/44, balcón 42/44, techo 30/36, cantidad 17/31 (21/31 con ±1), posición y tipo 16/31 frente a 15/31. Cantidades exactas por planta 17/31 y 6/14, con ±1 son 25/31 y 8/14. En conjunto 23/45 y 33/45. Se alinea desde abajo; una fila ausente no equivale a cero y los pisos sobrantes penalizan en la cadena estricta.

### Lote 3: un único encuadre para ambos lectores

`tercero.py` recupera los dos vértices de la arista en el anillo original. Sitúa la cámara en `computed_geometry`, construye una cuadrícula métrica paralela al muro y transforma cada rayo de este, norte y altura a cámara con el vector de Rodrigues `computed_rotation`. Así se incluyen cabeceo y alabeo sin volver a sumar la brújula. Se descartan vistas rasantes o sin pose; no se inventa una inclinación. El margen a cada lado mide el 8 % del frente. Las dos líneas cian de 2 px delimitan el segmento, no toda la manzana ni necesariamente un predio. Puede quedar inclinación residual por errores de pose, de huella o de unión del panorama.

Filtro visual, no estimación de cobertura: rechazar cruces de calle, contornos incompatibles con la fachada visible y oclusiones graves. `no-aptas-3.json` bloquea por defecto lo no elegido, incluidas vistas no validadas. Se excluyeron fotos y huellas de los controles y selecciones anteriores. Bogotá 32, Medellín 3, Bucaramanga 10, Villa de Leyva 12 y Cartagena 3. No extrapolar a Colombia. Se revisaron los JPEG tras cubrir personas y matrículas con rectángulos opacos. Lado máximo observado: 1.232 px. No hay inferencia ni envío en este paso.

```sh
python $D/tercero.py "$R" 220  # máximo por zona, no cuota obligatoria
# Selección privada: revision-3.txt, igual que revisión 2 más cero o más
# rectángulos x1,y1,x2,y2 en porcentajes desde arriba a la izquierda.
python $D/cerrar.py "$R"
# Revisar de nuevo cada JPEG y comprobar la ausencia de claves antes de compartir.
python $D/segundo.py "$R" "$R/respuesta-esteban-3.jsonl" 3  # solo al recibirla
```

Control previo `referencia-3.json`, SHA-256 `a8b8ffe7fc7ef0caff0b42be1e2216f67e19068fcaf9e355ad74fe03753a3d95`: 58 alturas, 60 colores, 38 patrones de vanos, 60 indicadores de balcón y 48 cubiertas observables. Solo entregar `lote-3/` y `lote-esteban-3.jsonl`, nunca el control, los originales ni las hojas de revisión. Mapillary, CC BY-SA 4.0; autor, foto y fecha de captura en milisegundos por fila. Cambios: rectificación, recorte, líneas y ocultación. Contar solo vanos con centro entre líneas, de izquierda a derecha y de abajo arriba; un hueco comercial continuo cuenta una vez. Usar `null` si el campo no se distingue, también tras el enmascarado. No reconstruir los extremos desde otra foto.

En la prueba de Calle 34 se midieron 40 llamadas, 113.738 triángulos y 54.957.600 bytes (página, trabajadores y lotes tras GC) en móvil. El frente central cambió de muro ciego a una sola puerta, aún sin el vidrio superior real. El resultado no justifica habilitar el piloto para jugar.

## La Candelaria, primera entrega privada (#282)

El cruce local cuenta 2.841 huellas, incluidas las adicionales. Hay 550 aristas candidatas en 408 huellas y 1.110 vistas rectificadas. No son 550 inmuebles ni un censo de todos los frentes. `barrio.py` ordena por incidencia, distancia y fecha y separa los ángulos al menos 12°. Se eligió una arista por huella como máximo: el motor conserva una ficha por edificio y respeta las fachadas manuales de la Carrera 3. Se descartaron vistas ambiguas, obstruidas o sin suficiente detalle. El lote 01 contiene 80 frentes (14,55 % de las aristas; 2,82 % de las huellas), 19 con tres vistas, 27 con dos y 34 con una. Son 145 recortes de 142 fotos. No se completó una cuota con descartes.

Se inspeccionaron los primeros 30 montajes, se ajustaron las máscaras y se revisaron los cambios. Persisten límites que atraviesan más de un paño de color, inclinación y algunos extremos cortados. La concordancia visual entre tomas no certifica la parcela. Contar solo lo que se distingue entre las líneas cian, sin sumar las vistas. Si las tomas discrepan o falta el borde necesario para decidir, devolver `null` en ese campo. No transcribir rótulos ni datos personales.

Control privado previo de 40 huellas distintas de las del tercer ensayo, repartidas por el lote. `referencia-candelaria.json`, SHA-256 `545da376efc8b427e1fab691ae895ba26bea80e5fd2862d070fdebbdcdf3ded0`. Se pueden puntuar 38 alturas en pisos, 38 colores, 21 patrones de vanos, 40 balcones y 26 cubiertas. No entregar este archivo ni las hojas de revisión. En la tercera prueba, sobre otra muestra, hubo 21 aciertos de 23 respuestas para 38 patrones observables.

```sh
D=scripts/fachadas
# R privado: límite GeoJSON (geometría), exclusiones y huellas de ambas capas ya verificadas.
python $D/barrio.py "$R"
python $D/vistas.py "$R" 550  # solo lo que falta
# revision-barrio.json: por id, {"usar":"13","tapar":[[20,70,24,75]]}.
# Índices desde 1; rectángulos en porcentajes del montaje, origen superior izquierdo.
python $D/lotes.py "$R" 1  # hasta el lote indicado; revisar antes de avanzar
# Tras recibir las respuestas, reunir los JSONL del mismo lector y versión.
python $D/segundo.py "$R" "$R/respuestas.jsonl" candelaria
python $D/fichas.py "$R" "$R/respuestas.jsonl" "$R/fichas-nuevas" candelaria
```

Solo `candelaria/lote-01/` contiene la entrega: JPEG hasta 1.599 px y `lote.jsonl` con atribución por toma, fechas en milisegundos UTC, Mapillary CC BY-SA 4.0. Cambios: proyección, recorte, marcas y ocultación. Borrar los recortes después de la lectura. No sustituir la tesela publicada por una respuesta parcial. La generación usa las modas observadas del barrio para valores nulos, con vanos de igual número de pisos y valores genéricos si no hay muestra compatible. Estos campos llevan `estimado`; los ausentes de la cola quedan pendientes. La prueba `test/lecturas.browser.mjs` compara las huellas 39456 y 40253 con y sin la capa anterior; no son resultados del lote 01.
## Incorporación del lote 01

Esteban, versión 4, entregó 80 de 80. Antes de corregir, entre respuestas con control observable: pisos 36/37, color 32/38, balcón 38/40, cubierta 20/21 y cadena de vanos 16/18. No son tasas sobre 80 casas. Tras puntuar se corrigieron doce campos en diez fichas (`revisado`); el ensayo ciego no lee estas correcciones. Se conservan las 27 abstenciones sobre vanos como patrones `estimado` según ancho y pisos, no como aciertos. Los nulos de pisos, cubierta y balcón usan la moda del lote; para bloques altos sin cubierta legible se estima remate plano. Las alturas métricas siguen siendo estimaciones.

La tesela reúne 99 fichas: 80 de este lote, 13 de ellas en huellas ya tratadas, más 19 anteriores. Hay 55 frentes nuevos o actualizados en la base y 23 en la capa adicional. Dos lecturas (10385 y 10442) coinciden con la Carrera 3: se conserva la interpretación manual. En 10140 la reserva vial corta el tramo ciego izquierdo: se guardan el segmento fotográfico y la arista restante, con los ejes reproyectados. No se amplía la tolerancia del selector. La capa adicional depende del índice, el presupuesto local, la proximidad y los espacios protegidos del jugador.

`muestras-01.txt`: id, tres pares `xxyy` en porcentaje de la primera vista del montaje (pared, zócalo y carpintería), y opcionalmente centros horizontales por piso con anchos tras `:`. Se seleccionaron a mano entre las líneas, evitando cielo, carteles, sombras y máscaras. Se toma el percentil 65 de los píxeles próximos a la mediana local con corrección limitada por superficies neutras. La familia leída sirve de control visual y de alarma, nunca sustituye la muestra. Se revisaron los colores junto a los recortes. En 44 frentes hay medidas de posición; en los demás se reparte la fila. Un tono local no equivale al color de catálogo: iluminación, perspectiva, desgaste y mezcla de paños afectan la lectura. Donde no se distingue un zócalo independiente se muestrea la parte baja. Molduras y altura del zócalo se simplifican. Las 145 vistas proceden de 142 panoramas; crédito por toma en `fotos` y por panorama en las fuentes del juego. Mapillary, CC BY-SA 4.0. No se distribuyen recortes.

El grupo `estimado` solo contiene huellas de esta revisión con centroide dentro del límite de La Candelaria, fuera de las exclusiones y sin lectura o ancla manual. Se eligieron superficies de 24 a 240 m² y como máximo dos pisos registrados. En la comprobación nacional, de 1.964 candidatas quedaron 1.271 de base y 655 adicionales con estilo C después del retiro y la adaptación a la pendiente. No son 1.926 fotos. Color, zócalo y cubierta se fijan por huella, sin más materiales por edificio. Se descartan cobertizos y edificios que pasan de dos pisos al resolver el terreno. El inventario no da fecha ni estilo de construcción: no se puede excluir todo inmueble moderno bajo. La cubierta inclinada de las estimaciones se limita a cuadriláteros; para los demás se aproxima el tejar con color y alero. No se modifican las colisiones.

```sh
D=scripts/fachadas
# Guardar la capa anterior fuera del repositorio. No alimentar la prueba ciega con la revisión.
git show 463173b:data/fachadas/-741_45.json > "$R/anterior.json"
python "$D/candelaria.py" "$R" "$R/anterior.json" data/fachadas/-741_45.json
node "$D/validar-barrio.mjs" "$MAPA" "$EXTRA"
npm run build
node "$D/comparar-barrio.mjs" "$R" "$R/comparacion" despues
```

Para `antes`, ejecutar el mismo comparador sobre la compilación de 463173b con su JSON, no con toda la capa desconectada. Para `noche`, usar la unión local con bf8453e. La cámara usa el punto de la primera toma, a 1,68 m del terreno, centro de arista 1,10 m por encima del ojo, 68° verticales, 1920 × 1080. Las tres vistas oblicuas apuntan 0,85 longitudes de arista hacia la derecha y 0,45 m sobre el ojo. La foto es una rectificación, no una perspectiva del motor. Comparar de día a las 12; la comprobación nocturna es a las 21.

| Ronda | Diferencias y cambios |
|---|---|
| 1 | Ejes demasiado regulares: usar los centros leídos. Portones estrechos: medir anchos y limitar por los vecinos. Casas contiguas de ladrillo genérico: separar el grupo C con cal, teja y zócalo. |
| 2 | Zócalos bajos o confundidos con pared: revisar puntos y altura. Puertas lisas: cuarterones y herraje. Fachadas sin relieve entre plantas: cornisas y recercados. |
| 3 | Tonos de sombra o vidrio en vez de muro: volver a muestrear contra la familia leída. Umbrales suspendidos en pendiente: ajustar a la cota local. Ventanas altas sin antepecho: añadir balaustres cortos en los frentes con molduras. |

Con ambas capas y las vías activas, el primer montaje en móvil acumuló 34.366.068 bytes de lotes antes de recibir las huellas opcionales. El cargador deja de ampliarlos a partir de 32 MB. Se redujeron las caras laterales de listones finos, las divisiones del andén y los segmentos de teja solo en los frentes generales de la tesela, sin cambiar los límites ni los modelos manuales. `test/lecturas.browser.mjs` espera las huellas 39407 y 1019145, no un número de segundos.

### Control de color a mediodía

En e3fdad6 (noche integrada, pintura anterior) y en la revisión final, compilar primero.
Guardar la capa de partida con `git show e3fdad6:data/fachadas/-741_45.json > "$R/capa0.json"`.

```sh
# En la base
node scripts/fachadas/color.mjs "$R/color" antes > "$R/base.txt"
node scripts/fachadas/color.mjs "$R/color" sinMapa > "$R/sinMapa.txt"
# En la revisión final
node scripts/fachadas/color.mjs "$R/color" despues > "$R/final.txt"
python scripts/fachadas/distancias.py "$R" "$R/capa0.json" "$R"
```

Se compara la mediana de 11 × 11 píxeles de la primera vista en el punto de pared, sin corregir,
con la mediana de píxeles de pared en WebGL. Una segunda pasada identifica la pintura por color de
vértice. Se aísla cada frente en terreno plano con su orientación, geometría, material de escritorio y
luces del juego. Así se incluyen también las dos lecturas que ceden el paso a modelos manuales en la
calle. No mide oclusiones, alineación parcelaria ni la fidelidad de los huecos.

Distancia CIE76 (sRGB, D65), 80 pares: media 16,74 a 9,36 y mediana 14,48 a 6,56; mejoran 54.
De foto a ficha la media sube de 8,39 a 12,17: la cal en sombra se aclara deliberadamente si es casi
neutra y la lectura coincide. De ficha a pantalla baja de 22,04 a 4,07. Antes, sin el mapa gris, la
luz y el material ya separaban la ficha de la pantalla en 18,74; activar el mapa cambiaba el resultado
en 3,42. Las distancias no se suman. El mapa de detalle se usa como factor lineal, no como pintura
sRGB. La corrección diurna conserva parte del contraste solar y se anula de noche. La foto no es
una carta calibrada: un blanco a la sombra y un blanco al sol no dan el mismo valor.

Las esquinas, los huecos ocultos, los edificios altos y las medianeras siguen simplificados. La comparación muestra semejanza de conjunto, no una réplica predial.
