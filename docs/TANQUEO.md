# Tanquear en Colombia

Con el vehículo quieto a 5 m o menos de la bahía, tocar «Apagar y tanquear», pulsar G o usar abajo en la cruceta. En el diálogo se usa Tab y Entrar o la cruceta y A. Esc o B corta y paga lo contado. Arriba en la cruceta marca la ruta en reserva. Se ofrece auxilio al agotar el tanque: hasta un galón al precio de la zona, limitado por el saldo. Sin saldo y con cero litros son 0,25 L, sin posibilidad de acumular entregas.

## Consumo y partida

`src/combustible/tanque.js` contiene estimaciones de diseño, no mediciones de marcas. Los dos carritos representan modelos de gasolina, la camioneta pickup usa ACPM. Las motos pequeñas se estiman en 2,5 a 3,5 L/100 km, los carros en 7 a 10,5 y el ralentí en 0,17 a 0,95 L/h. Se suma resistencia cuadrática con la velocidad en m/s, pendiente con signo según la marcha, arena y otras superficies sueltas. La autonomía es orientativa. Se usa la distancia efectivamente recorrida por paso de física, no el salto de un viaje o teletransporte. La interfaz recibe pendiente y superficie igual que `step` de la rama de dinámica. El factor de tracción baja en los últimos 3 mL y se conserva el freno.

Cada perfil tiene su depósito, también los de alquiler elegido. Bajar, volver a subir, cambiar de alquiler, comprar una moto, viajar o elegir un vehículo por enlace conserva el nivel del perfil, no lo rellena. A pie, en el bus, como pasajero o invitado, en préstamos de red y vehículos tomados del tráfico no se consume del jugador. El tráfico y los pares no ejecutan este consumo. `restore` llena los depósitos cuando falta la clave completa y valida cada valor si existe.

Un galón estadounidense equivale a 3,785411784 L. El surtidor limita el valor a pesos enteros que caben en el tanque y el bolsillo. El residuo al llenar cuesta menos de un peso. Hasta el corte no se acredita ni se cobra: recargar la página descarta la vista previa. Al cortar se guardan nivel, saldo y comprobante juntos mediante `partida`; si rechaza la escritura se deshace el cambio en memoria. La comprobación de versión de `partida` no es un bloqueo entre procesos. El consumo se incluye en los puntos de control periódicos y al salir.

## Referencias del 1 de enero de 2027

[CREG](https://creg.gov.co/publicaciones/15565/precios-de-combustibles-liquidos/), COP por galón. Los valores en `src/combustible/precios.js` corresponden a ciudades, no a establecimientos. Hay una discrepancia: Cúcuta ACPM figura a $9.486 en la web de CREG; la misma cifra de diciembre. El promedio oficial de $11.647 solo se obtiene con $9.800, el valor que usa el juego y que publica [Colombia.com](https://colombia.com/actualidad/economia/precio-de-la-gasolina-en-enero-de-2027-que-ciudad-paga-mas-618933). Pasto y Cúcuta solo aplican dentro del municipio identificado. Para los demás se estima con la referencia ordinaria más cercana en la proyección del juego. San Andrés usa Cartagena y Leticia usa Villavicencio. La extra se estima en 1,30 veces la corriente redondeada al peso. No se verificó una serie local comparable para esas excepciones.

## Reproducción y límites

Con Chrome, un directorio de trabajo `$SALIDA` fuera de `dist` y los directorios locales de mapa v2026-12-30, edificios v1, vías v1 y lugares v1:

```sh
git show fd38097:data/estaciones.json > "$SALIDA/antes.json"
node scripts/estaciones.mjs "$MAPA" "$EDIFICIOS" "$VIAS" "$LUGARES" "$SALIDA/medidas.json" "$SALIDA/antes.json"
npm run build
node scripts/probar-estaciones.mjs "$MAPA" "$EDIFICIOS" "$VIAS" "$LUGARES" "$SALIDA/medidas.json"
node test/tanqueo.browser.mjs
node scripts/simular-tanqueo.mjs
node scripts/fotos-tanqueo.mjs "$FOTOS"
```

La generación lee las teselas con sus sumas de control. Para auditar edificios usa todas las huellas de las celdas próximas sin recorte de dibujo. Busca segmentos transitables a 150 m como máximo en la misma tesela y comprueba costa, polígonos de agua y militares, huellas, otras vías y el paso desde la calzada. No garantiza que no haya mobiliario o vegetación añadida al renderizar. `data/estaciones.json` guarda filas `[id,nombre,municipio,departamento,x,z,dx,dz,grande,xVia,zVia]`, normales de entrada desde la vía y la lista `descartes` con motivo. La capa se puede usar antes de cargar fachadas. Se dibuja la estación más cercana a menos de 140 m.

De 4.313 filas, 4.228 tienen bahía (579 con techo y 3.649 sencillas), con 4.192 coordenadas distintas. En `descartes` quedan 9 registros restringidos, 4 sin espacio y 72 sin acceso estable o apoyo nivelado. Las cuatro estaciones propias de San Andrés se calculan aparte con `makeSpace`, `coastline` y `makeBed` en Chrome. En la isla se reservan las bahías y sus entradas antes de colocar árboles y mobiliario. Los dos últimos argumentos del generador son opcionales: informe de medidas y catálogo de referencia. No intervienen en la selección.

### Altura del acceso

En Cali (`w50762080`) y Medellín (`w576822366`) se eligieron vías de servicio, no puentes. La rasante se conserva hasta 3 m más allá del borde de la calzada. La parada anterior, a 5,25 m del borde, ya estaba en la transición al DEM. En Cali la rasante estaba a 998,06 m y el DEM en la parada a 970,49 m; en Medellín, a 1.927,37 y 1.859,50 m. El desnivel inicial de 4,31 y 10,61 m crecía al rodar sin freno. A los tres segundos el vehículo había bajado a 971,19 y 1.912,13 m, respectivamente. La cámara se pegaba al vehículo. No era un fallo de la interpolación de `space.ground`.

Se mide la superficie, sin el realce del modelo de 0,13 m en vía y 0,015 m fuera. En tierra firme se usa `plataforma` con el rumbo de acceso y la cota anterior del vehículo menos 0,13 m, como en `mundo.actualizar`, incluso fuera de vía en ambos sentidos, en intervalos de hasta 20 cm. Se limita el salto a 35 cm y la pendiente absoluta al 4 %; se revisan además la inclinación al parar, la base del surtidor, los apoyos del techo y los triángulos de la malla fina. Si el techo no cabe, se gira el surtidor para usar el espacio paralelo a la calzada, sobre la misma losa que el vehículo. La búsqueda prueba el otro lado, otros segmentos y puntos medios. En el continente se vuelve a una vía seca si el jugador queda bajo el suelo o se detectan dos imágenes oscuras junto a una estación. El rescate no genera recorrido, consumo ni cobro.

Medidas de las 4.300 + 4 paradas anteriores y 4.228 + 4 nuevas. Para cada acceso se toma el peor sentido. Los máximos de pendiente incluyen discontinuidades entre superficies, no son pendientes longitudinales de carreteras.

| Magnitud | Catálogo | Mediana | P90 | P95 | P99 | Máximo |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Desnivel absoluto (m) | anterior | 0,0293 | 3,116 | 8,563 | 21,958 | 39,156 |
| | nuevo | 0,000004 | 0,0112 | 0,0279 | 0,0478 | 0,2039 |
| Salto máximo (m) | anterior | 0,0057 | 0,504 | 1,367 | 3,650 | 25,587 |
| | nuevo | <0,000001 | 0,0027 | 0,0049 | 0,0071 | 0,0079 |
| Pendiente máxima (m/m) | anterior | 0,0289 | 2,571 | 6,978 | 18,631 | 130,592 |
| | nuevo | 0,000001 | 0,0140 | 0,0248 | 0,0360 | 0,0399 |

Antes, 496 accesos tenían un salto superior a 35 cm y 1.924 superaban el 4 %. Ahora ninguno supera esos límites en el muestreo. La prueba continental exige 300 bahías distintas de 33 territorios, incluidas las 50 con mayor desnivel restante. El salto entre regiones es artificial. Se comprueban la rasante cargada, entrada y salida con `space.move`, dos segundos en reposo, alturas de vehículo y cámara, píxeles del lienzo, botón visible, saldo y litros. No es conducción manual con tráfico. La prueba insular recorre además las cuatro bahías locales.

La simulación de Bogotá a Medellín es un itinerario de diseño de 418 km en scooter, no un cálculo de ruta. A 14 m/s con pendientes alternas de 5 %, tres paradas cuestan $12.153, $15.601 y $23.365. Para los turnos se usa la referencia ordinaria más cara, con dos períodos sin pedido de cada cinco, sin propina y sin bono inicial. En 20 turnos de taxi (16 km) y reparto en scooter (8 km) el saldo mínimo fue $74.203 y $82.980 respectivamente, sin deuda inicial ni cuotas de vivienda. No se ajustaron salarios ni referencias.