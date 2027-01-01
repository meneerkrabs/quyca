# Lugares de Colombia, candidato local

La escena continental acepta `?lugar=bogota&lugares=URL` con la raíz de `lugares/v1/`. La URL admite un servidor local. Sin el parámetro no se pide la capa. La firma de este candidato está fijada en `src/lugares/inicio.js`. No hay publicación ni activación por defecto. Datos derivados © OpenStreetMap contributors y Google Open Buildings v3, ODbL 1.0. Fuente: 30 de diciembre de 2026. No se afirma que ningún lugar esté abierto, en servicio hoy o sea seguro.

En la vista del país, **Lugares de Colombia** busca por nombre, formato, red, etiqueta o municipio. Elegir un resultado marca un destino y muestra la distancia; no calcula un itinerario. `E` para bajar del vehículo, `F` o botón para entrar junto a una puerta, flechas del panel para avanzar, retroceder o mirar, `Esc` o **Salir** para volver. Las salas usan `room`, `workshop` y `dispose` de San Andrés. El campo es una escena de visita, no una simulación de fútbol. Los saldos de visita, compras, comidas, horas y litros son locales a la sesión continental. No se escribe la partida de la isla ni se simula consumo de combustible en carretera.

## Reproducción

En `quyca-lugares` seguir el README para generar y verificar los datos. En esta copia del juego:

```sh
npm run build
node --test test/lugares.test.mjs
node test/lugares-local.mjs "$T/mapa/mapa/v2026-12-30" "$T/edificios/edificios/v1" "$DATOS/lugares/v1" "$T/fotos"
```

La prueba sirve `dist` por loopback y entrega a Chrome los bytes locales de las tres versiones. Selecciona puertas reales del archivo, coloca al jugador junto al acceso y usa la función de entrada del juego. No conduce entre municipios. También prueba la tecla F, compra sin conexión, salida, doce ciclos por perfil, recolección de memoria y consulta del catálogo nacional. No hay teselas inventadas. El tiempo incluye dos cuadros de animación tras pedir la entrada, no la descarga previa de una ciudad. El perfil de 390 × 844 es emulación en Chrome, no un teléfono físico. La memoria comunicada es el heap de la página después de recoger basura, no el proceso entero, GPU ni todos los trabajadores.

## Qué falta comprobar

Los indicadores de acceso se calculan desde geometría, no desde una inspección del negocio. Se adapta la fachada al anillo de colisión ya recortado; si ese edificio no se carga se usa un rótulo, no una casa ficticia. En las esquinas el rótulo puede quedar al lado del campo visual. Los templos, estadios y estaciones de servicio necesitan una silueta exterior mejor que el rótulo y el marco. Las habitaciones son variaciones de una sala, con recorrido por el pasillo. La muestra geométrica no demuestra que el negocio ocupe el edificio correcto. No publicar como inventario comercial ni como información de seguridad.
