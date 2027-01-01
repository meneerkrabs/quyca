# Laboratorio solar de SJ-17 (solo pruebas, #14)

Desde la raíz, `python3 -m http.server 8014 --bind 127.0.0.1 --directory test/horizonte`. Abrir `http://127.0.0.1:8014/` en Chrome. Sin descarga de datos en tiempo de juego, guardado ni enlace desde el juego. No copiar a producción. `npm test` reconstruye `dist` y busca allí rutas, textos y muestras del perfil para detectar una inclusión accidental. `node test/horizonte.browser.mjs` y `node test/horizonte.browser.mjs --swiftshader` ejercitan la página aislada. El dibujo es Canvas 2D; la prueba comprueba el renderizador WebGL del navegador, no atribuye el dibujo a la GPU.

Ejecutar `npm test` antes de la prueba de navegador. Esta compara las rutas y el contenido de `dist` antes y después. Cada ejecución imprime su carpeta nueva `solar-*` dentro del temporal del sistema o de `SOL_CAPTURAS`. No se acepta `dist` ni sus subdirectorios, tampoco mediante enlaces. Las imágenes del laboratorio no entran en el artefacto de CI (`dist/schermen`) ni en Pages (`dist`).

## Qué se contrasta

Fotos simuladas del primer destello con encuadre fijo. La etiqueta de junio no cuadra con la imagen generada para diciembre. En la otra foto no se distinguen marzo y septiembre por dirección. Se comparan intervalos cerrados de ±1° por dirección, margen didáctico supuesto en #14, no una cota certificada ni una distribución estadística. Que se superpongan no confirma la fecha. Solo se ensaya un día por mes de 2026, no todas las fechas ni otros años.

Observador de referencia de la prueba de proyecto (informe 16, `verhaal-muisca/horizon.py`): esquina nororiental aproximada de la Plaza de Bolívar, WGS84 4,59845° N, 74,07560° O. No se levantó en campo. Ojos supuestos 1,70 m sobre la superficie interpolada del DSM. No se utiliza la maqueta de la plaza. Perfil v1: azimuts 50° a 130° desde el norte verdadero en sentido horario, cada 0,1°. Geodésicas WGS84 de 600 a 8200 m cada 20 m, interpolación bilineal entre centros del ráster y máximo de atan2(desnivel menos d²/(2R), d), R = 6371008,8 m. Se excluye el primer tramo para estudiar los cerros, no la visibilidad entre edificios. El DSM puede incluir techos y vegetación. No se modelan obstáculos cercanos, nubes ni refracción terrestre. El paso de muestreo no mejora la resolución de origen.

[Coordenadas solares aproximadas del USNO](https://aa.usno.navy.mil/faq/sun_approx), UTC como aproximación al tiempo universal. Primer segundo de 10:00 a antes de 13:00 UTC en que la elevación geométrica del centro más una corrección de refracción estándar de Sæmundsson y el semidiámetro alcanza el perfil interpolado al azimut del centro. No se aplica además el umbral convencional de salida sobre el plano. No se corrige la presión local ni se busca un contacto lateral del disco. Sin perfil válido no se da respuesta. En pantalla se redondea al minuto en America/Bogota.

| Fecha | Primer segundo UTC del modelo | Azimut |
| --- | --- | --- |
| 20 de marzo | 11:38:59 | 90,76° |
| 21 de junio | 11:46:22 | 66,99° |
| 23 de septiembre | 11:23:56 | 90,89° |
| 21 de diciembre | 12:02:43 | 115,49° |

Son cálculos, no mediciones. Septiembre redondea a las 06:24, no a las 06:25 de #14. No se ajustó el perfil a la tabla. Para reproducir la comprobación independiente ejecutar `python3 test/horizonte/contraste.py` con PyEphem 4.2.1: ángulos del centro en cuatro instantes UTC fijos, sin refracción, tolerancia de prueba 0,02° por componente. No valida el DSM ni la atmósfera.

## Procedencia

`perfil.json` contiene URL, fecha de modificación del objeto AWS, SHA-256 del TIFF, [licencia](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf), aviso y exención. [Copernicus GLO-30 Public](https://copernicus-dem-30m.s3.amazonaws.com/readme.html), tesela N04 W075, 1 segundo de arco. La versión queda fijada por el contenido, no se presupone una edición del catálogo. Descargar el TIFF indicado en `url` y ejecutar `python3 test/horizonte/perfil.py ruta.tif > perfil-local.json` fuera del paquete, luego `cmp perfil-local.json test/horizonte/perfil.json`. Python 3.12, rasterio 1.4.4, numpy 2.6.0 y pyproj 3.8.0. Solo se distribuye el perfil modificado. No regenerarlo si falta cobertura.

## Preguntas para revisión humana con personas muiscas antes de publicar

- ¿Qué nombres, grafías y pronunciaciones usar o evitar? ¿Qué personas o colectivos desean revisar cada versión?
- ¿Cómo acreditar aportes con consentimiento, incluida la opción de anonimato? ¿Qué no debe registrarse?
- ¿Cómo mantener separadas las distintas tradiciones sin presentar una como consenso? ¿Qué debe quedar fuera incluso como hipótesis?
- ¿Quién puede autorizar cada texto, imagen y traducción, para qué canales y bajo qué condiciones? ¿Cómo devolver la versión final para aprobación explícita?
- ¿Qué canal, responsables y plazos acordamos para corregir, retirar permisos y retirar contenido publicado y copias?

Sin revisión ni autorización. Esta prueba no incluye relatos culturales ni interpreta el uso histórico de la plaza.
