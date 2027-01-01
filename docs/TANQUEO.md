# Tanquear en Colombia

Con el vehículo quieto a 5 m o menos de la bahía, tocar «Apagar y tanquear», pulsar G o usar abajo en la cruceta. En el diálogo se usa Tab y Entrar o la cruceta y A. Esc o B corta y paga lo contado. Arriba en la cruceta marca la ruta en reserva. Se ofrece auxilio al agotar el tanque: hasta un galón al precio de la zona, limitado por el saldo. Sin saldo y con cero litros son 0,25 L, sin posibilidad de acumular entregas.

## Consumo y partida

`src/combustible/tanque.js` contiene estimaciones de diseño, no mediciones de marcas. Los dos carritos representan modelos de gasolina, la camioneta pickup usa ACPM. Las motos pequeñas se estiman en 2,5 a 3,5 L/100 km, los carros en 7 a 10,5 y el ralentí en 0,17 a 0,95 L/h. Se suma resistencia cuadrática con la velocidad en m/s, pendiente con signo según la marcha, arena y otras superficies sueltas. La autonomía es orientativa. Se usa la distancia efectivamente recorrida por paso de física, no el salto de un viaje o teletransporte. La interfaz recibe pendiente y superficie igual que `step` de la rama de dinámica. El factor de tracción baja en los últimos 3 mL y se conserva el freno.

Cada perfil tiene su depósito, también los de alquiler elegido. Bajar, volver a subir, cambiar de alquiler, comprar una moto, viajar o elegir un vehículo por enlace conserva el nivel del perfil, no lo rellena. A pie, en el bus, como pasajero o invitado, en préstamos de red y vehículos tomados del tráfico no se consume del jugador. El tráfico y los pares no ejecutan este consumo. `restore` llena los depósitos cuando falta la clave completa y valida cada valor si existe.

Un galón estadounidense equivale a 3,785411784 L. El surtidor limita el valor a pesos enteros que caben en el tanque y el bolsillo. El residuo al llenar cuesta menos de un peso. Hasta el corte no se acredita ni se cobra: recargar la página descarta la vista previa. Al cortar se guardan nivel, saldo y comprobante juntos mediante `partida`; si rechaza la escritura se deshace el cambio en memoria. La comprobación de versión de `partida` no es un bloqueo entre procesos. El consumo se incluye en los puntos de control periódicos y al salir.

## Referencias del 1 de enero de 2027

[CREG](https://creg.gov.co/publicaciones/15565/precios-de-combustibles-liquidos/), COP por galón. Los valores en `src/combustible/precios.js` corresponden a ciudades, no a establecimientos. Hay una discrepancia: Cúcuta ACPM figura a $9.486 en la web de CREG; la misma cifra de diciembre. El promedio oficial de $11.647 solo se obtiene con $9.800, el valor que usa el juego y que publica [Colombia.com](https://colombia.com/actualidad/economia/precio-de-la-gasolina-en-enero-de-2027-que-ciudad-paga-mas-618933). Pasto y Cúcuta solo aplican dentro del municipio identificado. Para los demás se estima con la referencia ordinaria más cercana en la proyección del juego. San Andrés usa Cartagena y Leticia usa Villavicencio. La extra se estima en 1,30 veces la corriente redondeada al peso. No se verificó una serie local comparable para esas excepciones.

## Reproducción y límites

Después de `npm run build`, con los directorios locales de mapa v2026-12-30, edificios v1, vías v1 y lugares v1:

```sh
node scripts/estaciones.mjs "$MAPA" "$EDIFICIOS" "$VIAS" "$LUGARES"
node scripts/probar-estaciones.mjs "$MAPA" "$EDIFICIOS" "$VIAS" "$LUGARES"
node scripts/simular-tanqueo.mjs
node scripts/fotos-tanqueo.mjs "$FOTOS"
```

La generación lee las teselas con sus sumas de control. Para auditar edificios usa todas las huellas de las celdas próximas sin recorte de dibujo. Busca segmentos transitables a 150 m como máximo en la misma tesela y comprueba costa, polígonos de agua y militares, huellas, otras vías y el paso desde la calzada. No garantiza que no haya mobiliario o vegetación añadida al renderizar. `data/estaciones.json` guarda filas `[id,nombre,municipio,departamento,x,z,dx,dz,grande,xVia,zVia]`, normales hacia el surtidor y la lista `descartes` con motivo. La capa se puede usar antes de cargar fachadas. Se dibuja la estación más cercana a menos de 140 m.

De 4.313 filas, 4.300 tienen bahía (2.614 con techo y 1.686 sencillas), con 4.286 coordenadas distintas. Hay 9 registros restringidos y 4 sin bahía. El mundo insular usa las 4 estaciones propias en su proyección local. En Chrome se prueban 200 bahías distintas de 33 territorios. El salto entre regiones es artificial, la entrada y salida usan `space.move` desde el eje vial, con comprobación del saldo y litros tras cortar en la interfaz. No es una conducción manual con tráfico.

La simulación de Bogotá a Medellín es un itinerario de diseño de 418 km en scooter, no un cálculo de ruta. A 14 m/s con pendientes alternas de 5 %, tres paradas cuestan $12.153, $15.601 y $23.365. Para los turnos se usa la referencia ordinaria más cara, con dos períodos sin pedido de cada cinco, sin propina y sin bono inicial. En 20 turnos de taxi (16 km) y reparto en scooter (8 km) el saldo mínimo fue $74.203 y $82.980 respectivamente, sin deuda inicial ni cuotas de vivienda. No se ajustaron salarios ni referencias.
