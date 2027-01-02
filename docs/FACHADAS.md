# Fachadas de la Carrera 3

De la Calle 10 a la 11 y parte de la cuadra siguiente, Bogotá. Referencia histórica, no inventario actual. En el recorte (-74.0726,4.5951,-74.0714,4.5966) no aparecieron tomas de Mapillary desde 2022. Se descartó la foto cercana de Panoramax de 2026: muestra un sendero de montaña.

## Lectura

`src/bogota/carrera3.js` recorre cada frente de sur a norte en fracciones de su arista. `huella` identifica el edificio en la muestra -741_45. Dos huecos de la muestra se completan con frentes aproximados de Catastro (54464097 y 54467018). No son huellas originales del juego. `objeto` y `pisos` proceden de [Construcción, UAECD](https://datosabiertos.bogota.gov.co/dataset/construccion), CC BY 4.0, ficha actualizada el 7 de diciembre de 2026, campos OBJECTID y CONNPISOS. Cero significa desconocido. CONALTURA no aporta una altura útil aquí. `altura` es una **estimación en metros** hasta el alero según pisos, puertas y proporción en la foto, no una medición. Los niveles visibles, separados por `/` desde abajo, pueden discrepar del catastro.

`p` puerta, `g` portón, `v` ventana con reja, `r` reja pequeña, `s` postigos con antepecho, `a` arco, `b` balcón, `t` vitrina o banda de vidrio, `-` paño ciego. Huecos rectos salvo indicación. Colores sRGB de pared, carpintería y zócalo. Por defecto se estima pañete pintado, madera, desgaste leve al pie, sin local ni balcón visible. Salvo lo anotado en `nota`, material exacto, divisiones ocultas, desgaste, profundidad, tejas detrás del borde, canales y medianeras son inferencias. No se extraen texturas de las fotos.

## Fotos

Ejegg (usuario **ejegg**), Mapillary, 26 de mayo de 2019, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) para cada panorama. La tabla de observaciones conserva esta licencia. Se proyectaron vistas rectilíneas a ambos lados (122° oriente, 302° occidente), corrigiendo el centro de cada panorama con `computed_compass_angle`. Se comprobó el orden con las esquinas y los portones. La posición de captura no es la del inmueble. Hay deriva, sobre todo al norte de la 11; la correspondencia de parcelas allí, en los dos rellenos y en las subdivisiones es tentativa. Las fracciones y los colores no son levantamientos topográficos ni colorimétricos.

| Foto | Oriente: huella | Occidente: huella |
|---|---|---|
| 36: [384632316233407](https://www.mapillary.com/app/?pKey=384632316233407) | 37537 | 40500 |
| 37: [3846652798786049](https://www.mapillary.com/app/?pKey=3846652798786049) | 40501 |   |
| 39: [1440831009605256](https://www.mapillary.com/app/?pKey=1440831009605256) | 40501 | 54467018 |
| 42: [3925229854197314](https://www.mapillary.com/app/?pKey=3925229854197314) | 40503 | 40509 |
| 43: [375215677165077](https://www.mapillary.com/app/?pKey=375215677165077) | 40508 |   |
| 44: [461704708250819](https://www.mapillary.com/app/?pKey=461704708250819) | 40508 | 40534 |
| 45: [2048659528599540](https://www.mapillary.com/app/?pKey=2048659528599540) | 40531 | 40534 |
| 46: [152260913574208](https://www.mapillary.com/app/?pKey=152260913574208) | 40538 | 54464097 |
| 47: [332187328248984](https://www.mapillary.com/app/?pKey=332187328248984) | 40538 |   |
| 48: [3924795434237046](https://www.mapillary.com/app/?pKey=3924795434237046) |   | 40670 |
| 49: [279856167167851](https://www.mapillary.com/app/?pKey=279856167167851) | 40548 | 40670 |
| 53: [296799498744058](https://www.mapillary.com/app/?pKey=296799498744058) | 40675 |   |
| 54: [815481642659279](https://www.mapillary.com/app/?pKey=815481642659279) |   | 40681 |
| 56: [480707669804674](https://www.mapillary.com/app/?pKey=480707669804674) | 37586 |   |
| 59: [869093073958716](https://www.mapillary.com/app/?pKey=869093073958716) | 37586 |   |
