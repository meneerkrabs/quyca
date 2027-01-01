# Muro de práctica (#10)

En la maqueta de la Plaza de Bolívar, elige **Pintar muro**. El taller es ficticio y solo allí está permitido pintar dentro del juego. No señala una pared real. Elige un color y arrastra el pincel o coloca un círculo o un rombo. La primera muestra es el borrador. Con teclado, usa Tab para elegir controles, las flechas sobre el muro para mover el cursor y Espacio o Intro para pintar. **Deshacer** recupera hasta 40 cambios de esta visita; **Borrar todo** pide confirmación. Esc o **Volver a la plaza** devuelve el foco y conserva la posición.

El cursor indica la fila, la columna y el color de la celda. Al deshacer, el foco vuelve al muro.

El diseño son 32 × 18 celdas en `quyca.muro.v1` del navegador, sin perfil, importación de fotos ni intercambio por la red. Si no se puede leer o validar el diseño, se ofrece un muro temporal sin sobrescribirlo. Si falla la escritura, usa **Reintentar guardado** antes de salir para guardar el mismo diseño sin volver a pintar. Si no se guarda, se pierden los cambios pendientes al salir.

## Investigación separada de la compilación (#53)

Publicación de obras reales desactivada. No hay catálogo en el juego, ni se consultan estos servidores al jugar o compilar. Esta tabla documenta una selección de metadatos, no un recorrido, una constatación física ni una autorización.

Fuente: Secretaría Distrital de Cultura, Recreación y Deporte (SCRD), [Muro Intervenido - Distrito Grafiti. Bogotá D.C.](https://datosabiertos.bogota.gov.co/dataset/muros-intervenidos), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) según el [catálogo nacional](https://www.datos.gov.co/api/views/92ud-x35i), consultado el 2027-01-01. El catálogo indica `Last Update: 2026-05-12T14:17:17.848044`; esto no fecha cada registro. SHA-256 de la respuesta del catálogo: `bea45bf90398e83279ba05e845f930a2c65c6e19c5d869c053f35d22e9fe266d`.

[JSON de la SCRD](https://datosabiertos.bogota.gov.co/dataset/40394ae2-c9b6-4ed9-b87f-ca357e401693/resource/6048ccbe-1207-4b12-8ff8-b54100d1df50/download/murosintervenidos.json), descargado el 2027-01-01, SHA-256 `24a0a969ebbb7f573b5def4ca3387a4a93009d4ae001ef6f0263fc05c99d445e`. Para repetir la selección: `node scripts/data/muros.mjs` o pasarle la ruta de la copia local. Si cambia la huella, se detiene. No sigue enlaces a imágenes.

Esta descarga contiene **96 registros**, no los 349 citados en #53. El filtro por localidad (`LECNOMLOC`, Santa Fe y La Candelaria) no equivale al recorte geográfico de 39 de ese issue. Se omiten las demás columnas y se ordena por OBJECTID; el crédito, el título y el año se transcriben sin completar datos. Falta conciliar versiones y límites.

| OBJECTID | Localidad | LECNOMARTI | LECTITOBRA | LECANIO |
|---|---|---|---|---|
| 10 | Santa Fe | ALTA PRESIÓN CREW | CIUDAD SIMBIOSIS | 2019 |
| 16 | Santa Fe | CUBOSCURO | PERTENEZCO A BOGOTÁ | 2019 |
| 17 | Santa Fe | BAJO CONTROL AGENCIA CULTURAL | MATICES EN MOVIMIENTO | 2019 |
| 18 | Santa Fe | LABORATORIO DEL COLOR | TRANSMILENIO TRANSFORMA | 2019 |
| 50 | Santa Fe | CRISIS | MONUMENTO AL BARRIO | 2019 |
| 55 | Santa Fe | TREBOLACREW | MEMORIAS DE MI BARRIO | 2019 |
| 56 | Santa Fe | COLECTIVO SMG | ENCUENTRO, MEMORIA Y PINTURA | 2019 |
| 77 | La Candelaria | CREACTIVOS | SÍMBOLO DE CONVIVENCIA | 2019 |

## Pendiente: recorrido y consulta humana

- A la SCRD y a residentes: ¿qué versión corresponde al área prevista? ¿Cada registro es una obra individual? ¿Qué punto se ve desde la vía pública? ¿Quién puede comprobar la fecha de visita, permanencia, sustitución o desaparición y el acceso peatonal seguro?
- A artistas y colectivos: ¿cómo prefieren figurar, con qué título, año y coautorías? ¿Qué historia, técnica y contexto debe explicar la guía? ¿Qué habría que corregir, omitir o retirar? ¿Cuál es el canal de contacto para solicitarlo?
- A fotógrafos y responsables de revisión: ¿quién hizo la foto y qué condiciones documentadas rigen su uso en el juego? ¿Puede mostrarse íntegra la obra sin recortes, alteraciones ni usos promocionales? Revisar por separado obra, fotografía y territorios de distribución. Nada de Street View.

Quedan abiertos el recorrido guiado a pie de al menos ocho obras reales y su verificación individual. Antes de incorporar material hará falta un único archivo de control para retirar obras, excluir fichas incompletas o retiradas y separar imágenes y créditos de la licencia MIT. La licencia de los datos no resuelve la revisión de las obras ni la de las fotografías.
