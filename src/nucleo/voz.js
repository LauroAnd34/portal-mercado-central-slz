/**
 * Serviço de síntese de voz (Web Speech API) em português.
 * Funciona sem internet na maioria dos sistemas (usa as vozes do aparelho).
 */

export const vozDisponivel = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Nota de qualidade: vozes neurais/online soam bem mais naturais. */
export function qualidadeDaVoz(voz) {
  const nome = voz.name.toLowerCase();
  if (/natural|neural|online|premium|enhanced|aprimorad|melhorad/.test(nome)) return 2;
  if (/google/.test(nome)) return 1;
  return 0;
}

/** Lista vozes em português: pt-BR primeiro, depois pt-PT; as mais naturais antes. */
export function listarVozesEmPortugues() {
  if (!vozDisponivel()) return [];
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('pt'))
    .sort(
      (a, b) =>
        Number(/br/i.test(b.lang)) - Number(/br/i.test(a.lang)) ||
        qualidadeDaVoz(b) - qualidadeDaVoz(a) ||
        a.name.localeCompare(b.name),
    );
}

/** As vozes carregam de forma assíncrona em alguns navegadores. */
export function aguardarVozes() {
  return new Promise((resolver) => {
    if (!vozDisponivel()) return resolver([]);
    const vozes = listarVozesEmPortugues();
    if (vozes.length) return resolver(vozes);
    const aoMudar = () => resolver(listarVozesEmPortugues());
    speechSynthesis.addEventListener('voiceschanged', aoMudar, { once: true });
    setTimeout(aoMudar, 1500);
  });
}

/**
 * Fala um texto.
 * @param {string} texto
 * @param {{ velocidade?: number, vozNome?: string, aoIniciar?: Function, aoTerminar?: Function, aoErro?: Function }} opcoes
 */
export function falar(texto, opcoes = {}) {
  if (!vozDisponivel() || !texto?.trim()) return null;
  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = 'pt-BR';
  fala.rate = opcoes.velocidade ?? 1;
  const vozes = listarVozesEmPortugues();
  fala.voice = vozes.find((v) => v.name === opcoes.vozNome) ?? vozes[0] ?? null;
  if (opcoes.aoIniciar) fala.onstart = opcoes.aoIniciar;
  if (opcoes.aoTerminar) fala.onend = opcoes.aoTerminar;
  if (opcoes.aoErro) fala.onerror = opcoes.aoErro;
  speechSynthesis.speak(fala);
  return fala;
}

export const pausarFala = () => vozDisponivel() && speechSynthesis.pause();
export const retomarFala = () => vozDisponivel() && speechSynthesis.resume();
export const pararFala = () => vozDisponivel() && speechSynthesis.cancel();
export const estaFalando = () => vozDisponivel() && speechSynthesis.speaking;
