# Lugares de Colombia, candidato local

La escena continental acepta `?lugar=bogota&lugares=URL` con la raíz de `lugares/v1/`. La URL admite un servidor local. Sin el parámetro se usa `URL_LUGARES`, inicialmente vacío. Con la constante vacía no se pide la capa. El parque Simón Bolívar conserva sus propias actividades y omite las fachadas nacionales dentro del perímetro. La firma de este candidato está fijada en `src/lugares/inicio.js`. No hay publicación ni activación por defecto. Datos derivados © OpenStreetMap contributors y Google Open Buildings v3, ODbL 1.0. Fuente: 30 de diciembre de 2026. No se afirma que ningún lugar esté abierto, en servicio hoy o sea seguro.

En la vista del país, **Lugares de Colombia** busca por nombre, formato, red, etiqueta o municipio. Elegir un resultado marca un destino y muestra la distancia; no calcula un itinerario. `E` para bajar del vehículo, `F` o botón para entrar junto a una puerta y `Esc` o **Salir** para volver. Caminar con WASD, girar con flechas o usar los controles táctiles. Los muebles producen obstáculos con las mismas matrices de la escena. El campo es una escena de visita, no una simulación de fútbol.

Los pagos se registran en la partida de Quyca, no en un monedero nuevo. El agua entra en el inventario con `checkout`. Comer utiliza los precios de pan y jugo y los consume con `consume`; esta rama tiene energía pero no un medidor de hambre independiente. El alojamiento usa `pay`, la transición de `night` a las 07:00 y recupera energía. No hay combustible ni depósito en el estado del vehículo, por lo que la estación se puede visitar sin cobrar por litros ficticios. No se tocan las salas de San Andrés.

## Reproducción

En `quyca-lugares` seguir el README para generar y verificar los datos. En esta copia del juego:

```sh
npm run build
node --test test/lugares.test.mjs
GALERIA=1 node test/lugares-local.mjs "$T/mapa/mapa/v2026-12-30" "$T/edificios/edificios/v1" "$DATOS/lugares/v1" "$T/galeria" "$T/vias/vias/v1"
node test/lugares-local.mjs "$T/mapa/mapa/v2026-12-30" "$T/edificios/edificios/v1" "$DATOS/lugares/v1" "$T/fotos" "$T/vias/vias/v1"
node test/lugares-memoria.mjs "$T/mapa/mapa/v2026-12-30" "$T/edificios/edificios/v1" "$DATOS/lugares/v1" "$T/fotos" "$T/vias/vias/v1"
```

La prueba sirve `dist` por loopback y entrega a Chrome los bytes locales de las tres versiones. Selecciona puertas reales del archivo, coloca al jugador junto al acceso y usa la función de entrada del juego. No conduce entre municipios. También prueba la tecla F, compra sin conexión, salida, doce ciclos por perfil, recolección de memoria y consulta del catálogo nacional. No hay teselas inventadas. El tiempo incluye dos cuadros de animación tras pedir la entrada, no la descarga previa de una ciudad. El perfil de 390 × 844 es emulación en Chrome, no un teléfono físico. La memoria comunicada es el heap de la página después de recoger basura, no el proceso entero, GPU ni todos los trabajadores.

## Criterios y límites

`GALERIA=1` recorre los 28 formatos visitables y toma vistas de la calle a 1,65 m y de la sala en los dos perfiles. `GALERIA=1280` repite solo la galería horizontal. No ejecutar `npm run build` mientras esté sirviendo la página. La prueba nacional toma candidatos de la capa base y puede pasar al siguiente si la protección o el recorte impiden una entrada. Registra cada rechazo, exige veinte municipios con cinco clases y verifica movimiento, tiempo, presupuesto, compra sin conexión y doce ciclos de entrada y salida. Los archivos de búsqueda se leen por región con una caché de dos archivos. No se descargan las teselas para buscar.

El objeto de la fachada se selecciona una vez por huella visible. A una tienda dentro de un centro comercial no se le asigna un frente de calle. Una referencia de puerta no equivale a un acceso activo. Si el bloque no ha llegado al nivel de detalle del anillo de colisión o si esa huella se descartó al ajustar vías, no se puede entrar. Sin volumen confirmado se conserva la búsqueda, sin inventar una casa. Las formas de fachada se agrupan por barrio en un lote de cajas con colores por instancia y una malla de rótulos. No se reconstruyen edificios históricos ni marcas. Algunos volúmenes se ven todavía como relieves: patios, terrazas, bombas y cargue no son espacios independientes de juego. Los usos de un centro de salud y de sus dependencias son ficticios.
## Comercio, memoria y medición

La variante viene del valor `shop` del extracto, no de las palabras del rótulo. Las tiendas no alimentarias no ofrecen agua ni comidas. `comercio` es una tienda neutra. Las vitrinas y el inventario visual comparten `muestra`; los colores, luces y materiales de fachada son sustituibles en `materiales.js`. En continente se omiten la entrada trapezoidal y la veranda genéricas para que no tapen el frente comercial. No se modifican las salas de la isla.

El ensayo `lugares-memoria.mjs` requiere las cuatro fuentes locales y sirve sus bytes en loopback. Toma tres muestras después de cargar y dibujar cada zona. Mide mediante CDP las memorias de la página y de cada trabajador (heap, embedder y backing storage), más los lotes de geometría registrados en `world.bytes`. No equivale al RSS ni al uso total de VRAM. En Barranquilla se usa un corredor comercial próximo al centro, pues el punto de llegada histórico queda sin frentes en 150 m. Se exige que haya rasantes y bloques ampliados. En el parque se exige además que no haya frentes nacionales dentro del borde. `CANAL=chromium` permite ejecutar los ensayos con Chromium de pruebas.

Las teselas de lugares conservan una proyección compacta en celdas de 320 m. Al cruzar una celda se abren la actual y sus ocho vecinas, sin repetir una descarga. Las consultas nacionales usan sus propios archivos. El mapa de búsqueda incluye lugares que no cuentan con puerta visitable.
## Control de publicación y visibilidad

La fuente aprobada sustituye cualquier nombre personal o dudoso de una consulta por su especialidad antes de crear las teselas y los seis índices de búsqueda. La aplicación usa ese mismo texto en el atlas, el botón y la sala. No registrar denominaciones descartadas. La revisión de todas las consultas se ejecuta en el repositorio de datos con `privacidad.py`.

La prueba de memoria exige ≤205 MB para el parque, ≤215 MB para los otros centros y ≤120 llamadas en móvil. Los anillos que se recuperan exactamente en décimas de metro desde el origen usan enteros de 32 bits en el trabajador; los demás conservan la precisión original. Las claves viales se reconstruyen al recibir los bloques sin modificar la línea ni el perfil. Se conserva el índice de calles con árboles para despejar el frente visible y volver a colocar las copas al descargarlo; la colisión omite el mismo tronco.

Para la galería, ejecutar primero `node estaciones.mjs "$JUEGO" "$T"` en el repositorio de datos y pasar `ESTACIONES="$T/estaciones.json"` junto con `GALERIA=1`. La comprobación nacional usa relieve, vías y huellas de referencia. No asigna un surtidor donde no hay un volumen; la decisión se vuelve a comprobar en tiempo de juego con las colisiones y pendientes cargadas. El total por variante es una estimación geométrica, no un inventario de instalaciones reales.
## Usar la búsqueda como fuente sin iniciar la escena

El punto de entrada de la interfaz es `fuente(url, firma).consultar(texto)`, de `src/lugares/carga.js`. Instanciar una fuente por componente y reutilizarla. La URL es la raíz versionada, no la del archivo. Usar la misma firma SHA-256 que `visitas` en `src/lugares/inicio.js`. Si la URL está vacía, omitir esta fuente. No hace falta crear una escena, llamar a `ver` ni abrir una tesela.

```js
import { fuente } from '../lugares/carga.js';

export function buscador(url, firma) {
  const capa = url ? fuente(url, firma) : null;
  let turno = 0;
  return async (texto) => {
    const actual = ++turno;
    if (!capa || !texto.trim()) return [];
    const filas = await capa.consultar(texto);
    return actual === turno ? filas : [];
  };
}
```

La función pura `buscar(filas, texto)` acepta filas regionales ya descomprimidas. `consultar` la llama por región y devuelve hasta 30 objetos `{nombre, formato, municipio, x, z, restringido, estado, red, id}`. Los términos se combinan sin distinguir tildes ni mayúsculas. `x,z` son metros del mundo continental. No sugerir entrada ni viaje directo para sitios restringidos. Mostrar el nombre con `textContent`. Descartar respuestas obsoletas y distinguir el rechazo por red o firma de una consulta sin coincidencias. No cargar un segundo catálogo al abrir el mapa.
