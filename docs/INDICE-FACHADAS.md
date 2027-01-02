# De fotos de calle a fachadas: ensayo nacional (#282)

No activar por defecto. El lector falla incluso cuando acierta el color. La capa de prueba no se incluye en la descarga del juego ni en Git. Sin intervención manual en la generación.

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

Repetir con la misma revisión omite las celdas terminadas; indicar revisión nueva y claves `x_y` para renovar solo las cambiadas. No se detectan cambios remotos automáticamente. Reservar un directorio nuevo si cambian los índices de huellas. Salidas: `mapa.png`, `tabla.csv`, `cobertura.csv`, por tesela `.enlaces.json`, `.estilo.json` y fichas. `src/bogota/ficha.js` valida la versión 1, la procedencia (visto, registro, estimado) y el ajuste de la arista tras el retiro. A revisada precede a B automática y C estimada. La elección de estilo por semilla conserva correlaciones de una muestra; no hay todavía muestra aprobada para aplicar a casas sin foto.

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

Las cadenas de vanos fueron idénticas entre resoluciones en los 44 casos. Las 44 respuestas locales de cada pasada incumplieron la coherencia entre filas y pisos. Se muestran coincidencias por campo para diagnosticar, no fichas aprovechables. El formato restringido puede estar induciendo repetición. No se ha aislado ese efecto. La resolución por sí sola no solucionó las aperturas para este lector. No hay resultado de Esteban en el segundo lote todavía.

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

En la prueba de Calle 34 se midieron 40 llamadas, 113.738 triángulos y 54.957.600 bytes (página, trabajadores y lotes tras GC) en móvil. El frente central cambió de muro ciego a una sola puerta, aún sin el vidrio superior real. El resultado no justifica habilitar el piloto para jugar.
