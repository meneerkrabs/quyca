# Noche en carretera

Se activa por hora en ambas redes. La tecla C, el botón Vista o el mando alternan la vista. La preferencia `quyca.vista` es del dispositivo y no cambia la partida. Si falta, se inicia en vista exterior. En carro, taxi, camioneta y pickup se importa el panel de instrumentos al pedir la vista interior. En moto y carrito se conserva la posición propia de cada asiento.

## Datos y estimaciones

- El trazado, la clase y el ancho son los de las vías existentes. Los edificios se toman del bloque cargado. Fuentes y licencias de las capas en el README: © OpenStreetMap contributors (ODbL 1.0), Google Open Buildings y relieve Copernicus GLO-30. El atlas de copas se genera en el proyecto (MIT).
- No se conoce el estado de cada luminaria, local o vivienda. La distribución continental es una **estimación** por clase de vía y cercanía a dos edificios. No es un inventario de alumbrado público. En San Andrés se aprovechan los postes de la malla vial. Se estiman los horarios de ocupación; no se usan datos personales.
- La humedad, la bruma, la posición aparente de la luna, los matorrales de talud y los chubascos continentales son efectos visuales estimados. No son un pronóstico. En la isla se conserva el sistema meteorológico anterior.

## Coste y límites

Dos haces de luz baja siguen la pendiente del vehículo en ambas vistas. Se superponen sobre la vía, con un corte más alto a la derecha y una transición suave hasta 79 m. Un foco tenue ilumina los demás objetos. Las tachas sobre la pintura continental son estimadas. Los charcos oscurecen el pavimento y solo añaden destellos de faroles y vehículos cercanos. El material del suelo aproxima sombras de vehículos, reflejos y luz de hasta doce postes y cuatro vehículos (seis y dos en la variante ligera). No hay trazado de rayos ni un mapa de sombras por poste. Los dos espejos muestran recortes de una misma cámara trasera de resolución reducida. El tablero es una capa dibujada en pantalla, no una cabina tridimensional con seguimiento de cabeza. El segundo dibujo de la escena para los espejos debe contarse aparte del último `renderer.info.render`.

Para probar: `?test&hora=21&lugar=bogota&nivel=medio`. En el continente `lluvia=1` solicita un chubasco gradual; `lluvia=0` permite secar la vía. La hora se expresa de 0 a menos de 24. El selector de inicio de la isla sigue requiriendo elegir Historia cuando no se entra en modo de prueba.
