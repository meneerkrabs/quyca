# Productos, precios y fuentes

Acompaña al [diseño de la plaza](DISENO.md). Consulta: 1 de enero de 2027.

## Dos precios que no se mezclan

- **Referencia real:** precio medio mayorista en pesos colombianos por kilogramo, del 14 al 20 de noviembre de 2026 [F1]. Vale para el mercado y la variedad indicados. No es lo que paga una persona en un puesto ni el precio de hoy.
- **Precio del juego:** valor ficticio por kilogramo para comprar al por mayor. Busca que trabajar, comer y revender sea equilibrado. No sale de una fórmula sobre el precio real.

En el mundo, los carteles solo enseñan el precio del juego y el menú dice «Precios ficticios». La referencia real puede aparecer en la ficha del producto, siempre con mercado, semana, unidad y fuente. «Sin dato» significa que no encontramos en ese boletín un precio para ese producto y mercado. No se reemplaza con el de otra ciudad.

## Productos por región

| Región | Mercado | Producto | Qué dice la fuente | Referencia real | Precio del juego | Fuente |
|---|---|---|---|---|---|---|
| Altiplano cundiboyacense | Bogotá | Papa criolla limpia | Más cosecha esa semana en Sibaté, Une, Chipaque y Facatativá, entre otros | $6.000/kg en Corabastos | $2.400 del juego | [F1] |
| Altiplano cundiboyacense | Bogotá | Papa sabanera | Se vendió en Corabastos esa semana; es una de las tres papas del ajiaco | $4.004/kg en Corabastos | $2.100 del juego | [F1] [F13] |
| Antioquia | Medellín, Minorista | Plátano guineo | Entra a la Minorista; en noviembre bajó su ingreso | $1.778/kg en la Minorista | $1.300 del juego | [F1] [F2] |
| Antioquia | Medellín, Minorista | Zapote | Entra a la Minorista; en noviembre bajó su ingreso | Sin dato para la Minorista | $2.600 del juego | [F2] |
| Valle del Cauca | Cali, Alameda | Chontaduro | Una crónica de 2017 lo encuentra a la venta en la galería | Sin dato para Alameda | $3.000 del juego | [F9] |
| Valle del Cauca | Cali, Alameda | Borojó | La misma crónica lo nombra entre las frutas de la región | Sin dato para Alameda | $3.600 del juego | [F9] |
| Caribe | Cartagena, Bazurto | Ñame espino | Tiene cotización en Bazurto | $6.389/kg en Bazurto | $2.800 del juego | [F1] |
| Caribe | Cartagena, Bazurto | Yuca criolla | Tiene cotización en Bazurto | $2.552/kg en Bazurto | $1.500 del juego | [F1] |
| Caribe | Cartagena, Bazurto | Coco | Tiene cotización en Bazurto | $3.885/kg en Bazurto | $2.200 del juego | [F1] |
| Nariño | Pasto, Potrerillo | Papa Morasurco | Tiene cotización en el Potrerillo | $2.150/kg en el Potrerillo | $1.700 del juego | [F1] |
| Nariño | Pasto, Potrerillo | Ulluco | Entra al Potrerillo; en noviembre bajó su ingreso | Sin dato para el Potrerillo | $2.300 del juego | [F2] |
| Cauca andino | Silvia, martes | Papa colorada chiquita | Llega de Malvazá; se usa en tamales de pipián | Sin dato para Silvia | $1.900 del juego | [F8] |
| Cauca andino | Silvia, martes | Cebolla | Llega del resguardo de Guambía | Sin dato para Silvia | $1.400 del juego | [F8] |
| Llanos | Villavicencio, CAV | Yuca llanera | Tiene cotización en la CAV; Granada es un origen importante de la yuca del Meta | $2.069/kg en la CAV | $1.200 del juego | [F1] [F3] |
| Llanos | Villavicencio, CAV | Plátano hartón verde | Principal producto despachado desde el Meta entre 2021 y 2025 | $3.200/kg en la CAV | $1.600 del juego | [F1] [F3] |
| Amazonía | Leticia | Copoazú | La guía municipal lo describe en la plaza | Sin dato para Leticia | $2.700 del juego | [F11] |
| Amazonía | Leticia | Fariña | Se hace de yuca brava y se encuentra en la plaza | Sin dato para Leticia | $3.400 del juego | [F11] |

La tabla describe productos presentes en esos mercados, no afirma que solo existan allí ni que todos se cultiven al lado. Las ocho regiones son grupos de juego, no una división oficial. Hay nueve referencias reales y ocho casos sin dato.

### Del producto a la visita

| Región | Lo que cambia al llegar |
|---|---|
| Altiplano | Papa por variedad y pregunta «¿para sopa o para freír?» |
| Antioquia | Racimos de guineo por madurez y zapote para probar |
| Valle del Cauca | Fruta cocida o en jugo; quien vende explica cómo se come |
| Caribe | Ñame y yuca con tierra, coco partido y sombra |
| Nariño | Ullucos de colores y papa por variedad |
| Cauca andino | Un solo día por semana; lo demás espera consulta |
| Llanos | Arrume de plátano y efecto inmediato si se cierra la vía |
| Amazonía | Llegada por río y frutas que no están todo el año |

### Cosecha

No hay todavía un calendario mensual fiable para los 17 productos. El boletín semanal solo permite hablar de esa semana [F1]. La UPRA sí indica que el chontaduro, el arazá y otras frutas amazónicas se venden por temporada en Leticia, y que algunas hortalizas escasean cuando baja el río [F12]. Por ahora el juego puede variar cantidades, pero debe decir «temporada del juego» y no anunciar meses reales.

## Cómo actualizar un precio

1. Abrir el boletín semanal del DANE y comprobar producto, variedad, mercado y columna «Medio». Las tablas tienen dos columnas de mercados y es fácil leer la vecina.
2. Cambiar juntas la semana, todas las referencias reales y la fecha de consulta. No mezclar semanas.
3. Dejar quieto el precio del juego, salvo una decisión de equilibrio aparte.
4. Ejecutar `node docs/plaza/verificar.mjs` y, con internet, `node docs/plaza/verificar.mjs --enlaces`.

## Fuentes y condiciones

Aquí se citan hechos con palabras propias. No se copian tablas, fotos, mapas ni bases de datos. «Sin licencia abierta encontrada» significa que solo se usa como referencia enlazada.

| Fuente | Documento | Autor institucional | Fecha | Condiciones y uso |
|---|---|---|---|---|
| F1 | [Boletín semanal de precios mayoristas, núm. 736](https://www.dane.gov.co/files/operaciones/SIPSA/bol-SIPSASemanal-14nov20nov-2026.pdf) | DANE, SIPSA | 20 de noviembre de 2026 | Uso y transformación con cita, según F4 |
| F2 | [Boletín de abastecimiento, noviembre](https://www.dane.gov.co/files/operaciones/SIPSA/bol-SIPSAabastecimiento-nov2026.pdf) | DANE, SIPSA | Noviembre de 2026 | Uso y transformación con cita, según F4 |
| F3 | [Boletín de abastecimiento, con artículo sobre el Meta](https://www.dane.gov.co/files/operaciones/SIPSA/bol-SIPSAabastecimiento-nov2025.pdf) | DANE, SIPSA | Noviembre de 2025 | Uso y transformación con cita, según F4 |
| F4 | [Términos y condiciones](https://www.dane.gov.co/index.php/terrminos-y-condiciones-dane) | DANE | Sin fecha visible | Exigen la cita de atribución que aparece abajo |
| F5 | [Horarios de la plaza](https://plazadepaloquemao.com/2020/10/05/contactenos-2/) | Plaza de Mercado de Paloquemao | Página de 2020, consultada en 2027 | Sin licencia abierta encontrada; solo horarios |
| F6 | [El mercado de las flores](https://www.radionacional.co/cultura/plaza-de-paloquemao-el-mercado-de-las-flores-en-bogota) | Radio Nacional de Colombia, RTVC | 20 de agosto de 2019 | Sin licencia abierta encontrada; solo referencia |
| F7 | [Resolución 2400, artículos 390 y 392](https://www.minvivienda.gov.co/sites/default/files/normativa/2400%20-%201979.pdf) | Ministerio de Trabajo y Seguridad Social; copia de Minvivienda | 22 de mayo de 1979 | Norma oficial; se resumen dos límites |
| F8 | [El mercado de Silvia](https://www.semana.com/turismo/articulo/la-cara-positiva-de-cauca-asi-es-el-estallido-de-colores-y-vibraciones-en-silvia/202419/) | Semana | 29 de julio de 2024 | Sin licencia abierta encontrada; solo referencia |
| F9 | [Visita a la Galería Alameda](https://www.vice.com/es/article/fuimos-a-la-galeria-alameda-en-cali-y-alucinamos-con-los-sabores-del-valle-del-cauca/) | Vice | 22 de agosto de 2017 | Sin licencia abierta encontrada; solo referencia |
| F10 | [Cali después del terremoto](https://www.vanguardia.com/entretenimiento/tendencias/2026/12/30/cali-a-mano-alzada-las-manos-que-construyen-la-feria-despues-del-terremoto/) | Vanguardia | 30 de diciembre de 2026 | Sin licencia abierta encontrada; describe cocina activa en Alameda, no la seguridad del edificio |
| F11 | [Guion biocultural de Leticia](https://www.leticiaamazonas.travel/GUION%20BIOCULTURAL%20AMAZONICO1.pdf) | Alcaldía de Leticia, Dirección de Turismo | Archivo del 31 de agosto de 2026 | Sin licencia abierta encontrada; solo referencia |
| F12 | [Alternativas productivas de Amazonas, Guainía y Vaupés](https://upra.gov.co/sites/default/files/2026-10/03_PriorizAmaGuaVau_20241106_0.pdf) | UPRA | 2023, archivo de noviembre de 2024 | Reproducción parcial no comercial con cita; aquí solo se resumen hechos |
| F13 | [Ajiaco de la plaza 20 de Julio](https://bogota.gov.co/mi-ciudad/desarrollo-economico/como-hacer-un-ajiaco-en-navidad-receta-de-cocinera-del-20-de-julio) | Alcaldía Mayor de Bogotá | 16 de diciembre de 2022 | Sin licencia abierta encontrada; solo ingredientes |
| F14 | [El trabajo de los coteros en Corabastos](https://www.infobae.com/colombia/2025/12/14/como-es-ser-cotero-en-corabastos-en-bogota-largas-jornadas-bajos-ingresos-y-la-salud-en-peligro/) | Infobae Colombia | 14 de diciembre de 2025 | Sin licencia abierta encontrada; no se copian testimonios al juego |
| F15 | [Atribución y licencia](https://www.openstreetmap.org/copyright) | OpenStreetMap contributors | Consulta del 1 de enero de 2027 | ODbL 1.0; siete puntos en el diseño, sin unir con otra base |
| F16 | [Plazas de Mercado Distritales](https://datosabiertos.bogota.gov.co/dataset/plazas-de-mercado-distritales) | IPES, Bogotá | Datos del 10 de julio de 2026 en datos.gov.co | CC BY 4.0; solo se leyeron metadatos, sin incorporar registros |
| F17 | [Radiografía de las plazas](https://www.larepublica.co/especiales/plazas-de-mercado/la-radiografia-de-las-plazas-en-las-capitales-4514607) | La República | 30 de octubre de 2026 | Sin licencia abierta encontrada; solo referencia |
| F18 | [Bazurto y su traslado](https://www.eluniversal.com.co/cartagena/2026/04/23/mercado-de-bazurto-las-razones-detras-de-15-anos-sin-traslado/) | El Universal | 23 de abril de 2026 | Sin licencia abierta encontrada; estado por actualizar |
| F19 | [Horarios de la Minorista](https://www.plazaminorista.com.co/portal/inicio) | Plaza Minorista José María Villa | Sin fecha visible | Sin licencia abierta encontrada; solo horario de lunes a sábado |
| F20 | [Vocabulario de la plaza](https://nuevalengua.com/la-plaza-de-mercado-en-colombia/) | Nueva Lengua | Sin fecha comprobada | Sin licencia abierta encontrada; solo la palabra ñapa |
| F21 | [La Perseverancia](https://ipes.gov.co/index.php/projects/gallery-style/15-comunicados-de-prensa/1634-la-gastronomia-colombiana-reunida-en-la-plaza-distrital-de-mercado-de-la-perseverancia) | IPES, Bogotá | Sin fecha comprobada | Sin licencia abierta encontrada; abre a las 8:00 a. m. el fin de semana |
| F22 | [Mercado de los sábados en Villa de Leyva](https://rumboavilladeleyva.com/que-hacer/mercado-de-los-sabados/) | Rumbo a Villa de Leyva | Consulta de enero de 2027 | Sin licencia abierta encontrada; guía privada, requiere confirmación oficial |

Atribución que pide el DANE [F4]: **Fuente: Departamento Administrativo Nacional de Estadística: [dane.gov.co](https://www.dane.gov.co/)**.

## Límites y correcciones

- La cifra de 64 plazas en Bogotá, 19 públicas y 45 privadas, aparece en La República [F17]. La ficha del IPES confirma las 19 públicas [F16]. No se ha comprobado una lista nacional.
- El enlace del issue al conjunto SIPSA `gkqq-k3k5` respondió 404. Aquí se usan los boletines originales del DANE.
- Para La Perseverancia, el IPES indica apertura a las 8:00 a. m. sábados y domingos [F21]. Una página de la [Alcaldía](https://bogota.gov.co/mi-ciudad/turismo/horario-de-atencion-de-la-plaza-distrital-de-mercado-la-perseverancia) indica las 6:00 a. m. No se escoge una hasta confirmarla.
- Los productos de Alameda se apoyan en una visita de 2017. La fuente de diciembre de 2026 solo muestra actividad en la galería. Hay que confirmar surtido y estado después del terremoto.
- Silvia se apoya en una crónica, no en el cabildo ni en la administración del mercado. El martes tiene fuente; la representación requiere consulta.
- El portal de datos de Bogotá [F16] tardó entre 19 y 35 segundos en aceptar la conexión. Node abandona a los 10 y `--enlaces` lo marca como fallo; con `curl -L -m 60` respondió 200 tres veces.
- Una respuesta 200 demuestra que la página abre, no que el dato siga vigente.
