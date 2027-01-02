# Zancudos en Quibdó

En **Menú → Opciones · Zancudos** se puede marcar el puesto de Quibdó, ajustar el zumbido o desactivar la mecánica. El marcador señala la puerta, no calcula una ruta. El lugar de la capa v1 (`w865414483`, © colaboradores de OpenStreetMap, ODbL 1.0, corte 30-12-2026) da la ubicación; la consulta, los precios y la atención son ficticios. También se ofrece la consulta en interiores de tipo hospital. No son datos sobre horarios ni servicios reales. **Con fiebre tras viajar a una zona de malaria, busca atención médica el mismo día.**

## Referencias y límites

- [INS, Boletín Epidemiológico Semanal 43 de 2026, sección malaria](https://www.ins.gov.co/buscador-eventos/BoletinEpidemiologico/2026_Boletin_epidemiologico_semana_43.pdf): 69 314 casos acumulados, 68 562 no complicados. Las seis proporciones en `src/salud/zonas.js` son de los no complicados. No equivalen a una probabilidad de infección. No se confirmó una licencia para incorporar la tabla municipal. Se citan cifras agregadas y se usan rectángulos propios (MIT) que cubren solo sectores de seis departamentos. Pueden cruzar límites u omitir focos. No usar el mapa para planear viajes.
- [CDC, Colombia](https://wwwnc.cdc.gov/travel/destinations/traveler/none/colombia), consulta del 01-01-2027: menos de 1 700 m; sin transmisión en Bogotá, Cartagena y Medellín. Ni esas ciudades ni San Andrés y Providencia intersectan los sectores de juego.
- [Estudio en Urabá, Bajo Cauca y Alto Sinú](https://pmc.ncbi.nlm.nih.gov/articles/PMC9821454/): inspira el énfasis en las primeras horas de la noche. No se midieron tasas de picadura en Quibdó. El borde de agua cartografiada sin etiqueta de río o arroyo y los árboles visibles son aproximaciones al hábitat.

## Reglas ficticias

A pie al aire libre, cada 30 s de simulación nocturna por debajo de 1 700 m se sortean picadura y contagio. Cerca de árboles (18 m) o agua (24 m), 24 % de 18 a 22 h y 8 % de 22 a 5 h. Lejos, la cuarta parte. Ropa larga ×0,6, repelente ×0,35 y toldillo en reposo ×0,1; se combinan y no caducan. La lámpara y el sonido no determinan el riesgo. En los sectores del piloto, 2 % de contagio por picadura. Se guarda el generador, no se vuelve a sortear al cargar.

La fiebre empieza al avanzar dos días de partida o dos fechas colombianas en el continente. Solo afecta la vista a pie y la carrera sostenida; ni el volante ni los frenos. La prueba y el tratamiento son gratuitos, incluso antes de aparecer la fiebre. El tratamiento resuelve los síntomas de inmediato. Desactivar borra la infección, no las compras. La simulación se ejecuta en el continente, no durante el capítulo insular.

## Revisión

Para observar la puerta con las capas publicadas, usar `?test&lugar=5.69619,-76.66065&hora=20&mapa=https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/&edificios=https://meneerkrabs.github.io/quyca-edificios/edificios/v1/&lugares=https://meneerkrabs.github.io/quyca-lugares/lugares/v1/`. Bajar, acercarse a la puerta y entrar con F. `node --test test/zancudos.test.mjs` comprueba los controles y la secuencia; `node test/zancudos.browser.mjs` usa una puerta de prueba local, SwiftShader y ralentización de CPU ×3.
