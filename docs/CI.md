# Controles y construcción del mapa

## Juego

Después de `npm ci`, `npm run guard` revisa todos los archivos de Git, así que primero hay que añadirlos al índice. Máximo 5 MB por archivo, sin rutas de equipos locales, patrones de claves conocidos ni fuentes excluidas. Es una red de seguridad, no una prueba de procedencia. La señal de `gfx` es informativa: no bloquea la integración ni demuestra que las colisiones sean idénticas. La prueba de conducción de `test/kwaliteit.test.mjs` sí falla si cambia el choque de referencia. Cada archivo de `data/` lleva su propia fila en la tabla del README con ruta exacta, fuente y licencia. Los JSON también necesitan los campos `bron` y `licentie` con contenido.

`npm test` primero compila `dist`. Las pruebas abren las dos páginas HTML bajo `/quyca/`, revisan sus enlaces y cargan el mundo. `npm run test:smoke` abre ambos perfiles en el Chrome local. Un servidor que no ofrece archivos en ningún otro lugar deja ver los enlaces a la raíz del dominio. Las capturas quedan en `dist/schermen` hasta la siguiente compilación.

La CI corre en los PR y en los push a main y ci. Cada `test/*.browser.mjs` es un programa de Node independiente con su propio runner, además de la prueba de escritorio y móvil. Usa `open()` de `test/browser.mjs`, cierra siempre en `finally` y guarda las imágenes en `dist/schermen`. El resumen indica los archivos; descarga `schermen-<test>` en un plazo de cinco días. Máximo diez trabajos de navegador a la vez.

La medición informa el tamaño del paquete del juego antes y después de gzip, el tiempo hasta el tercer frame (una vez por perfil), el tiempo medio de CPU de 240 pasos sin render y las estadísticas de render en tres puntos fijos. No se exigen fps en SwiftShader. Perfil bajo: máximo 120 calls y 250 MB (memoria JS de Chrome como aproximación, no mide la GPU ni el proceso). En la medición inicial, la isla superó el objetivo de 600.000 triángulos con 710.385. La CI avisa por encima del objetivo y bloquea que siga creciendo. `STRICT_BUDGET=1 npm run test:smoke` aplica el objetivo sin excepción. Elimina la excepción temporal cuando terrain y buildings reduzcan el detalle a distancia. El perfil alto no tiene un límite fijado.

`npm run test:duur -- 17` reproduce 30 minutos simulados de forma acelerada después de compilar. Cada segundo cambia la dirección, con 60 pasos por segundo y un render por minuto. La prueba se detiene si se recorre menos de un metro en 15 segundos, si hay valores no finitos o errores, si se llega a 250 MB o si la memoria crece 32 MB desde la primera medición tras el GC. Mide el heap de JS más los buffers externos, no toda la carga gráfica. `duur.yml` corre a diario a las 07:23 UTC y manualmente con tres semillas.

`duo.yml` es manual: si falta la prueba, la matriz se omite. Si existe, dos máquinas separadas ejecutan `node test/net-duo.mjs a` y `node test/net-duo.mjs b`, con el mismo `NET_CODE` aleatorio de un solo uso en el entorno. No trates ese código como secreto en los registros públicos. Reinicia ambos roles a la vez. Los relés públicos y el NAT no son un requisito para los PR, y es a propósito.

`pages.yml` publica [quyca.world](https://quyca.world/) con cada push a main. Requiere GitHub Actions como fuente de Pages y la variable `PAGES_ENABLED` en `true`; ambas ya están configuradas. Tras los controles se compila de nuevo sin capturas. Solo el trabajo de despliegue recibe permisos de escritura de Pages y OIDC. Los workflows manuales deben estar en la rama predeterminada para que GitHub muestre el botón de inicio.

## Prueba: Providencia

Usa Python 3.13 y los cuatro paquetes de `kaart.yml`. Desde la raíz del proyecto:

```sh
python scripts/data/proef.py download
for i in 0 1 2 3; do
  python scripts/data/san-andres.py dist/proef/bron dist/proef/tegel-$i --area providencia --tile $i
done
python scripts/data/proef.py check
```

Los modelos de personas se regeneran con `node scripts/data/mensen.mjs` (descarga los cuatro GLB de Poly Pizza; el resultado descomprimido es idéntico byte a byte entre ejecuciones) e incluyen los ciclos de baile propios.
Las paradas de bus se añaden aparte, porque vienen del PBF y no del JSON de la isla: `python scripts/data/paradas.py co.osm.pbf data/san-andres/osm.json` (necesita `osmium`, `pip install osmium`; medio minuto para todo Colombia). Solo cambia la clave `paradas`.

`kaart.yml` hace manualmente un solo GET del [archivo abierto Copernicus GLO-30](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N13_00_W082_00_DEM/Copernicus_DSM_COG_10_N13_00_W082_00_DEM.tif), verifica la suma de comprobación fija y lo comparte mediante el artefacto `dem` (un día). Las cuatro tareas paralelas leen cada una una ventana del ráster. Los artefactos `tegel-0` a `tegel-3` (NO, NE, SO, SE; tres días) contienen hoogte.bin y metadatos con fuente y condiciones de uso. La tarea final compara los bordes compartidos y comprueba la altura máxima. Solo altura; no pretende ser un mundo jugable.

Sin `--tile`, el convertidor crea todas las capas a partir de fuentes locales. `python scripts/data/san-andres.py CARPETA_ORIGEN CARPETA_DESTINO` sigue siendo San Andrés. `--area providencia` necesita, además de osm.json y google.csv.gz compartidos, 13.tif, prbenthic.geojson y los archivos del IGAC para el municipio 88564. En la comparación local, los cinco archivos de San Andrés fueron idénticos byte a byte.

## Estimación para Colombia

Prueba local: 210.338 bytes en 1,19 s; cuatro procesos de Python separados en 0,898 s en total, sin contar la descarga. Por tesela de 6,144 × 8,192 km: 193 × 257 muestras con borde compartido, 99.202 bytes. La cima midió 350 m. Con una superficie de cálculo de 1.141.748 km² hacen falta unas 22.685 teselas completas: 2,25 GB de altura sin comprimir y 1,41 horas en serie, idealmente 5,3 minutos en 16 runners. Es un mínimo, sin teselas de borde, descargas, colas, instalaciones, sobrecarga de almacenamiento ni otras capas. El archivo de la isla, con mucho mar, no predice la compresión del interior del país.

A escala nacional: crea primero un manifiesto sobre una sola cuadrícula métrica nacional, recorta por la frontera y agrupa por hoja de origen. Para los Andes usa int32 en decímetros (4,50 GB) y adapta el lector; el convertidor de la isla rechaza el desbordamiento. Procesa unas 128 teselas por lote (unas 178 filas de matriz, máximo 16 a la vez), no un runner por tesela. Elimina descargas duplicadas por versión de la fuente, usa un píxel de borde de las hojas vecinas, guarda las sumas de comprobación y reconstruye solo los lotes modificados. Mantén el conjunto de trabajo por debajo de 14 GB y divide antes de llegar a seis horas. Revisa también las uniones entre lotes. Mide vías y edificios por separado con extractos regionales masivos y atribución de fuentes, no con miles de consultas a una API en vivo. Para la distribución nacional usa almacenamiento versionado fuera de Git y artefactos temporales de Actions.
