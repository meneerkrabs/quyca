# Fachadas de la Carrera 3

De la Calle 10 a la 11 y parte de la cuadra siguiente, Bogotá. Referencia histórica, no inventario actual. En el recorte (-74.0726,4.5951,-74.0714,4.5966) no aparecieron tomas de Mapillary desde 2022. Se descartó la foto cercana de Panoramax de 2026: muestra un sendero de montaña.

## Lectura

`src/bogota/carrera3.js` recorre cada frente de sur a norte en fracciones de su arista. `huella` identifica el edificio en la muestra -741_45. Dos huecos de la muestra se completan con frentes aproximados de Catastro (54464097 y 54467018). No son huellas originales del juego. `objeto` y `pisos` proceden de [Construcción, UAECD](https://datosabiertos.bogota.gov.co/dataset/construccion), CC BY 4.0, ficha actualizada el 7 de diciembre de 2026, campos OBJECTID y CONNPISOS. Cero significa desconocido. CONALTURA no aporta una altura útil aquí. `altura` es una **estimación en metros** hasta el alero según pisos, puertas y proporción en la foto, no una medición. Los niveles visibles, separados por `/` desde abajo, pueden discrepar del catastro.

`p` puerta, `g` portón, `v` ventana con reja, `r` reja pequeña, `s` postigos con antepecho, `a` arco, `b` balcón, `t` vitrina o banda de vidrio, `-` paño ciego. Huecos rectos salvo indicación. Colores sRGB de pared, carpintería y zócalo. Por defecto se estima pañete pintado, madera, desgaste leve al pie, sin local ni balcón visible. Salvo lo anotado en `nota`, material exacto, divisiones ocultas, desgaste, profundidad, tejas detrás del borde, canales y medianeras son inferencias. No se extraen texturas de las fotos.

## Fotos

Ejegg (usuario **ejegg**), Mapillary, 26 de mayo de 2019, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) para cada panorama. La tabla de observaciones conserva esta licencia. Se proyectaron vistas rectilíneas a ambos lados (122° oriente, 302° occidente), corrigiendo el centro de cada panorama con `computed_compass_angle`. Se comprobó el orden con las esquinas y los portones. La posición de captura no es la del inmueble. Hay deriva, sobre todo al norte de la 11; la correspondencia de parcelas allí, en los dos rellenos y en las subdivisiones es tentativa. Las fracciones y los colores no son levantamientos topográficos ni colorimétricos.

| Foto | Oriente: huella | Occidente: huella | Avance, lateral (m) | Centro (°) |
|---|---|---|---|---|
| 36: [384632316233407](https://www.mapillary.com/app/?pKey=384632316233407) | 37537 | 40500 | -97.4, 0.8 | 124 |
| 37: [3846652798786049](https://www.mapillary.com/app/?pKey=3846652798786049) | 40501 |   | -91.3, 0.2 | 123 |
| 39: [1440831009605256](https://www.mapillary.com/app/?pKey=1440831009605256) | 40501 | 54467018 | -80.6, 0.4 | 131 |
| 42: [3925229854197314](https://www.mapillary.com/app/?pKey=3925229854197314) | 40503 | 40509 | -61.8, -0.2 | 125 |
| 43: [375215677165077](https://www.mapillary.com/app/?pKey=375215677165077) | 40508 |   | -55.3, -0.3 | 131 |
| 44: [461704708250819](https://www.mapillary.com/app/?pKey=461704708250819) | 40508 | 40534 | -48.8, -0.2 | 129 |
| 45: [2048659528599540](https://www.mapillary.com/app/?pKey=2048659528599540) | 40531 | 40534 | -41.9, -0.5 | 128 |
| 46: [152260913574208](https://www.mapillary.com/app/?pKey=152260913574208) | 40538 | 54464097 | -33.3, -0.9 | 132 |
| 47: [332187328248984](https://www.mapillary.com/app/?pKey=332187328248984) | 40538 |   | -24.8, -1.1 | 133 |
| 48: [3924795434237046](https://www.mapillary.com/app/?pKey=3924795434237046) |   | 40670 | -15.9, -1.1 | 132 |
| 49: [279856167167851](https://www.mapillary.com/app/?pKey=279856167167851) | 40548 | 40670 | -8.3, -1.2 | 126 |
| 53: [296799498744058](https://www.mapillary.com/app/?pKey=296799498744058) | 40675 |   | 20.6, -1.4 | 129 |
| 54: [815481642659279](https://www.mapillary.com/app/?pKey=815481642659279) |   | 40681 | 29.1, -1.1 | 132 |
| 56: [480707669804674](https://www.mapillary.com/app/?pKey=480707669804674) | 37586 |   | 44.5, -1.6 | 143 |
| 59: [869093073958716](https://www.mapillary.com/app/?pKey=869093073958716) | 37586 |   | 60.2, -0.5 | 131 |

El avance aumenta hacia el norte, con cero en la Calle 11. La lateral es positiva hacia el oriente. El centro es el acimut del panorama sin recortar. La foto 59 es especialmente incierta: se asignó por continuidad con la 56, no por proyección perpendicular (su centro cae más al norte). La foto 47 muestra dos filas de huecos donde el catastro marca un piso. En la 42 ocurre lo contrario en el costado occidental. Se mantuvo la lectura visual. El local de tres pisos abarca más de un polígono catastral: se tomó el de la primera parte. La fachada del patio 40675 respeta la abertura de la malla aunque la vegetación la tapa en la foto. No se inventó una puerta jugable.

## Cómo repetir la comparación

Abrir `?test&hora=12&nivel=escritorio&lugar=4.5954374548104,-74.072227940991`. El jugador queda fuera del encuadre. Para la foto 45 se corrigió el avance de -41,9 a -46,4 m alineando la ventana central, con lateral -0,55 m. Es una pose estimada, no una corrección del mapa. Usar la misma pose antes y después: origen nacional (865683,597; 990075,1704), rumbo del eje 32°, altura del terreno más 1,72 m, acimuts 62°, 122° y 308°, inclinación de 10° hacia arriba, campo vertical de 60°, 1920 × 1080. Restar `ctx.origen` para renderizar. Extraer del panorama esos mismos ángulos con proyección rectilínea, sin estirar la imagen. No subir las fotos ni los montajes al repositorio.

| Revisión | Tres diferencias y correcciones |
|---|---|
| 1 | Pared rayada por el material de carretera: separar el material. Cuerpos altos abiertos: cerrar medianeras. Faltaba andén: poner losetas y bordillo. |
| 2 | Pañete todavía plano: usar `gfx.level` para cargar las tres texturas. Faltaban jardineras y barrotes horizontales: modelarlos. Aleros lisos: añadir vigas, bajantes y sombra. |
| 3 | Tejas cuadradas: curvar el perfil. Hojas cúbicas: sustituir por láminas. Casa occidental demasiado genérica: añadir arcos, pilastras y postigos. |
| 4 | Carpintería occidental demasiado verde: blanquear y subdividir hojas. Pintura uniforme: variar el relieve y ensuciar la base. Andén sin desagües: intercalar rejillas. |

No se reprodujeron los cerros del fondo, las nubes ni los vehículos de la referencia. El balcón cerrado se simplifica, el desgaste no reproduce manchas concretas y el espesor del andén es visual: no cambia la rasante de conducción. El acabado compartido no distingue físicamente vidrio, madera y metal. [Grey Plaster, Rob Tuytel, Poly Haven](https://polyhaven.com/a/grey_plaster), CC0: albedo desaturado, normal OpenGL y rugosidad en WebP a 512 px, solo en Alto y Escritorio. Se parte de las conversiones de la rama `fotorreal`.

## Otra calle

1. Reservar unas 2 horas para revisar cobertura, licencias, fecha, sentido de la cámara, giros y esquinas. Descartar las imágenes que no concuerden con el lugar. Comparar con la [capa de construcción](https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/catastro/construccion/MapServer/0), no inferir metros de un atributo nulo o negativo.
2. Calcular origen, ejes y extremos en las dos teselas. `identificar` exige coincidencia única de ambos extremos dentro de 35 cm por lado. No reutilizar el índice local como identificador nacional. En la Carrera 3 hay 14 huellas comunes, más dos rellenos, y 22 fichas. Los rellenos entran a los bloques y colisiones, no al inventario de origen. Revisar también la capa de huellas adicionales y las entradas de lugares.
3. Crear un catálogo independiente como `carrera3.js`, con crédito también en `src/index.html`. Estimar de 12 a 20 minutos por frente para leer ambos sentidos, medir proporciones y anotar dudas. Añadir un selector de tesela y parametrizar `arista` con los ejes de la nueva calle. Las esquinas y patios requieren revisión manual. Cada fracción debe empezar donde termina la anterior y cubrir el frente completo.
4. Generar en el trabajador tras `retiro`, en el mismo anillo que usa la colisión. Mantener un lote por bloque; a distancia omitir barrotes, losetas y adornos. No modificar `casas` para el resto del mapa. Presupuestar de 4 a 8 horas para adaptar geometría, comparar encuadres y probar una calle similar de veinte frentes, además de la lectura y las pruebas de integración. Es una estimación, no un tiempo medido.
5. Probar `node --test test/fachadas.test.mjs`, compilar y ejecutar `node test/fachadas.browser.mjs`. Verificar también los índices nacionales fijados, el paso por patios, la carga en móvil, el descarte de recursos y la batería completa. Repetir la revisión visual cuando cambien las huellas.
