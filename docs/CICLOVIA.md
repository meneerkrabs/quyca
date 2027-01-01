# Ciclovía de la Séptima

En solitario: menú, Bogotá · Plaza de Bolívar, Ciclovía. **F** para montar o bajar en reposo, **W** para pedalear y **S** para frenar. A pie se puede retroceder con S. En el teléfono se mantienen pulsados los botones de movimiento. Para volver a la plaza, E o Volver.

En los primeros metros, frena y bájate al lado del taller o de los jugos. Pulsa las dos acciones del puesto en orden. Cada puesto paga una vez por día de la isla, aunque cambie la fecha local o vuelvas a entrar. El saldo y el recibo se guardan en la misma operación.

A las 07:00 los carros nuevos toman la paralela. Los que ya circulan por la Séptima salen por el siguiente cruce, cada 60 m, o por el final del tramo. Espera en el andén hasta que se despeje la vía. A las 14:00 los carros que ya se desviaron terminan su recorrido. Si el botón seleccionado deja de estar disponible, el foco pasa a Volver. Los puestos, importes, edificios y desvíos son ficticios. No es una guía de tránsito.

## Datos y calendario

Instituto Distrital de Recreación y Deporte (IDRD), [Ciclovía. Bogotá D.C.](https://datosabiertos.bogota.gov.co/dataset/ciclovia-bogota-d-c-area-urbana), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), sin aval del IDRD. Consulta: 1 de enero de 2027. Fecha de actualización de TRM08: 22 de agosto de 2025. `node scripts/data/ciclovia.mjs` descarga el GeoJSON con curl y verifica su SHA-256 antes de generar la copia local. También admite la ruta a la descarga original. El juego compila con el recorte incluido y no consulta el portal.

Se toma la segunda línea de TRM08 a partir del extremo junto al cruce con TRM09 (calle 26). Se corta en la proyección del extremo de la primera línea de TRM11 sobre la Séptima, cerca de la calle 36 y el Parque Nacional. Los límites son aproximados. El esquema superior muestra el eje girado con el norte a la derecha y el ancho exagerado. La vista lateral usa la distancia acumulada en proyección local. No se aplica el horario de TRM09, que empieza antes.

Cada visita empieza con una copia del reloj de la isla. El tiempo en la Ciclovía no adelanta la partida ni vence la reserva del hotel. Día 1 equivale al domingo 3 de enero de 2027, no a la fecha del dispositivo. Se usa el horario de TRM08, domingos y festivos desde las 07:00 hasta antes de las 14:00, con festivos nacionales según la [Ley 51 de 1983, artículo 1](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=4954), incluidos los traslados al lunes. No se simulan cambios extraordinarios.