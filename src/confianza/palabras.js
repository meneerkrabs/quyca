// Lo que dice la gente de la cuadra. Español del mundo del juego, sin raya larga, dirigido al jugador
// con tú y sin marcas de género: cada persona usa estas mismas frases. La gente explica con palabras
// por qué viene o por qué no; no hay barra de obediencia.

export const llega = () => 'Aquí estoy, dime.';
export const cumple = () => 'Cumpliste lo que me prometiste, así que aquí estoy.';
export const repara = () => 'Llegaste tarde, pero llegaste. Aquí estoy.';
export const ayuda = (cosa) => `Tú me ayudaste con ${cosa}, cuenta conmigo.`;
export const promesa = (dia, cosa) => `El día ${dia} me prometiste ${cosa} y no viniste. Hoy no.`;
export const trabajo = (hasta) => `Estoy en el trabajo hasta las ${textoHora(hasta)}.`;
export const cansancio = () => 'Hoy no puedo más, vengo de un día largo.';
export const desacuerdo = () => 'Eso no me parece. Para otra cosa, sí.';
export const desconoce = () => 'Apenas nos conocemos. Todavía no.';
const cuenta = (n) => (n === 1 ? 'una vez' : `${n} veces`);
export const fallo = (veces) => `Me fallaste ${cuenta(veces)}. Todavía no.`;
export const llegoTarde = (veces) => `Llegaste tarde ${cuenta(veces)}. Todavía no.`;
// Lo que dice la cuadra cuando la confianza no alcanza. La confianza de una cuadra solo baja por
// promesas rotas o cumplidas tarde, así que se dicen esas dos cuentas tal como las recuerda la cuadra,
// juntas si hay de las dos, y nunca que apenas se conocen a quien ya le falló o llegó tarde.
export function pocaConfianza(rotas, tardes) {
  if (rotas && tardes) return `Me fallaste ${cuenta(rotas)} y llegaste tarde ${cuenta(tardes)}. Todavía no.`;
  if (rotas) return fallo(rotas);
  if (tardes) return llegoTarde(tardes);
  return desconoce();
}
export const plata = () => 'La confianza no se compra. Ayúdame con algo concreto y ahí hablamos.';

export const gracias = (cosa) => `Gracias por ${cosa}, cuenta conmigo para lo que necesites.`;
export const graciasOtra = () => 'Gracias otra vez.';
export const prometio = (nombre, cosa, dia) => `Prometiste a ${nombre} ${cosa} para el día ${dia}.`;
export const yaPrometio = () => 'Ya le prometiste eso y sigue pendiente.';
export const cumplio = (cosa) => `Cumpliste lo prometido: ${cosa}.`;
export const tarde = (cosa) => `Llegaste tarde, pero llegaste: ${cosa}.`;
export const cancelo = (nombre, cosa) => `Dejaste esperando a ${nombre}: ${cosa}.`;
export const vencio = (nombre, cosa) => `Se pasó el plazo con ${nombre}: ${cosa}.`;
export const caminoCumplir = (nombre, cosa) => `Cumplir tarde lo que le prometiste a ${nombre}: ${cosa}.`;
export const caminoAyudar = (nombre, cosa) => `Ayudar a ${nombre} con ${cosa}.`;

// Las horas del catálogo son enteras; una fracción se escribe con un decimal para no inventar minutos.
export function textoHora(h) {
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}
