# Frases para San Andrés

Propuesta parcial para el issue #123, sin integrar en el juego. Son 40 frases originales en español para habitantes y visitantes ficticios, ocho por situación: abrir paso en una puerta, buscar sombra, comprar en una tienda, llevar equipaje y cruzarse con alguien.

**Revisión local pendiente.** Ninguna frase ha sido revisada por una persona colombiana. No se ha contactado a nadie. Los textos no documentan cómo habla la isla ni representan a una comunidad. No incluyen creole.

## Datos

`frases.json` contiene el texto y estos campos:

- `situacion`: `puerta`, `sombra`, `tienda`, `equipaje` o `pasar`.
- `papel`: `residente`, `visitante` o `cualquiera`. Indica si la persona vive en la isla o está de visita, no su origen ni su apariencia.
- `trato`: `tu`, `usted`, `ustedes` o `neutro`.
- `cuando`: la escena concreta en la que encaja la frase.
- `revision`: `pendiente` en las 40.

## Selección

`crearSelector(frases, azar)` devuelve una función `elegir({ id, papel }, situacion)`. Recuerda la última frase de cada hablante, también al cambiar de situación. Si no hay otra opción devuelve `null` y la persona guarda silencio.

El selector no interpreta `cuando` ni `trato`. Al integrarlo hay que comprobar la escena: por ejemplo, si hay grupo, sol, maleta o alguien atendiendo. También hay que borrar la memoria de quienes desaparecen.

## Prueba

Sin red, compilación ni dependencias:

```sh
node --test docs/saludos/elegir.test.mjs
```

`npm test` no incluye esta prueba, porque solo busca en `test/` y `scripts/`.

## Para la revisión local

- ¿Suena natural cada frase en su escena y con ese trato?
- ¿Conviene cambiar «me regala», «vueltas», «de afán», «me corro» o «me hago»?
- ¿Alguna frase resulta brusca, estereotipada o ajena a la isla?
