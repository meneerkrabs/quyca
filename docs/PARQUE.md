# Parque Jaime Duque

El menú ofrece una visita local en solitario, con las condiciones de la Plaza de Bolívar. No cambia la historia, no completa el vuelo ni habilita lugares nuevos. El marcador rojo señala Bogotá y el amarillo, San Andrés. **Destinos** (F) abre la misma lista con o sin marcador; junto a la isla aparece primero la vuelta. La Plaza exige que siga disponible la visita. Para pasar a TransMiCable hay que haber entrado a pie desde San Andrés. Esc cierra la lista o vuelve a la isla. El reloj de la isla no avanza durante la visita.

La silueta de Colombia, las cordilleras y la isla son un esquema propio, no una copia del mapa del parque ni un levantamiento topográfico. El archipiélago está desplazado y ampliado. Los volúmenes del Taj Mahal, el castillo y el tren son interpretaciones de juego, no réplicas exactas. El monorriel está expuesto como modelo estático: no se indica si presta servicio. **Recorrer** cambia el punto de partida dentro de la maqueta.

## Base vectorial separada

[parque.json](../data/bogota/parque.json), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Con Python 3.11 o posterior y osmium: `python scripts/data/parque.py colombia.osm.pbf` desde la raíz. Se conservan los nodos en orden (longitud, latitud); en el juego se proyectan en ejes locales alineados con la mesa del mapa.

Extracto de Colombia, marca temporal del PBF `2026-12-30T21:21:26Z`, SHA-256 `053f64b81bba4b0604cfb1aab34ac22798bf7f2db033652da552e1589709be7f`. SHA-256 de la extracción: `2a8ce81422d72c467b84f132886b1db2539ba8c0736b99a9246062f8daba6db6`.

| Geometría | Vía | Versión |
| --- | ---: | ---: |
| Parque Jaime Duque | [502922936](https://www.openstreetmap.org/way/502922936) | 6 |
| Gran Mapa de Colombia | 655277743 | 2 |
| Réplica del Taj Mahal | 60004884 | 7 |
| Castillo Medieval | 655277742 | 1 |
| Monorriel (`railway=monorail`) | 60009141 | 9 |
| Lago Kayaks | 655277756 | 1 |
