# De la calle a Colombia y de vuelta: diseño

Propuesta para [#164](https://github.com/meneerkrabs/quyca/issues/164). **Nada de esto existe todavía en el juego.** El plan de prueba está en [PRUEBA.md](PRUEBA.md).

Depende de [#127](https://github.com/meneerkrabs/quyca/issues/127) para el mapa y de [#159](https://github.com/meneerkrabs/quyca/issues/159) para la carga. Este documento no cambia el mapa, los viajes ni la cámara: dice qué necesita de cada uno. Las cifras marcadas como «propuesta» están sin medir.

## En un párrafo

Estás en una esquina. Alejas la vista sin soltar: los techos, el barrio, la ciudad, las montañas, Colombia entera. Por las vías se mueven personas y mercancía. Llueve en un lado. En una carretera cerrada la carga se acumula y otra parte toma el desvío. Miras lo que quieras y vuelves de una sola vez a la misma esquina. Tu personaje nunca se movió de ahí por mirar.

## Reglas

1. **Mirar no es viajar.** La vista nunca escribe en el personaje, el reloj, el dinero, las rutas, el clima ni la carga.
2. **El mundo sigue a su ritmo.** Mirar no lo pausa ni lo acelera. El menú de pausa funciona como hoy.
3. **Un solo movimiento.** No hay pantalla de carga, cambio de modo ni corte entre la calle y el país.
4. **Volver siempre lleva al personaje**, esté donde esté en ese momento.
5. **Solo se dibuja lo que la simulación sabe.** Sin dato no hay flujo, lluvia ni cierre inventado.
6. **Se entiende sin color, sin sonido, sin movimiento y sin abrir un panel.**
7. **El movimiento nunca espera a la red.** Si falta detalle, se ve el nivel anterior.

## El movimiento

La escala se mide con **A**: los metros que caben en el lado corto de la pantalla. Cada paso duplica A, así que el cambio se siente igual de rápido en la calle que sobre el país.

| Tramo | A | Qué se ve | De dónde sale |
|---|---|---|---|
| Calle | Hasta 231 m en escritorio, 107 m en teléfono | El mundo 3D actual | Lo que ya está cargado |
| Ciudad | Hasta 45 km | Vías, agua y manchas urbanas | Vías en memoria y hojas ligeras |
| País | Más de 45 km | Relieve, costa, ríos, vías principales y ciudades | Un archivo nacional |

Los límites de la calle equivalen a una cámara a 200 m, con su campo de visión actual de 60 grados. A esa distancia la niebla del continente deja pasar el 88 % en nivel medio y el 78 % en básico.

| Recorrido completo, a pie | Escritorio 1280 x 720 | Teléfono 390 x 844 |
|---|---:|---:|
| A al empezar | 4,85 m | 2,69 m |
| A con todo el país y 10 % de margen | 2.189 km | 1.837 km |
| Duplicaciones | 18,8 | 19,4 |
| Subida continua, 2,5 duplicaciones por segundo | 7,5 s | 7,8 s |

El país mide 1.670 x 1.990 km en el recuadro de [TESELAS.md](../TESELAS.md), que incluye San Andrés.

### Subir

1. La cámara sube desde detrás del personaje y se inclina hasta mirar en vertical a los 200 m.
2. El norte queda arriba de forma gradual, entre la calle y los 45 km. Nunca gira de golpe.
3. A los 200 m se guarda un fotograma del mundo 3D en una textura. Ese fotograma se encoge sobre el mapa, a la misma escala, y se disuelve en 0,35 s. El movimiento no se detiene.
4. Desde ahí solo se dibuja el mapa ligero. **El mundo 3D y el mapa no se dibujan juntos**: el primero ya puede gastar todo el presupuesto móvil.

Al bajar ocurre lo mismo a 170 m. La diferencia entre 200 y 170 evita parpadeos si alguien se queda justo en el límite.

### Volver

- Tarda 4 s como máximo si el personaje está en pantalla y 6 s si no lo está. Pulsar otra vez termina al instante.
- Si el personaje queda fuera, la vista se abre hasta incluirlo y después baja. Así se entiende dónde estaba.
- Termina en la cámara normal, con la posición y el rumbo **actuales** del personaje. Un pasajero puede haber avanzado.
- Cualquier gesto del jugador detiene la vuelta y le devuelve el control.

### Mirar otro lugar

Al arrastrar, la vista se separa del personaje. Un marcador con forma de persona y el texto «Aquí estás» queda en su sitio. Si sale de la pantalla, una flecha en el borde indica la dirección.

Lejos del personaje se puede acercar hasta A = 3 km. No se baja a la calle de otro lugar: eso exigiría cargar sus teselas y parecería un viaje. En ese límite la vista se frena con suavidad. Para ir hasta allá se usa el viaje normal.

Acercarse con el personaje a menos del 15 % del centro lleva a su calle.

## Cuándo se puede subir

| Situación | Qué pasa |
|---|---|
| A pie o en un vehículo detenido | Se sube |
| Pasajero de bus o taxi, o conducción automática | Se sube. El viaje sigue igual |
| Conduciendo a mano | La vista llega al límite actual y muestra «Detente para mirar más lejos». **No frena el vehículo** |
| Interior, agua, baile, fútbol, control de policía o caída | No se sube en la primera versión. Un texto corto dice por qué |

El bus usa una cámara en primera persona. Sale y vuelve con la misma disolución, sin atravesar el techo.

Si durante la mirada hay un golpe, una parada o una señal de policía, aparece el aviso normal con **Volver**. La cámara no baja sola.

## Lo que se mueve

### Personas y mercancía

| | Personas | Mercancía |
|---|---|---|
| Forma | Dos puntos redondos juntos | Una caja cuadrada con una muesca |
| Lado de la vía | Derecho, según su sentido | Derecho, por fuera de las personas |
| Cantidad | 1, 2 o 3 marcas por grupo: 1 a 9, 10 a 99, 100 o más | Igual |
| Dirección | Avance y una punta al frente | Avance y una punta al frente |
| Espera | Grupo quieto junto al nodo | Cajas apiladas junto al nodo |

- De lejos, el avance muestra dirección, no velocidad. A escala real, un camión a 60 km/h tardaría minutos en cruzar un píxel. Todas las marcas avanzan a 24 px/s.
- Con A menor de 45 km, cada lote en camino se dibuja una vez, en su posición real dentro del tramo.
- Las marcas de un grupo no se pueden contar como personas ni como camiones. Al apuntar sale el total: «Café: 24».
- Como máximo hay 300 marcas en pantalla. Si no caben, se agrupan; la cantidad total se conserva.
- No se muestran otros jugadores ni sus recorridos.

### Clima

| Estado | De lejos | Con movimiento reducido |
|---|---|---|
| Nublado | Masa de nubes con sombra | Igual, quieta |
| Lluvia | Trazos inclinados bajo la nube | Trazos fijos |
| Niebla | Bandas horizontales | Bandas fijas |
| Tormenta | Nube, trazos y un rayo dibujado, sin destellos | Igual, quieta |

Las nubes avanzan con el viento. `windDir` viene de un servicio meteorológico, que indica **desde dónde** sopla: con 70 grados las nubes van hacia 250.

Una nube nunca tapa del todo un cierre ni el marcador del personaje.

### Cierres

Un cierre se reconoce por tres señales a la vez, ninguna basada en el color:

1. **La vía se interrumpe:** hay un hueco en la línea y el resto del tramo queda discontinuo.
2. **Una barrera la cruza:** dos postes y una barra, siempre derechos en pantalla y de 24 px como mínimo.
3. **El movimiento responde:** la carga se acumula antes del cierre o sale por el desvío.

La tercera señal sigue las reglas de #159: nadie entra en el tramo cerrado, pero quien ya estaba dentro termina de cruzarlo. Por eso primero se vacía y luego crece la espera. Al reabrir, la barrera se va y la fila avanza a su ritmo.

No hay lista, panel ni leyenda. Al apuntar o enfocar la barrera aparece una sola etiqueta: «Vía cerrada», con el motivo solo si la simulación lo da.

Si dos cierres quedan a menos de 32 px, se dibuja una barrera con el número al lado.

## Controles

| Acción | Ratón y teclado | Táctil | Mando |
|---|---|---|---|
| Alejar | Rueda o `-` | Juntar dos dedos, o mantener el botón **Alejar** | Mantener cruceta arriba |
| Acercar | Rueda o `+` | Separar dos dedos, o mantener **Acercar** | Mantener cruceta abajo |
| Mirar alrededor | Arrastrar con el izquierdo, flechas o WASD | Arrastrar con un dedo | Palanca izquierda |
| Saber qué es algo | Pasar por encima, o Tab | Tocar | Retícula central |
| Volver | Botón, Esc | Botón **Volver** | B |

- En la calle la rueda se comporta como hoy. Después, cada muesca duplica A: unas 14 desde el límite actual a pie hasta el país.
- `+` y `-` se leen por el carácter, no por la posición de la tecla, para que sirvan en teclados distintos.
- Los botones táctiles miden al menos 48 px y respetan los bordes seguros. De lejos se ocultan el volante y los pedales.
- M y el menú siguen funcionando. Abrirlos cierra la mirada sin cambiar nada.
- Al cambiar de modo hay que soltar y volver a pulsar. Una palanca inclinada no debe arrancar el vehículo al volver.

### Las entradas no deben llegar al juego

Esta es la forma más fácil de romper la regla 1. En la base actual:

- `src/drive/automatic.js` cancela la conducción automática si recibe acelerador, freno, giro, freno de mano, reinicio o salida. Mover el mapa con WASD la detendría y **cambiaría el tiempo de viaje**.
- En `src/modules/game.js` la cruceta derecha inicia o detiene el piloto.
- B, F, E y los gatillos también tienen efectos en el mundo.

Mientras se mira lejos, la entrada se reparte antes de llenar `ctx.input`: el juego recibe valores neutros y la vista recibe el resto.

## Movimiento reducido

Con `prefers-reduced-motion` no hay vuelo. Hay cuatro paradas: **Calle, Ciudad, Región y País**, con A de 3 km, 45 km y país completo para las tres últimas. Cada paso es un fundido de 150 ms, sin zoom ni giro.

Las marcas, nubes y lluvia quedan quietas. La dirección se lee por la punta y los cierres por el hueco, la barrera y la espera. Arrastrar sigue directamente al dedo, sin inercia. El cambio de preferencia se aplica sin recargar.

## Lectores de pantalla

Una región de estado, sin recuadro visible, describe la vista cuando se detiene:

> «Región de Medellín. Una vía cerrada. Hay carga esperando. Tu personaje sigue en Bogotá».

Tab recorre, en orden: Volver, los cierres visibles, las esperas y las ciudades con nombre.

## El mapa ligero

Las 9.301 teselas QTS1 son para recorrer el terreno. Para mirar el país se necesitan archivos aparte, generados de antemano:

| Pieza | Contenido | Límite propuesto, comprimido |
|---|---|---:|
| Nacional, una sola | Costa, frontera, relieve simple, ríos, vías principales y ciudades. Tolerancia de 250 m | 300 KB |
| Hoja de 1 x 1 grado | Vías principales y secundarias, agua y manchas urbanas. Tolerancia de 15 m | 150 KB |

- Con A de hasta 45 km, la pantalla toca como máximo **4 hojas** en los dos formatos.
- Una subida completa pide como máximo 5 archivos y 900 KB. El nacional se pide primero.
- Al mirar otros lugares, las hojas se piden solo cuando la vista lleva 300 ms quieta. Dos descargas a la vez y ocho hojas en memoria.
- **Mirar nunca pide teselas QTS1.** El cargador actual ya sigue a `ctx.player`, no a la cámara. Hay que conservarlo.
- Cerca del personaje se usan las vías ya cargadas. La hoja no se dibuja debajo, para no ver líneas dobles. En la unión se acepta un desfase de 8 px.
- Si falla una hoja, se mantiene el mapa nacional y aparece «Sin detalle aquí». Si falla el nacional, la vista no pasa de la calle y el juego sigue.

A 45 km, la tolerancia nacional equivale a unos 2 px en el teléfono y 4 px en escritorio. Aún no se sabe si una hoja de Bogotá cabe en 150 KB: es lo primero que se debe medir.

### Una sola referencia

San Andrés y el continente usan hoy metros con orígenes y escalas distintos. El mapa usa el marco nacional y convierte la isla con su longitud y latitud. La diferencia de escala es del 1,75 %. Se ancla en el personaje, así que no salta nada en el centro al cambiar de un dibujo al otro.

El mapa se dibuja con cámara propia y coordenadas relativas al centro. La cámara del juego llega a 16 o 30 km, no a los miles que harían falta aquí.

## Presupuesto móvil

| | Límite del juego | Mapa ligero, propuesta |
|---|---:|---:|
| Llamadas de dibujo | 120 | 25 |
| Triángulos | 600.000 | 80.000 |
| Memoria | 250 MB en total | 20 MB adicionales |
| Fotograma guardado, nivel medio | | 2,1 MB, se libera tras disolverse |

Las marcas van en instancias. No se reconstruye geometría en cada fotograma.

El rendimiento también protege la regla 1. El bucle limita cada paso a 0,1 s: si un fotograma tarda más, el mundo pierde tiempo y el viaje dura más para quien juega. Ningún fotograma de la transición debe pasar de 100 ms.

## Qué necesita de los demás

| De | Necesita | Hoy |
|---|---|---|
| #127 | Archivo nacional y hojas ligeras, con fuente, fecha y licencia por archivo | No existen |
| #127 | Nombre estable para cada tramo y su línea en el mapa | No existe para la red de carga |
| #159 | `lotes`, `red` y `cierres`, solo para leer | `src/carga/logistica.js` en la PR #210, `d35de29`. Red ficticia y sin coordenadas |
| #159 | Relación entre un turno y el reloj del juego | Sin definir |
| Viajes | Viajeros agregados por tramo y sentido, sin identidades | No encontré ningún módulo que los ofrezca |
| Clima | Estado por zona, calculado con el reloj del juego | Un solo estado en la isla. El continente no inicia clima |
| Cámara | Ceder y recuperar el control; alcanzar 200 m también a pie | Hoy llega a 126 m a pie en escritorio y 151 m en teléfono |
| Entrada | Separar las entradas de la vista y del juego | No existe |

`proyectar(lotes, cercanos)` de #159 ya sirve para los dos niveles: agrupa lo lejano y entrega la fracción del tramo de lo cercano. `enNodo` da las esperas. Es una función de lectura y conserva las cantidades.

Hasta que existan viajeros agregados o clima por zona, esas capas quedan vacías. No se rellenan con movimiento decorativo.

### Lo que guarda la vista

```js
{ A: 45000, centro: null }                 // sigue al personaje
{ A: 45000, centro: { lon: -75.57, lat: 6.25 } } // mira otro lugar
```

No se guarda en la partida ni se envía por la red. Al recargar, el jugador está en la calle.

## Orden para construir

1. **Mapa gris.** Archivo nacional y hoja de Bogotá, medidos en un teléfono. Si no caben, se revisan los límites antes de seguir.
2. **Entrada separada** y prueba de que mirar no cambia nada.
3. **Subir y volver** sin flujos ni clima. Comprobar aquí si se siente como un solo movimiento.
4. **Cierres y carga** con la red ficticia de #159.
5. **Personas y clima**, cuando la simulación los ofrezca.
6. Movimiento reducido, mando y lector de pantalla se prueban desde el paso 3, no al final.

## Fuera de alcance

Elegir destino, viajar desde esta vista, ver calles de otro lugar, añadir fuentes reales de tráfico o clima, mostrar a otros jugadores y cambiar cierres.

## Decisiones para Sander

- **¿El mundo sigue mientras se mira?** Se propone que sí. Con pausa no se verían los flujos y una sala compartida tampoco podría detenerse.
- **¿Impedir la subida al conducir a mano?** Se propone que sí, sin frenar el vehículo.
- **¿Limitar la mirada lejana a 3 km?** Se propone que sí. Bajar a cualquier calle sería otra función, con otra carga.
