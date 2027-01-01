# Colombia continental, versión preliminar

`?lugar=bogota` arranca otra escena. No inicia red, tráfico, misiones, interiores, policía, bus ni mar de la isla. Comparte controles, cámara, modelos, materiales y la lectura del vehículo; guarda la posición aparte. Los viajes preparan un grupo independiente y lo intercambian solo cuando hay un punto seguro; el cruce de una frontera es continuo.

`?mapa=` selecciona el directorio del índice (por defecto `./data/teselas/`). El transporte de archivos sueltos se separa del lector QTS1. Índice fijo por sesión, caché acotada por SHA-256 y comprobación incluso al leer del disco. Cada tesela activa tiene un trabajador cancelable. Primero relieve y costa, luego vías y por último edificios, zonas y vegetación. Se piden bloques cercanos, no mallas nacionales. El hilo principal incorpora lotes por fotograma y libera geometrías y trabajadores con margen de salida.

Coordenadas en metros respecto al punto de llegada, anclas por bloque para los vértices. Los bordes conservan todas las muestras al simplificar. La física consulta el DEM completo y las geometrías próximas sin depender del detalle visual. Las vías enlazan por identificador de 64 bits y extremo nacional en decímetros. Antes de un bloque ausente se limita la velocidad según la distancia de frenado.

Fuentes: © colaboradores de OpenStreetMap (ODbL 1.0), Copernicus GLO-30 y Natural Earth (dominio público). Véanse `data/teselas/indice.json` y `docs/TESELAS.md`. En zonas rurales faltan casas y la costa de Cartagena es aproximada.
