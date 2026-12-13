/**
 * Bonequinhos que percorrem a rota no mapa: pessoa andando, ciclista,
 * motociclista e carro. Desenhos de lado (olhando para a direita), com
 * luz e sombra para parecerem em relevo, sobre uma "base" como peça de jogo.
 * O movimento das pernas, rodas e pedais é feito com CSS (ver mapa.css).
 * --cor-viajante pinta a roupa/carroceria com a cor do destino.
 */

const defs = (id) => `
  <defs>
    <linearGradient id="${id}-pele" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c98a5e"/><stop offset="1" stop-color="#8d5a3b"/>
    </linearGradient>
    <linearGradient id="${id}-roupa" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="var(--cor-viajante-clara)"/>
      <stop offset="1" stop-color="var(--cor-viajante)"/>
    </linearGradient>
    <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="var(--cor-viajante-clara)"/>
      <stop offset="1" stop-color="var(--cor-viajante)"/>
    </linearGradient>
    <radialGradient id="${id}-pneu" cx=".4" cy=".35" r=".7">
      <stop offset="0" stop-color="#4a4f57"/><stop offset="1" stop-color="#15181c"/>
    </radialGradient>
  </defs>`;

const roda = (x, y, r, id) => `
  <g transform="translate(${x} ${y})">
    <circle r="${r}" fill="url(#${id}-pneu)"/>
    <circle r="${r * 0.62}" fill="#d9dde2"/>
    <g class="viajante__gira">
      <path d="M0 ${-r * 0.6}V${r * 0.6}M${-r * 0.6} 0H${r * 0.6}M${-r * 0.42} ${-r * 0.42}L${r * 0.42} ${r * 0.42}M${r * 0.42} ${-r * 0.42}L${-r * 0.42} ${r * 0.42}" stroke="#7d848c" stroke-width="1.1"/>
    </g>
    <circle r="${r * 0.18}" fill="#5b6168"/>
  </g>`;

const andando = (id) => `
  <svg viewBox="0 0 64 64" aria-hidden="true">${defs(id)}
    <g class="viajante__corpo viajante__corpo--passo">
      <g class="viajante__perna viajante__perna--tras"><path d="M31 38l-2 13" stroke="#24364b" stroke-width="5" stroke-linecap="round"/><path d="M29 51h5" stroke="#1a1a1a" stroke-width="3.4" stroke-linecap="round"/></g>
      <g class="viajante__braco viajante__braco--tras"><path d="M32 24l-1 11" stroke="url(#${id}-pele)" stroke-width="3.6" stroke-linecap="round"/></g>
      <rect x="26.5" y="21" width="11" height="19" rx="5" fill="url(#${id}-roupa)"/>
      <path d="M29 23c2-1 5-1 7 0" stroke="#fff" stroke-opacity=".45" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <g class="viajante__perna viajante__perna--frente"><path d="M33 38l2 13" stroke="#2e4560" stroke-width="5" stroke-linecap="round"/><path d="M35 51h5" stroke="#1a1a1a" stroke-width="3.4" stroke-linecap="round"/></g>
      <g class="viajante__braco viajante__braco--frente"><path d="M32 24l1 11" stroke="url(#${id}-pele)" stroke-width="3.8" stroke-linecap="round"/></g>
      <circle cx="33" cy="14.5" r="6.2" fill="url(#${id}-pele)"/>
      <path d="M26.8 13.5c.4-4.6 4-7 7.6-6.4 3 .5 5 2.6 5 5.4-2.2-1.6-5.6-1.6-7.6-.6-1.8.9-3.4 1.5-5 1.6z" fill="#2b1d16"/>
      <circle cx="36.6" cy="14.3" r=".9" fill="#1b1b1b"/>
    </g>
  </svg>`;

const bicicleta = (id) => `
  <svg viewBox="0 0 64 64" aria-hidden="true">${defs(id)}
    <g class="viajante__corpo viajante__corpo--rodando">
      ${roda(16, 46, 9, id)}${roda(48, 46, 9, id)}
      <path d="M16 46l10-15h15l7 15M26 31l7 15 8-15M24 27h6M41 31l-2-6h5" fill="none" stroke="url(#${id}-metal)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <g transform="translate(33 46)"><g class="viajante__gira"><path d="M-4 0h8" stroke="#3c4148" stroke-width="2.2" stroke-linecap="round"/></g></g>
      <path class="viajante__pedala" d="M28 27l4 10 1 9" fill="none" stroke="#24364b" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M27 27c2-7 7-12 12-11" stroke="url(#${id}-roupa)" stroke-width="7.5" fill="none" stroke-linecap="round"/>
      <path d="M37 17l5 8" stroke="url(#${id}-pele)" stroke-width="3.4" stroke-linecap="round"/>
      <circle cx="41" cy="11" r="5.4" fill="url(#${id}-pele)"/>
      <path d="M35.4 10.6c0-4.4 3.6-6.8 7-6.2 2.6.5 4.4 2.4 4.4 4.6l-11.4 1.6z" fill="var(--cor-viajante)"/>
    </g>
  </svg>`;

const moto = (id) => `
  <svg viewBox="0 0 64 64" aria-hidden="true">${defs(id)}
    <g class="viajante__corpo viajante__corpo--rodando">
      ${roda(15, 47, 8.5, id)}${roda(50, 47, 8.5, id)}
      <path d="M15 47l9-12h20l6 12" fill="none" stroke="#3c4148" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M20 36c4-6 15-8 26-4l4 6c-6 2-20 2-30-2z" fill="url(#${id}-metal)"/>
      <path d="M44 31l4-7h4" fill="none" stroke="#3c4148" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M22 37h12l-3 7H24z" fill="#4a4f57"/>
      <path d="M27 33l3 9h6" fill="none" stroke="#24364b" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M26 33c1-8 6-13 12-13" stroke="#1f2d3d" stroke-width="7.5" fill="none" stroke-linecap="round"/>
      <path d="M36 22l9 3" stroke="#1f2d3d" stroke-width="3.4" stroke-linecap="round"/>
      <circle cx="38" cy="14" r="6.4" fill="url(#${id}-metal)"/>
      <path d="M39 12.5h5.5c.6 1.6.4 3.2-.4 4.4H39z" fill="#1d2733" opacity=".85"/>
    </g>
  </svg>`;

const carro = (id) => `
  <svg viewBox="0 0 64 64" aria-hidden="true">${defs(id)}
    <g class="viajante__corpo viajante__corpo--rodando">
      <path d="M5 42c0-5 3-8 8-9l8-9c2-2 4-3 7-3h12c3 0 5 1 7 3l6 8c5 1 7 4 7 9v3H5z" fill="url(#${id}-metal)"/>
      <path d="M22 25.5c1.5-1.6 3-2.3 5.4-2.3H33V32H16z" fill="#bfe3f6"/>
      <path d="M35 23.2h5c2 0 3.4.7 4.8 2.2L50 32H35z" fill="#a9d6ee"/>
      <path d="M17 31l5-5.4h4" stroke="#fff" stroke-opacity=".8" stroke-width="1.2" fill="none"/>
      <path d="M6 41h52" stroke="#000" stroke-opacity=".18" stroke-width="2"/>
      <circle cx="57" cy="37" r="1.8" fill="#ffe08a"/>
      <rect x="5" y="36" width="3" height="2.4" rx="1" fill="#e2463b"/>
      ${roda(18, 45, 7.5, id)}${roda(47, 45, 7.5, id)}
    </g>
  </svg>`;

const DESENHOS = { 'a-pe': andando, bicicleta, moto, carro };
let contador = 0;

/** HTML do bonequinho de um meio de transporte (ou null, se não houver). */
export function desenharViajante(meioId) {
  const desenho = DESENHOS[meioId];
  if (!desenho) return null;
  const id = `vj${++contador}`;
  return `<span class="viajante__peca viajante__peca--${meioId}">
    <span class="viajante__sombra"></span>
    <span class="viajante__base"></span>
    <span class="viajante__figura">${desenho(id)}</span>
  </span>`;
}

/** Velocidade da animação (fração do tempo de referência): a pé é mais calmo. */
export const RITMO = Object.freeze({ 'a-pe': 1, bicicleta: 0.8, moto: 0.65, carro: 0.6 });
