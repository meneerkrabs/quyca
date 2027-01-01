# La plaza: primer lugar jugable

Diseño para #189, consultado el 1 de enero de 2027. Es una propuesta: todavía no hay escena, código de juego ni mediciones de rendimiento. Las fuentes `[F1]` y siguientes están en [Productos y fuentes](PRODUCTOS.md#fuentes-y-condiciones).

## Decisión

La primera versión es **Plaza La Madrugada**, una plaza cubierta ficticia en Bogotá. Toma el ritmo de Paloquemao, no su plano, sus puestos ni sus comerciantes. Así se puede jugar sin fingir un lugar que no hemos levantado ni consultado.

- **Promesa:** en diez minutos reales, una papa baja del camión, pasa por tus manos y termina en un plato que alguien se come.
- **Entrada:** desde el menú y en solitario, como la Plaza de Bolívar. Más adelante se conecta con el mapa. Paloquemao queda en 4,616° N, fuera de la tesela de muestra de La Candelaria (4,5° a 4,6° N).
- **Personas, nombres y precios:** ficticios. No hay marcas ni logotipos.
- **Qué se siente:** primero frío y prisa; después desayuno y conversación; al final, agua en el piso y cortinas que bajan.

### Espacio

Una nave de 24 × 36 m, sin escalones en la entrada pública. Son medidas de juego.

| Zona | Qué hay | Qué se hace |
|---|---|---|
| Patio | Un camión, báscula y carretillas | Recibir, pesar y descargar |
| Pasillo central | 3 m libres, piso mojado a ratos | Llevar carga y ceder el paso |
| Puestos | Doce: papa, plátano y yuca, fruta, verdura, hierbas, flores, granos, queso y cuatro variables | Comprar, probar, conversar y vender |
| Cocina | Dos fogones, barra y cuatro mesas | Pelar, servir y comer |
| Salida | Canastillas vacías y residuos separados | Despachar, recoger y cerrar |

El patio tiene un cruce marcado. El pasillo de carga no pasa por las mesas.

## Un día en la plaza

La hora de Paloquemao para el público es de 4:30 a. m. a 4:30 p. m. de lunes a sábado, y hasta las 2:30 p. m. domingos y festivos [F5]. En Corabastos, otra plaza, un trabajador cuenta que llega a las cuatro de la mañana [F14]. Lo que pasa antes de abrir y el orden de las tareas son diseño del juego.

| Hora | Qué cambia en la plaza | Qué puede hacer el jugador |
|---|---|---|
| 02:30 | Luces del patio, tinto y pocas voces | Ponerse guantes y saludar a Ovidio |
| 03:00 | Llega el camión de papa | Contar bultos y comparar con la planilla |
| 03:30 | Descargue y primer arrume | Empujar la carretilla y pedir paso |
| 04:30 | Abren las puertas y las flores ocupan la entrada | Armar el puesto o comprar temprano |
| 05:30 | Entran cocineras y tenderos | Despachar pedidos y revisar el peso |
| 07:00 | Desayuno, se llenan las mesas | Servir, comer y oír historias |
| 09:00 | Público de barrio, pasillos llenos | Probar fruta, regatear y pedir la ñapa |
| 11:00 | Se recoge la zona de flores | Ayudar a despejar la entrada |
| 12:00 | Ajiaco y almuerzo | Cocinar o llevar un pedido |
| 14:30 | Bajan las ventas; domingo y festivo se cierra aquí | Comprar lo que queda con descuento |
| 15:30 | Se separa lo bueno, lo magullado y lo dañado | Guardar, cocinar o mandar a compost |
| 16:30 | Cierra el público de lunes a sábado | Terminar la última compra |
| 17:00 | Piso lavado, carretillas amarradas y cortinas abajo | Salir; la escena se vacía por completo |

La administración anuncia flores hasta las 11:00 a. m. [F5]. Una crónica de Radio Nacional de 2019 daba venta al aire libre de 3:30 a. m. a 1:30 p. m. [F6]. El juego usa el dato de la administración.

Los domingos y festivos las tareas de recoger y lavar se adelantan dos horas y la escena queda vacía a las 15:00.

**Entrar a cualquier hora.** Si la cadena de la madrugada ya pasó, hay un turno corto de puesto, cocina o cierre. En solitario, «Madrugar» ofrece esperar hasta las 02:30 del día siguiente. Con amigos nadie adelanta el reloj por su cuenta.

## Del camión al plato

Con `clock.rate = 24`, una hora del juego dura 2 minutos y 30 segundos.

| Juego | Tiempo real | Lugar | El mismo lote | Acción |
|---|---|---|---|---|
| 03:00 | 0:00 | Camión | 20 bultos cerrados, 240 kg | Contar y firmar la llegada |
| 03:30 | 1:15 | Patio | Los mismos 20, pesados | Descargar y revisar |
| 04:30 | 3:45 | Puesto de Nubia | 12 para vender; 8 con otro destino | Acomodar y abrir |
| 05:30 | 6:15 | Cocina de Marlén | 2 bultos recibidos | Entregar y recibir firma |
| 06:00 | 7:30 | Fogón | Papa lavada y cortada | Cocinar por turnos |
| 07:00 | 10:00 | Mesa | Un caldo de papa servido | Llevarlo, comer o invitar |

La carga viene de Une. El DANE lo nombra entre los municipios de Cundinamarca con más cosecha de papa criolla en la semana del 14 al 20 de noviembre de 2026 [F1]. El camión, la finca y el viaje son ficticios. El caldo del desayuno es invención del menú. Al mediodía otra parte del lote va al ajiaco, que lleva papa criolla, pastusa y sabanera en una receta contada por una cocinera de plaza a la Alcaldía de Bogotá [F13].

### Cómo se sigue sin perder nada

El lote lleva una cinta amarilla visible y un identificador. Cambia de lugar, nunca se copia: `camión`, `patio`, `puesto`, `cocina`, `plato`, `vendido` o `compost`. Al dividirlo, las partes suman el total. Cada entrega se guarda una sola vez, junto con el dinero, mediante `ctx.inventory.change`. Si se recarga la página, el jugador vuelve a la última entrega confirmada.

Los bultos visibles son una representación de las cantidades guardadas. Ninguna tarea depende de encontrar una malla en el piso.

## Reparto del lote

Cada bulto pesa 12 kg en el juego.

| Destino | Bultos |
|---|---|
| Puesto de Nubia | 12 |
| Cocina de Marlén | 2 |
| Tienda de barrio | 5 |
| Dañado, a compost | 1 |
| Total | 20 |

### Cargar con cuidado

La Resolución 2400 de 1979 fija un máximo de 25 kg al levantar carga compacta para hombres y 12,5 kg para mujeres. Al hombro son 50 kg y 20 kg [F7]. En Corabastos se reportan bultos de hasta 50 kg [F14]. El juego usa 12 kg para todos, carretilla y ayuda entre dos. No premia cargar más ni correr. El oficio se muestra con pago acordado antes de empezar, descanso y técnica. Una espalda lesionada no es un chiste.

## Juego en el puesto

**Comprar.** El precio se ve antes de decidir. La báscula queda a la vista de ambos.

**Regatear.** Hay una sola contraoferta. Comprar más, volver otro día o escoger producto maduro da razones para bajar hasta un 10 %. Insistir después del «no» termina la negociación, sin castigo.

**La ñapa.** Es un poquito más después de comprar; también se le dice vendaje o encime [F20]. Se puede pedir una vez y la persona puede decir que no. No cambia el precio ni es obligación.

**Probar.** Solo cuando alguien lo ofrece. Nubia recuerda si se pagó, se cumplió un pedido o se devolvió una canastilla.

**Trabajar.** Cuatro turnos, con pago fijo del juego: cargar ($12.000), vender ($10.000), cocinar ($11.000) y repartir ($9.000). Duran entre dos y cuatro minutos reales.

## Comprar para revender

Una canastilla de 10 kg de papa criolla cuesta $24.000 del juego. Se puede vender en la tienda de barrio, ya con el transporte incluido.

| Día | Kilos buenos | Precio por kilo del juego | Resultado |
|---|---|---|---|
| El mismo día | 10 | $3.200 | 8.000 |
| Al día siguiente | 8 | $3.100 | 800 |
| Al tercer día | 5 | $2.800 | -10.000 |

El deterioro está exagerado para que se entienda en una partida; no es consejo para guardar papa. Antes de comprar se muestra el peor resultado. La cocina siempre recibe lo maduro a cambio de un plato, así que perder no deja al jugador bloqueado.

**Si se cierra una vía (#162).** El precio de mayorista del producto afectado sube un 25 %, llega la mitad y el tablero dice por qué. Quedan otro producto y el trabajo de la cocina. Al abrirse la vía, vuelve el precio normal con el siguiente camión. El DANE describe que los cierres de la vía al Llano repercuten sobre todo en Corabastos [F3]. El 25 % es una decisión de juego.

## Gente y diálogos

Todos son personajes ficticios. Estos textos del mundo van siempre en español. Se muestran de a una frase, se pueden adelantar y ninguna información depende solo del sonido.

### Ovidio, descargue

> **Ovidio:** Buenos días. Primero el tinto, después los bultos.
>
> **Jugador:** ¿Cuántos llegaron?
>
> **Ovidio:** Veinte. Cuéntelos conmigo, que la planilla no carga nada.
>
> **Jugador:** Yo puedo con dos.
>
> **Ovidio:** Y mañana no puede con ninguno. Uno a la vez, en la carretilla.

Al cruzar el pasillo: «¡Permiso, que voy cargado!». Si el jugador se aparta: «Gracias, vecino». También existe «vecina»; sin dato, se usa «Muy amable».

### Nubia, puesto de papa

> **Nubia:** ¿Para sopa o para freír?
>
> **Jugador:** Para sopa.
>
> **Nubia:** Entonces esta, que se desbarata y espesa. ¿Cuánto le pongo?
>
> **Jugador:** Un kilo. ¿En cuánto me lo deja?
>
> **Nubia:** En el precio que ve. Si lleva tres, le rebajo.
>
> **Jugador:** Llevo tres. ¿Y la ñapa?
>
> **Nubia:** Mire pues, aprendió rápido. Van dos papitas más.

Si no hay ñapa: «Hoy no me da, pero le escogí de la buena».

### Marlén, cocina

> **Marlén:** ¿Esa papa es la de Nubia?
>
> **Jugador:** Recién descargada.
>
> **Marlén:** Recién descargada y llena de tierra. El lavaplatos queda allá.
>
> **Jugador:** ¿Ya puedo probar?
>
> **Marlén:** Cuando pele la última. Así nadie se me vuela.

Al servir: «Siéntese. El caldo no se toma corriendo».

### Rosalba, hierbas

> **Jugador:** ¿Esto para qué sirve?
>
> **Rosalba:** Para que huela bueno el caldo. Si está enfermo, vaya donde el médico.
>
> **Jugador:** ¿Y esta?
>
> **Rosalba:** Esa es guasca. Sin ella, el ajiaco queda triste.

### Yeison, camión

> **Jugador:** ¿Estuvo pesado el viaje?
>
> **Yeison:** Pesada la papa. El viaje estuvo largo.
>
> **Jugador:** ¿Ya se va?
>
> **Yeison:** Primero me firman y me dan desayuno. En ese orden no, al revés.

### Cierre

> **Nubia:** Lo magullado para la cocina, lo dañado al compost.
>
> **Jugador:** ¿Y esta que quedó solita?
>
> **Nubia:** Esa es su ñapa por ayudar. Nos vemos mañana.

## Sonido

Todo se genera en el navegador con ruido filtrado, golpes y tonos propios, como en `src/interiors/sounds.js`. No se usan grabaciones, canciones, jingles de radio ni pregones copiados de una persona real.

| Sonido | Cómo se hace | Cuándo | Señal visual |
|---|---|---|---|
| Camión | Zumbido grave de 45 a 70 Hz con ruido; baja al apagar | 03:00 y salida | Luces y aviso «Llega carga» |
| Bulto | Golpe de 90 Hz y roce corto | Al apoyar la carga | Polvo leve |
| Carretilla | Ruido a pulsos según la velocidad | Al moverla | Flecha de paso |
| Báscula | Resorte breve y clic | Al pesar | Número estable |
| Cuchillo | Golpes suaves e irregulares | Cocina | Animación |
| Olla | Burbujas de ruido filtrado | 06:00 a 14:00 | Vapor |
| Gente | Murmullo sin palabras, más o menos denso | Según la gente presente | Personas conversando |
| Lluvia en el techo | Ruido con gotas separadas | Según `weather` | Lluvia afuera |
| Cortina | Tableteo descendente y golpe | Al cerrar cada puesto | Cortina en movimiento |
| Radio del puesto | Patrón propio de `src/baile/music.js`, bajo y filtrado | 07:00 a 15:00 | Radio encendida |

Los pregones aparecen como texto junto a quien habla: «¡Papa fresquita de Une!», «¡Siga, pregunte sin compromiso!» y «¡Últimos ramos, que ya recogemos!». Son frases originales. En la primera versión no se sintetizan voces.

Como máximo suenan ocho fuentes a la vez; gana lo más cercano. El ambiente baja cuando alguien habla. La radio y el ambiente tienen volumen separado. Al salir se detiene y cierra el audio. Con `?test`, la prueba usa un `AudioContext` simulado, porque el juego no tiene sonido en ese modo.

## Imagen, acceso y rendimiento

- Luz fría en el patio, cálida en la cocina y claraboyas después del amanecer.
- El frente de cada puesto muestra el producto, un cartel corto y el precio. El surtido se vacía por cantidades.
- Objetivo móvil de toda la escena: 120 llamadas de dibujo, 600.000 triángulos y 250 MB. Los modelos juntos tienen 45 llamadas y 250.000 triángulos, según [la arquitectura](../ARQUITECTURA.md#presupuesto).
- Propuesta para doscientas personas: 24 cercanas con modelo completo y 176 lejanas con el sencillo. La hora pico las reparte entre pasillo, patio, mesas y fila. Falta medirlo.
- Las mismas personas ocupan espacio y atienden en todos los niveles gráficos; cambia el detalle, no las reglas.
- Todo se puede hacer a pie o desde una silla de ruedas, con botones de 44 px y sin pulsaciones rápidas. La carretilla tiene una opción de ruta guiada.

## Otros mercados después

Comparten lote, báscula, puesto y cierre; cambian forma, surtido y ritmo.

| Tipo | Ejemplo | Qué lo hace distinto | Antes de construir |
|---|---|---|---|
| Plaza con cocinas | La Perseverancia, Bogotá [F21] | Se va sobre todo a comer | Confirmar horario: IPES y Alcaldía difieren el fin de semana |
| Plaza grande | Minorista, Medellín [F19] | Muchos pasillos, de 4:30 a. m. a 6:00 p. m. | Diseñar carga por zonas |
| Galería | Alameda, Cali [F10] | Frutas y cocina del Pacífico | Revisar el estado con #187 |
| Mercado de ciudad | Bazurto, Cartagena [F18] | Pescado, calor y comercio hacia la calle | Seguir el plan de traslado |
| Central y plaza | Potrerillo, Pasto [F2] | Papa y ulluco | Conseguir horario oficial |
| Mercado de un día | Silvia, Cauca, los martes [F8] | Llega de madrugada y se recoge tras el mediodía | Conversar con las autoridades y comerciantes misak, nasa y campesinos |
| Mercado campesino | Villa de Leyva, los sábados [F22] | Producto de las veredas | Confirmar sede y horas con la Alcaldía |
| Mercado de río | Leticia [F11] | La carga llega por el Amazonas | Consultar a comunidades y vendedores |

El mercado de Silvia y el de Leticia no se publican como decoración ni se inventan voces indígenas. Primero hace falta consulta y revisión real. No se venden animales silvestres ni objetos sagrados. Si una fuente los menciona, no entran al juego.

### Ubicaciones de partida

Búsqueda acotada en OpenStreetMap el 1 de enero de 2027, © OpenStreetMap contributors, ODbL 1.0 [F15]. Son puntos para revisar, no entradas comprobadas.

| Lugar | Objeto | Coordenadas |
|---|---|---|
| Paloquemao | [vía 713156703](https://www.openstreetmap.org/way/713156703) | 4.61628, -74.08403 |
| La Perseverancia | [vía 98937994](https://www.openstreetmap.org/way/98937994) | 4.61646, -74.06599 |
| Minorista | [vía 433081101](https://www.openstreetmap.org/way/433081101) | 6.25763, -75.57349 |
| Potrerillo | [vía 91405637](https://www.openstreetmap.org/way/91405637) | 1.19614, -77.27071 |
| Silvia | [vía 1372785767](https://www.openstreetmap.org/way/1372785767) | 2.60999, -76.37927 |
| Villa de Leyva | [nodo 13812639528](https://www.openstreetmap.org/node/13812639528) | 5.62953, -73.52011 |
| Leticia | [vía 678514589](https://www.openstreetmap.org/way/678514589) | -4.21567, -69.94469 |

Con esa búsqueda por nombre y `amenity=marketplace` no aparecieron Alameda ni Bazurto. Eso no significa que falten en el mapa.

## Orden de construcción y aceptación

1. **Lote y reloj, sin gráficos.** Pruebas: se conservan los 20 bultos, recargar no duplica pagos y se puede llegar tarde.
2. **Patio, un puesto y cocina.** Pruebas: la cadena completa se juega en unos diez minutos, también en 390 × 844.
3. **Día, diálogos y sonido.** Pruebas: se entiende sin audio y al cerrar (17:00, o 15:00 domingos y festivos) no quedan personas, sonidos ni bultos sueltos.
4. **Doscientas personas.** Pruebas: pasillo transitable y presupuesto móvil medido en teléfonos reales.
5. **Segundo mercado.** Pruebas: cambia el surtido sin escribir otra lógica y el mercado de un día desaparece en su fecha.

La primera versión está lista si alguien que no conoce el proyecto sigue la papa hasta el plato, sabe quién la trajo y puede explicar por qué el precio es ficticio.

| Punto de #189 | En este documento | Estado |
|---|---|---|
| Mercados visitables | Ubicaciones y tipos | Diseño; faltan dos puntos y revisar entradas |
| Producto del camión al plato | Cadena y lote | Diseñado; falta construir |
| Ocho regiones | [Tabla de productos](PRODUCTOS.md#productos-por-región) | Propuesta con fuentes |
| Mercado de un día | Silvia, martes | Día con fuente; falta consulta |
| Doscientas personas en móvil | Presupuesto propuesto | Sin medir |
| Nada flotando al cerrar | Cierre y prueba del paso 3 | Diseñado; falta construir |
