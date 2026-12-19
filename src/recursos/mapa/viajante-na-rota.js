import L from 'leaflet';

const RITMO = { 'a-pe': 1.25, bicicleta: 1, moto: 0.83, carro: 0.9 };

export function animarViajante(mapa, camada, coordenadas, meio, cor, semAnimacao) {
  if (!RITMO[meio] || coordenadas.length < 2) return () => {};

  // O Leaflet desenha segmentos retos nesta projeção. A posição do viajante
  // é calculada no mesmo espaço, em um zoom fixo que independe da janela.
  const zoomReferencia = 16;
  const pontos = coordenadas.map((coord) => mapa.project(coord, zoomReferencia));
  const trechos = [];
  let total = 0;
  for (let i = 1; i < pontos.length; i++) {
    const inicio = pontos[i - 1];
    const vetor = pontos[i].subtract(inicio);
    const comprimento = Math.hypot(vetor.x, vetor.y);
    if (!comprimento) continue;
    trechos.push({ inicio, vetor, comprimento, desde: total });
    total += comprimento;
  }
  if (!total) return () => {};

  const tamanho = meio === 'carro' ? 120 : 104;
  const duracao = Math.min(30, 12 + total / 160) * RITMO[meio];
  const pausa = 1.4;
  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
  let cancelado = false;
  let modelo;
  let marcador;
  let quadro;
  let ampliando = false;
  let tempo = 0;
  let ultimo;
  let indice = 0;

  function pontoEm(distancia, trechoInicial) {
    let trecho = trechoInicial;
    while (trecho > 0 && distancia < trechos[trecho].desde) trecho--;
    while (trecho < trechos.length - 1 && distancia >= trechos[trecho + 1].desde) trecho++;
    const { inicio, vetor, comprimento, desde } = trechos[trecho];
    return { ponto: inicio.add(vetor.multiplyBy((distancia - desde) / comprimento)), trecho };
  }

  function posicionar(distancia, dt, velocidade) {
    const { ponto, trecho } = pontoEm(distancia, indice);
    indice = trecho;
    // Antecipar a orientação suaviza a curva sem encurtar a linha percorrida.
    const alcance = Math.min(14, (total / duracao) * 0.3);
    const atras = pontoEm(Math.max(0, distancia - alcance), indice).ponto;
    const frente = pontoEm(Math.min(total, distancia + alcance), indice).ponto;
    const direcao = frente.subtract(atras);
    marcador.setLatLng(mapa.unproject(ponto, zoomReferencia));
    modelo.atualizar(dt, direcao, velocidade);
  }

  function avancar(agora) {
    const dt = ultimo === undefined ? 0 : Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    if (!ampliando) {
      if (semAnimacao() || movimentoReduzido.matches) {
        modelo.elemento.style.opacity = '1';
        posicionar(total / 2, 0, 0);
        quadro = undefined;
        return;
      }
      tempo = (tempo + dt) % (duracao + pausa);
      const fracao = Math.min(1, tempo / duracao);
      const rampa = 0.1;
      const fator = Math.min(1, fracao / rampa, (1 - fracao) / rampa);
      let distancia = fracao - rampa / 2;
      if (fracao < rampa) distancia = fracao ** 2 / (2 * rampa);
      if (fracao > 1 - rampa) distancia = 1 - rampa - (1 - fracao) ** 2 / (2 * rampa);
      const opacidade = Math.max(0, Math.min(1, tempo / 0.42, (duracao + 0.8 - tempo) / 0.4));
      modelo.elemento.style.opacity = String(opacidade);
      posicionar((total * distancia) / (1 - rampa), dt, fator);
    }
    quadro = requestAnimationFrame(avancar);
  }

  const inicioZoom = () => {
    ampliando = true;
  };
  const fimZoom = () => {
    ampliando = false;
  };
  const atualizarMovimento = () => {
    if (modelo && quadro === undefined) {
      ultimo = undefined;
      quadro = requestAnimationFrame(avancar);
    }
  };
  const observarPreferencia = new MutationObserver(atualizarMovimento);
  mapa.on('zoomstart', inicioZoom).on('zoomend', fimZoom);

  function limpar() {
    if (cancelado) return;
    cancelado = true;
    cancelAnimationFrame(quadro);
    mapa.off('zoomstart', inicioZoom).off('zoomend', fimZoom).off('unload', limpar);
    movimentoReduzido.removeEventListener('change', atualizarMovimento);
    observarPreferencia.disconnect();
    marcador?.remove();
    modelo?.destruir();
  }
  mapa.on('unload', limpar);

  import('./viajante-3d.js')
    .then(({ criarViajante3D }) => !cancelado && criarViajante3D(meio, cor, tamanho))
    .then((viajante) => {
      if (!viajante) return;
      if (cancelado) return viajante.destruir();
      modelo = viajante;
      marcador = L.marker(coordenadas[0], {
        icon: L.divIcon({
          className: 'viajante-3d',
          iconSize: [tamanho, tamanho],
          iconAnchor: modelo.ancora,
          html: modelo.elemento,
        }),
        interactive: false,
        keyboard: false,
        zIndexOffset: 20000,
      }).addTo(camada);
      marcador.getElement().setAttribute('aria-hidden', 'true');
      const parado = semAnimacao() || movimentoReduzido.matches;
      modelo.elemento.style.opacity = parado ? '1' : '0';
      posicionar(parado ? total / 2 : 0, 0, 0);
      movimentoReduzido.addEventListener('change', atualizarMovimento);
      observarPreferencia.observe(document.documentElement, {
        attributeFilter: ['data-movimento'],
      });
      atualizarMovimento();
    })
    .catch(limpar); // O trajeto continua disponível quando o WebGL falha.

  return limpar;
}
