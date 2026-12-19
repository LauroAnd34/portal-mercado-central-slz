/**
 * Meios de transporte do "Como chegar": a pé, bicicleta, moto e carro.
 * - A pé e carro: rotas pelas ruas (calculadas antes, ou na hora pelo serviço).
 * - Bicicleta: rota de bicicleta do serviço; sem internet, usa o caminho a pé.
 * - Moto: usa o caminho de carro (mesmas ruas), um pouco mais rápida no trânsito.
 * Velocidades médias em km/h, usadas quando não há tempo calculado.
 */
const icone = (desenho) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${desenho}</svg>`;

export const MEIOS = Object.freeze([
  {
    id: 'a-pe',
    nome: 'A pé',
    servico: 'a-pe',
    rotaGuardada: 'a-pe',
    kmh: 4.5,
    google: 'walking',
    icone: icone(
      '<circle cx="13.5" cy="4.5" r="2"/><path d="m6 12.5 3-2 2.5-2.5h2l2.5 3.5 3 1M12.5 8l-1 6 3.5 3.5V21m-3.5-7L8 21H6.5"/>',
    ),
  },
  {
    id: 'bicicleta',
    nome: 'Bicicleta',
    servico: 'bicicleta',
    rotaGuardada: 'a-pe',
    kmh: 14,
    google: 'bicycling',
    icone: icone(
      '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="m5.5 17 4-7h6l-4 7h-6m6 0-3-9.5m-2 0H10m8.5 9.5-4-11H17"/>',
    ),
  },
  {
    id: 'moto',
    nome: 'Moto',
    servico: 'carro',
    rotaGuardada: 'carro',
    kmh: 30,
    google: 'driving',
    icone: icone(
      '<circle cx="5.5" cy="17.5" r="3"/><circle cx="18.5" cy="17.5" r="3"/><path d="M5.5 17.5H11l3-4.5m4.5 4.5L15 6h-2.5M3 11h4l2 1m8.8-2h2.3v2.7h-1.5"/><path d="M8.5 12.5 11 9.8h2.8l2 3.2H9Z" fill="currentColor"/>',
    ),
  },
  {
    id: 'carro',
    nome: 'Carro',
    servico: 'carro',
    rotaGuardada: 'carro',
    kmh: 25,
    google: 'driving',
    icone: icone(
      '<path d="m4.5 11 1.8-4.1A1.5 1.5 0 0 1 7.7 6h8.6a1.5 1.5 0 0 1 1.4.9l1.8 4.1M4.5 11h15l1 2v4H3.5v-4Zm0 6v2h2.8v-2m9.4 0v2h2.8v-2M7 14h1m8 0h1"/>',
    ),
  },
  {
    id: 'onibus',
    nome: 'Ônibus',
    servico: null, // não há rota de ônibus aberta para São Luís: mostramos linhas e paradas
    google: 'transit',
    icone: icone(
      '<rect x="5" y="3.5" width="14" height="15" rx="3"/><path d="M5 12h14M3 8v3m18-3v3M8 18.5V21m8-2.5V21M8.5 15.3h.1m6.8 0h.1M10 6.3h4"/>',
    ),
  },
]);

export const meioPorId = (id) => MEIOS.find((m) => m.id === id) ?? MEIOS[0];

/**
 * Velocidades médias de porta a porta em São Luís (km/h), já contando
 * semáforos e trânsito. Os serviços de rota calculam o tempo "com a rua vazia"
 * (bem menor que o real), por isso o tempo aqui vem da DISTÂNCIA pelas ruas.
 * Calibrado com o Google Maps: ~32 km de carro até São José de Ribamar ≈ 1h05–1h10.
 */
export const VELOCIDADES = Object.freeze({ 'a-pe': 4.6, bicicleta: 14, moto: 33, carro: 29 });
const ACRESCIMO = { 'a-pe': 0, bicicleta: 1, moto: 1, carro: 2 }; // sair, estacionar…

/** Minutos para percorrer `km` pelas ruas com o meio indicado. */
export function minutosPorDistancia(meioId, km) {
  const v = VELOCIDADES[meioId] ?? VELOCIDADES['a-pe'];
  return Math.max(1, Math.round((km / v) * 60 + (ACRESCIMO[meioId] ?? 0)));
}

/**
 * Tempo de cada meio. kmPe = distância do caminho a pé (vale para a pé e
 * bicicleta); kmCarro = distância do caminho de carro (carro e moto).
 */
export function temposPorMeio(kmPe, kmCarro = kmPe) {
  const tempos = {};
  for (const meio of MEIOS) {
    if (!meio.servico) continue; // ônibus: depende da linha, sem tempo estimado
    tempos[meio.id] = minutosPorDistancia(meio.id, meio.servico === 'carro' ? kmCarro : kmPe);
  }
  return tempos;
}

/** Meio sugerido: a pé até 1,5 km; depois, carro. */
export const meioSugerido = (distanciaKm) => (distanciaKm <= 1.5 ? 'a-pe' : 'carro');
