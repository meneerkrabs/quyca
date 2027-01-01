# ¿Qué debería recordar el mundo cuando cambia el anfitrión?

Exploración para #165. Las dependencias #134 y #163 siguen pendientes de comprobación. Este documento no da por cumplido ninguno de los tres asuntos. No propone activar una función pública.

El [README](../../README.md) describe el juego por invitación y la [arquitectura](../ARQUITECTURA.md) parte de un juego sin servidor propio. Para conservar un logro entre quienes siguen en la sala no hace falta que lo vea todo el mundo. Una publicación tendría otro propósito: que alguien ajeno a la partida pudiera consultar un resultado colectivo más tarde.

Hoy, si se va quien coordina la hora, el clima y el tráfico, otra persona toma su lugar automáticamente. El mundo público, el traspaso anunciado de acuerdos y las reglas de memoria que siguen son propuestas. El [README](../../README.md#cómo-funciona) advierte que quienes se conectan directamente pueden ver sus direcciones IP. Limitar los datos del juego que se comparten no oculta esas direcciones ni las convierte en datos del recuento.

## Un mismo ejemplo, tres ámbitos

Imaginemos una jornada ficticia en la que se recuperan dos pasos de un sendero. La pregunta es qué pasos se han recuperado, no quién trabajó más.

- **Partida propia.** El recorrido, el inventario, el saldo y las recompensas personales solo dependen del guardado propio. Sin conexión se puede continuar, guardar y volver a abrir la partida. Ni la pérdida de la sala ni una corrección pública revierten ese avance. Al reconectar no se envía el historial local.
- **Sala por invitación.** Solo quienes aceptaron compartir en esa sala ven los pasos recuperados durante la jornada. Ver a otras personas en el mundo público no equivale a entrar en la sala. Cambiar de anfitrión no cambia el público.
- **Vista pública opcional.** Mostraría únicamente el avance de una jornada pública independiente, sin conceder premios ni abrir acciones de grupo. Participar en privado nunca autoriza publicar. Sin una decisión expresa de aportar a la jornada pública, no sale nada de la partida.

## Qué sobrevive en privado

Se confía en que el grupo reconoce los mismos objetivos y en que el anfitrión comunica fielmente los acuerdos. Para esta comparación, un paso queda **confirmado** cuando el anfitrión y al menos otro participante lo reconocen y conservan una copia del acuerdo. Antes figura **pendiente**. El grupo cuenta cada paso una sola vez, aunque lo completen varias personas. No se suman los totales de las copias.

En una salida anunciada, el relevo revisa los acuerdos con quienes siguen presentes antes de continuar. Si el anfitrión desaparece de repente, solo se recuperan los acuerdos que conserva alguien presente en esa misma sala y jornada. Si una copia antigua omite un paso confirmado en otra, se conserva el paso. Si las copias discrepan sobre la jornada, se mantienen separadas y se indica que falta confirmar el resultado. Una tarea pendiente no se convierte en logro por el mero cambio de anfitrión.

- **Corte temporal o recarga.** La copia local se conserva mientras siga abierta la jornada. Al volver a la misma sala durante esa jornada, se contrasta con las copias presentes. Quien vuelve no recupera automáticamente el mando ni confirma por sí solo un paso pendiente.
- **Salida definitiva.** Al elegir «Salir de la sala» se borra la copia propia, no las de quienes se quedan. Si solo queda una persona con A confirmado, conserva A. B sigue abierto hasta que haya un segundo participante y ambos confirmen B. Volver tras salir exige entrar de nuevo por invitación y partir de los acuerdos disponibles en la sala.
- **Fin de jornada.** Se borran las copias privadas. Si alguien regresa después del cierre, descarta cualquier copia atrasada antes de abrir la jornada nueva. No se arrastran objetivos ni pendientes.

Si no hay ninguna copia disponible, el grupo ve «Avance de la sala no disponible», no «Nadie colaboró». Puede esperar a que alguien vuelva con una copia vigente o iniciar otra jornada sin perder la partida propia. Sin archivo central, el grupo asume el riesgo de perder los acuerdos y el trabajo de coordinar el relevo.

## Qué cambiaría al hacerlo público

Las filas son alternativas, no etapas obligatorias. En todas, la vista pública se limita al resultado agregado de la jornada. La diferencia es quién recibe el detalle y quién responde por el resultado.

| Opción | Qué se comparte y en quién se confía | Qué se puede perder | Qué cuesta mantener |
| --- | --- | --- | --- |
| Aportes firmados | Quien reúne los aportes recibe el objetivo cumplido, la jornada y la firma con su referencia de verificación limitada a esa jornada. Se confía en quien declara el logro y en quien reúne los aportes. Una firma no demuestra que se haya jugado ni que cada aporte represente a una persona distinta. | Un aporte no entregado puede faltar. Sin copias disponibles no hay forma de recomponer el conjunto. Una misma referencia permite relacionar aportes dentro de la jornada. | Gestionar las firmas, repartir y revisar los aportes y resolver diferencias entre colecciones. La carga crece con los aportes, no solo con los objetivos. |
| Resúmenes publicados | Un equipo editorial recibe los códigos de los objetivos cumplidos en la jornada pública y publica solo el total y la edición. Se confía en su selección, recuento y correcciones. | Entre ediciones falta el avance reciente. Sin detalle no se puede reconstruir un aporte omitido. Una copia antigua puede circular después de una corrección. | Preparar, revisar, distribuir y corregir cada edición. Mayor frecuencia exige más trabajo editorial. No requiere atención continua a cada acción del juego. |
| Servicio pequeño | Un operador recibe los objetivos cumplidos de la jornada pública y mantiene un único balance consultable. Se confía en su disponibilidad, criterio de recuento y política de conservación. | Una interrupción deja la vista desactualizada. Los aportes sin confirmar pueden faltar y una restauración puede devolver un balance anterior. | Alojamiento, tráfico, supervisión, copias, recuperación y atención de incidencias incluso entre publicaciones. Introduce una dependencia operativa nueva. |

**Datos mínimos.** En la sala basta con la jornada, el código de objetivo de un catálogo cerrado y su estado. La sala delimita la copia, no es un dato publicable. Para el balance público basta contar objetivos distintos por jornada, no personas. Los rótulos son fijos. No se admiten nombres, alias, texto libre, enlaces de invitación, identificadores personales persistentes, coordenadas, horas exactas ni partidas completas. Tampoco en los informes de revisión.

**Entre ediciones.** Para cada jornada pública se guardan únicamente los códigos de objetivo distintos hasta cerrar la última edición. Se descartan las declaraciones, firmas y referencias en cuanto se revisan. Si la primera edición incluye A y luego llegan A y B, se vuelve a contar el conjunto {A, B}: dos objetivos, no tres. Al cerrar la última edición, aunque no se publique, se borran los códigos. Solo se conserva el último resumen publicado, si lo hay. No se puede prometer retirar copias que otros ya hayan consultado.

**En caso de duda, no se publica.** Si el contexto o la diferencia entre ediciones pudiera revelar la actividad de alguien, se omite la publicación. No se cuentan personas para decidirlo. Si no se puede limitar la conservación de datos operativos del servicio, se descarta esa opción.

**Preferencia provisional.** Para resolver el relevo, quedarse con la sala privada. Si más adelante basta con ver cómo terminó una jornada pública, considerar primero el resumen editorial. Solo tendría sentido asumir el coste de las firmas si hiciera falta distinguir la procedencia de los aportes, o el de un servicio si fuera indispensable consultar un balance actualizado durante la jornada. Antes de decidir faltan la frecuencia deseada, el volumen de aportes, la tolerancia a pérdidas y quién se haría cargo de las correcciones. No hay una estimación económica.

## Plan de aceptación funcional, sin ejecutar

Escenarios ficticios de sobremesa. Los pasos A y B pertenecen al catálogo de una jornada imaginaria. Las opciones públicas se valoran por separado, sin publicar nada.

| Situación | Resultado observable esperado |
| --- | --- |
| El grupo confirma A, dos participantes completan A y el anfitrión cede el turno. | El relevo muestra A una sola vez. B sigue abierto. Nadie fuera de la sala ve el resultado privado. |
| El anfitrión desaparece con B pendiente. Queda una copia con A confirmado y otra anterior sin A. | Se conserva A. B no cuenta como recuperado y se puede retomar. No se reparten premios de nuevo. |
| El anfitrión sufre un corte temporal y vuelve a la misma sala durante la jornada. Repetir con una recarga. | En ambos casos se conserva la copia y se compara con la del relevo. A figura una sola vez, B sigue pendiente y el relevo continúa al mando. |
| El anfitrión elige «Salir de la sala». Solo queda la persona que confirmó A con él. | Se borra la copia de quien salió. Quien queda conserva A, pero no puede cerrar B a solas. Cuando entra otra persona por invitación, B sigue abierto hasta que ambas lo confirman. |
| Tras una interrupción, el anfitrión anterior vuelve cuando ya terminó la jornada de A y B. | Se descarta la copia caducada. Ni A ni B pasan a la nueva jornada. |
| Se pierde la última copia y se abre otra sala. | Se informa de la pérdida en la primera. La nueva empieza sin heredar objetivos ni alterar el guardado personal. |
| Se juega sin conexión, se guarda, se vuelve a abrir y se rechaza participar en la jornada pública al regresar. | El recorrido y los bienes propios se conservan. Se puede seguir jugando. No aparece ningún aporte público ni se ofrece un campo de texto. |
| Se confirma A en privado. Por separado, se completa B en la jornada pública y se elige expresamente «Aportar B a la jornada pública». | Solo B entra en el recuento público. A y los acuerdos de la sala siguen siendo privados. La decisión no autoriza aportes posteriores. |
| En la alternativa firmada llegan dos declaraciones de A y falta la de B. | El balance refleja solo A, sin atribuirlo a personas ni presentar el total como número de participantes. |
| La primera edición incluye A. Antes de la última llegan de nuevo A y, por primera vez, B. | La primera edición mantiene su corte. La última cuenta dos objetivos distintos. Al cerrarla se borran los códigos de esa jornada. |
| No está claro si comparar las ediciones permitiría atribuir B a alguien. | No se publica la nueva edición ni se cuentan personas. Al cierre final se borran igualmente los códigos. |
| En la alternativa de servicio se interrumpe la consulta mientras B espera confirmación. | El último balance se distingue de uno actualizado. Sin balance previo se indica que no está disponible. La partida propia sigue y B no se da por confirmado. |
