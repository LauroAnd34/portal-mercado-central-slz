/**
 * Camada do mapa (Leaflet). Só desenha: não conhece a lista nem os filtros.
 * Comunica-se com o resto da página por callbacks (`aoSelecionar`).
 */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { criarIconeDeCategoria } from './icones.js';
import { caminhoDoPonto } from './rotas-guardadas.js';
import { miniatura } from '../../dados/fotos-mapa.js';
import { MEIOS } from './meios-de-transporte.js';
import { desenharViajante as htmlDoViajante, RITMO } from './viajantes.js';

/** Caminho pelas ruas do Mercado até o ponto (ou linha reta, se não houver). */
const caminhoAte = (mercado, ponto) =>
  caminhoDoPonto(ponto.id, ponto.modoSugerido ?? 'a-pe') ?? [
    mercado.coordenadas,
    ponto.coordenadas,
  ];

/**
 * Mapa de fundo: OpenStreetMap padrão (gratuito, exige a atribuição abaixo).
 * Para produção com muito acesso, a política do OSM pede servidor próprio ou
 * um provedor contratado — basta trocar esta URL.
 * Modo escuro e alto contraste são feitos com filtros CSS (ver mapa.css).
 */
export const URL_MAPA_DE_FUNDO = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATRIBUICAO =
  '&copy; <a href="https://www.openstreetmap.org/copyright">colaboradores do OpenStreetMap</a>';

export function criarMapaInterativo(elemento, { mercado, pontos, categorias, aoSelecionar }) {
  const mapa = L.map(elemento, {
    center: mercado.coordenadas,
    zoom: 13,
    minZoom: 10,
    maxZoom: 19,
    zoomControl: false,
    // com o ponteiro em cima do mapa, a roda do mouse aproxima e afasta o mapa
    scrollWheelZoom: true,
    wheelPxPerZoomLevel: 90,
    keyboard: true,
    attributionControl: true,
  });
  mapa.attributionControl.setPrefix(false);
  L.control
    .zoom({ position: 'topright', zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' })
    .addTo(mapa);
  L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(mapa);

  /* Botão direito do mouse também arrasta o mapa (como nos apps de mapa). */
  let arrasteDireito = null;
  elemento.addEventListener('contextmenu', (evento) => evento.preventDefault());
  elemento.addEventListener('mousedown', (evento) => {
    if (evento.button !== 2) return;
    arrasteDireito = { x: evento.clientX, y: evento.clientY };
    elemento.classList.add('mapa--arrastando');
  });
  window.addEventListener('mousemove', (evento) => {
    if (!arrasteDireito) return;
    mapa.panBy([arrasteDireito.x - evento.clientX, arrasteDireito.y - evento.clientY], {
      animate: false,
    });
    arrasteDireito = { x: evento.clientX, y: evento.clientY };
  });
  window.addEventListener('mouseup', (evento) => {
    if (evento.button !== 2 || !arrasteDireito) return;
    arrasteDireito = null;
    elemento.classList.remove('mapa--arrastando');
  });

  /* Pinça no trackpad do computador (chega como Ctrl + roda) e no Safari do Mac
     (gesturechange): aproxima e afasta o mapa sem dar zoom na página inteira. */
  let acumulado = 0;
  elemento.addEventListener(
    'wheel',
    (evento) => {
      if (!evento.ctrlKey && !evento.metaKey) return;
      evento.preventDefault();
      evento.stopPropagation();
      acumulado += -evento.deltaY * 0.012;
      if (Math.abs(acumulado) < 0.5) return;
      const passo = Math.sign(acumulado);
      acumulado = 0;
      mapa.setZoomAround(mapa.mouseEventToContainerPoint(evento), mapa.getZoom() + passo);
    },
    { passive: false, capture: true },
  );
  let escalaInicial = 1;
  let zoomInicial = 0;
  elemento.addEventListener('gesturestart', (evento) => {
    evento.preventDefault();
    escalaInicial = evento.scale;
    zoomInicial = mapa.getZoom();
  });
  elemento.addEventListener('gesturechange', (evento) => {
    evento.preventDefault();
    const alvo = Math.round(zoomInicial + Math.log2(evento.scale / escalaInicial));
    if (alvo !== mapa.getZoom()) mapa.setZoom(alvo);
  });

  /* ---------- Camada de fundo ---------- */
  const fundo = L.tileLayer(URL_MAPA_DE_FUNDO, { attribution: ATRIBUICAO, maxZoom: 19 }).addTo(
    mapa,
  );
  fundo.on('tileerror', () => elemento.classList.add('mapa--sem-fundo'));
  fundo.on('tileload', () => elemento.classList.remove('mapa--sem-fundo'));

  /* ---------- Fotos dos pontos crescem com o zoom ----------
   * zoom 11 → 55%, 14 → 100%, 18 → 160% (limite, para não cobrir o mapa). */
  const ajustarPeloZoom = () => {
    const z = mapa.getZoom();
    const escala = Math.min(1.6, Math.max(0.55, 1 + (z - 14) * 0.15));
    elemento.style.setProperty('--escala-marcador', escala.toFixed(2));
  };
  mapa.on('zoomend', ajustarPeloZoom);
  ajustarPeloZoom();

  /** Margens para enquadrar sem esconder nada atrás do painel de detalhes. */
  const margens = () => {
    const painel = elemento.parentElement?.querySelector('.detalhes:not([hidden])');
    const posicao = painel && getComputedStyle(painel).position;
    // celular: o painel é uma gaveta embaixo — o caminho fica na parte de cima do mapa
    if (posicao === 'fixed')
      return { paddingTopLeft: [40, 70], paddingBottomRight: [40, painel.offsetHeight + 30] };
    const sobreposto = posicao === 'absolute';
    const largura = sobreposto ? painel.offsetWidth + 40 : 60;
    return { paddingTopLeft: [largura, 60], paddingBottomRight: [60, 60] };
  };
  const semAnimacao = () => Boolean(document.documentElement.dataset.movimento);

  /* ---------- Raios: linhas do Mercado até cada ponto ---------- */
  const camadaRaios = L.layerGroup().addTo(mapa);
  const camadaRota = L.layerGroup().addTo(mapa);
  const camadaRoteiro = L.layerGroup().addTo(mapa);
  const camadaMinhaPosicao = L.layerGroup().addTo(mapa);
  let marcadorEu = null;
  let circuloPrecisao = null;

  /* ---------- Marcador central ---------- */
  const marcadorMercado = L.marker(mercado.coordenadas, {
    icon: criarIconeDeCategoria(
      { cor: '#bed54a' },
      { imagem: miniatura(mercado.id), mercado: true },
    ),
    zIndexOffset: 1000,
    keyboard: true,
    title: mercado.nome,
  })
    .addTo(mapa)
    .bindTooltip('Mercado Central, ponto de partida', { direction: 'top', offset: [0, -30] });
  marcadorMercado.on('add', () =>
    rotularMarcador(marcadorMercado, `${mercado.nome}, ponto de partida`),
  );
  rotularMarcador(marcadorMercado, `${mercado.nome}, ponto de partida`);
  marcadorMercado.on('click', () => aoSelecionar?.(mercado.id));

  /* ---------- Marcadores dos pontos ---------- */
  const marcadores = new Map();
  for (const ponto of pontos) {
    const categoria = categorias[ponto.categoria];
    const imagem = miniatura(ponto.id);
    const marcador = L.marker(ponto.coordenadas, {
      icon: criarIconeDeCategoria(categoria, { imagem }),
      keyboard: true,
      title: ponto.nome,
      riseOnHover: true,
    }).bindTooltip(ponto.nome, { direction: 'top', offset: [0, -40] });
    marcador.on('click', () => aoSelecionar?.(ponto.id));
    marcador.on('add', () => rotularMarcador(marcador, `${ponto.nome} (${categoria.nome})`));
    marcadores.set(ponto.id, { marcador, ponto, categoria, imagem });
  }

  let selecionadoId = null;
  let emRoteiro = false; // com um roteiro aberto, as ligações radiais somem
  let idsVisiveis = new Set(pontos.map((p) => p.id));

  const desenharRaios = () => {
    camadaRaios.clearLayers();
    // com um destino escolhido, as outras ligações somem para não poluir o mapa
    const ids = emRoteiro || (selecionadoId && selecionadoId !== mercado.id) ? [] : idsVisiveis;
    for (const id of ids) {
      const { ponto, categoria } = marcadores.get(id);
      L.polyline(caminhoAte(mercado, ponto), {
        color: categoria.cor,
        weight: 2.5,
        opacity: 0.4,
        dashArray: '1 7',
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
        className: 'mapa__raio',
      }).addTo(camadaRaios);
    }
  };

  /* ---------- Viajante: um bonequinho que percorre a rota ----------
   * Pessoa a pé, bicicleta, moto ou carro, conforme o meio escolhido.
   * Com "reduzir movimento", fica parado no meio do caminho. */
  let animacaoViajante = 0;
  const pararViajante = () => cancelAnimationFrame(animacaoViajante);
  const desenharViajante = (coordenadas, meioId, cor) => {
    pararViajante();
    const meio = MEIOS.find((m) => m.id === meioId);
    if (!meio || coordenadas.length < 2) return;
    const pontos = coordenadas.map((c) => L.latLng(c));
    const acumulado = [0];
    for (let i = 1; i < pontos.length; i++)
      acumulado.push(acumulado[i - 1] + pontos[i - 1].distanceTo(pontos[i]));
    const total = acumulado.at(-1);
    if (!total) return;
    const posicaoEm = (fracao) => {
      const alvo = fracao * total;
      const i = acumulado.findIndex((d) => d >= alvo);
      if (i <= 0) return pontos[0];
      const t = (alvo - acumulado[i - 1]) / (acumulado[i] - acumulado[i - 1] || 1);
      return L.latLng(
        pontos[i - 1].lat + (pontos[i].lat - pontos[i - 1].lat) * t,
        pontos[i - 1].lng + (pontos[i].lng - pontos[i - 1].lng) * t,
      );
    };
    const html = htmlDoViajante(meioId);
    if (!html) return;
    const clara = `color-mix(in srgb, ${cor} 55%, #ffffff)`;
    const viajante = L.marker(pontos[0], {
      icon: L.divIcon({
        className: 'viajante',
        iconSize: [80, 80],
        iconAnchor: [40, 70],
        html: `<span class="viajante__vira" style="--cor-viajante:${cor};--cor-viajante-clara:${clara}">${html}</span>`,
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 5000,
    }).addTo(camadaRota);
    // rastro: o trecho já percorrido fica mais forte
    const rastro = L.polyline([pontos[0]], {
      color: cor,
      weight: 8,
      opacity: 0.55,
      lineCap: 'round',
      interactive: false,
    }).addTo(camadaRota);
    const elemento = () => viajante.getElement()?.querySelector('.viajante__vira');
    if (semAnimacao() || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      viajante.setLatLng(posicaoEm(0.5));
      elemento()?.classList.add('viajante--parado');
      return;
    }
    /* Ritmo calmo, para dar tempo de acompanhar: 12 s em rotas curtas, até
       30 s nas longas; quem anda a pé vai mais devagar que o carro. */
    const duracao = Math.min(30000, Math.max(12000, 9000 + total * 4)) * (RITMO[meioId] ?? 1);
    const pausa = 1800;
    let inicio = 0;
    let ultimo = pontos[0];
    let olhandoEsquerda = null;
    const passo = (agora) => {
      if (!inicio) inicio = agora;
      const decorrido = (agora - inicio) % (duracao + pausa);
      const fracao = Math.min(1, decorrido / duracao);
      // suaviza a saída e a chegada
      const suave = fracao < 0.5 ? 2 * fracao * fracao : 1 - (-2 * fracao + 2) ** 2 / 2;
      const aqui = posicaoEm(suave);
      viajante.setLatLng(aqui);
      if (decorrido < 40) rastro.setLatLngs([pontos[0]]);
      else if (fracao < 1) rastro.addLatLng(aqui);
      // vira o bonequinho para o lado em que está indo
      const dx = mapa.latLngToLayerPoint(aqui).x - mapa.latLngToLayerPoint(ultimo).x;
      if (Math.abs(dx) > 0.6) {
        const esquerda = dx < 0;
        if (esquerda !== olhandoEsquerda) {
          olhandoEsquerda = esquerda;
          elemento()?.classList.toggle('viajante--esquerda', esquerda);
        }
      }
      elemento()?.classList.toggle('viajante--parado', fracao >= 1);
      ultimo = aqui;
      animacaoViajante = requestAnimationFrame(passo);
    };
    animacaoViajante = requestAnimationFrame(passo);
  };

  /* Com um roteiro aberto, os pontos que não fazem parte dele (inclusive o
   * Mercado) ficam apagadinhos, mas continuam no mapa e clicáveis. */
  let idsDoRoteiro = null;
  const apagarForaDoRoteiro = (ids) => {
    idsDoRoteiro = ids;
    for (const [id, { marcador }] of marcadores)
      marcador.getElement()?.classList.toggle('marcador--apagado', Boolean(ids && !ids.has(id)));
    marcadorMercado.getElement()?.classList.toggle('marcador--apagado', Boolean(ids));
  };
  mapa.on('layeradd', (evento) => {
    if (!idsDoRoteiro || !(evento.layer instanceof L.Marker)) return;
    const el = evento.layer.getElement?.();
    if (el?.classList.contains('marcador')) apagarForaDoRoteiro(idsDoRoteiro);
  });

  /* ---------- Fotos sem ficar uma em cima da outra ----------
   * Como nos mapas ilustrados: cada foto procura um lugar livre perto do seu
   * ponto (com uma linha fina ligando os dois). Se não couber, vira um
   * pontinho; aproximando o mapa, ela volta a aparecer. */
  const camadaLigacoes = L.layerGroup().addTo(mapa);
  const arrumarMarcadores = () => {
    camadaLigacoes.clearLayers();
    const escala = parseFloat(elemento.style.getPropertyValue('--escala-marcador')) || 1;
    const lado = 48 * escala + 10;
    const ocupados = [];
    const cabe = (x, y, l) =>
      ocupados.every(
        (o) => Math.abs(o.x - x) >= (o.l + l) / 2 || Math.abs(o.y - y) >= (o.l + l) / 2,
      );
    // o Mercado fica sempre no lugar
    const pm = mapa.latLngToContainerPoint(mercado.coordenadas);
    ocupados.push({
      x: pm.x,
      y: pm.y - 33 * Math.max(1, escala),
      l: 66 * Math.max(1, escala) + 10,
    });
    const lista = [...marcadores.values()]
      .filter(({ marcador }) => mapa.hasLayer(marcador))
      .sort(
        (a, b) =>
          (b.ponto.id === selecionadoId) - (a.ponto.id === selecionadoId) ||
          (b.ponto.destaque ? 1 : 0) - (a.ponto.destaque ? 1 : 0) ||
          a.ponto.distanciaKm - b.ponto.distanciaKm,
      );
    const tamanho = mapa.getSize();
    for (const { marcador, ponto, categoria } of lista) {
      const el = marcador.getElement();
      if (!el) continue;
      const p = mapa.latLngToContainerPoint(ponto.coordenadas);
      const centro = { x: p.x, y: p.y - (lado - 10) / 2 - 5 };
      // fora da tela: não disputa espaço
      if (p.x < -80 || p.y < -80 || p.x > tamanho.x + 80 || p.y > tamanho.y + 80) {
        el.style.setProperty('--dx', '0px');
        el.style.setProperty('--dy', '0px');
        el.classList.remove('marcador--recolhido');
        continue;
      }
      let escolhido = cabe(centro.x, centro.y, lado) ? { x: 0, y: 0 } : null;
      const fixo = ponto.id === selecionadoId;
      for (let anel = 1; !escolhido && !fixo && anel <= 2; anel++) {
        for (let k = 0; k < 8 && !escolhido; k++) {
          const ang = (k / 8) * Math.PI * 2 - Math.PI / 2;
          const dx = Math.cos(ang) * lado * anel * 1.05;
          const dy = Math.sin(ang) * lado * anel * 1.05;
          if (cabe(centro.x + dx, centro.y + dy, lado)) escolhido = { x: dx, y: dy };
        }
      }
      if (!escolhido && fixo) escolhido = { x: 0, y: 0 };
      if (escolhido) {
        ocupados.push({ x: centro.x + escolhido.x, y: centro.y + escolhido.y, l: lado });
        el.classList.remove('marcador--recolhido');
        el.style.setProperty('--dx', `${escolhido.x.toFixed(1)}px`);
        el.style.setProperty('--dy', `${escolhido.y.toFixed(1)}px`);
        if (escolhido.x || escolhido.y) {
          const ponta = mapa.containerPointToLatLng([p.x + escolhido.x, p.y + escolhido.y]);
          L.polyline([ponto.coordenadas, ponta], {
            color: categoria.cor,
            weight: 2,
            opacity: 0.9,
            interactive: false,
            className: 'mapa__ligacao',
          }).addTo(camadaLigacoes);
          L.circleMarker(ponto.coordenadas, {
            radius: 4,
            color: '#ffffff',
            weight: 2,
            fillColor: categoria.cor,
            fillOpacity: 1,
            interactive: false,
          }).addTo(camadaLigacoes);
        }
      } else {
        el.classList.add('marcador--recolhido');
        el.style.setProperty('--dx', '0px');
        el.style.setProperty('--dy', '0px');
      }
    }
  };
  mapa.on('zoomend moveend', () => requestAnimationFrame(arrumarMarcadores));
  mapa.whenReady(() => setTimeout(arrumarMarcadores, 50));

  const api = {
    mapa,
    /** Mostra só os pontos com estes ids. */
    filtrar(ids) {
      idsVisiveis = new Set(ids);
      for (const [id, { marcador }] of marcadores) {
        if (idsVisiveis.has(id)) marcador.addTo(mapa);
        else marcador.remove();
      }
      desenharRaios();
      requestAnimationFrame(arrumarMarcadores);
    },
    /** Destaca um ponto (ou o Mercado) e centraliza a vista. */
    selecionar(id, { mover = true } = {}) {
      if (selecionadoId && marcadores.has(selecionadoId)) {
        const anterior = marcadores.get(selecionadoId);
        anterior.marcador.setIcon(
          criarIconeDeCategoria(anterior.categoria, { imagem: anterior.imagem }),
        );
        rotularMarcador(anterior.marcador, `${anterior.ponto.nome} (${anterior.categoria.nome})`);
      }
      selecionadoId = id;
      pararViajante();
      camadaRota.clearLayers();
      if (id) {
        camadaRoteiro.clearLayers();
        emRoteiro = false;
        apagarForaDoRoteiro(null);
      }
      if (id === mercado.id || !marcadores.has(id)) {
        if (mover && id) api.centralizarNoMercado();
        desenharRaios();
        return;
      }
      const { marcador, ponto, categoria, imagem } = marcadores.get(id);
      marcador.setIcon(criarIconeDeCategoria(categoria, { selecionado: true, imagem }));
      rotularMarcador(marcador, `${ponto.nome} (${categoria.nome}), selecionado`);
      desenharRaios();
      requestAnimationFrame(arrumarMarcadores);
      // linha destacada Mercado → ponto, até a rota real chegar
      const caminho = caminhoAte(mercado, ponto);
      L.polyline(caminho, { color: '#ffffff', weight: 9, opacity: 0.9, lineJoin: 'round' }).addTo(
        camadaRota,
      );
      L.polyline(caminho, {
        color: categoria.cor,
        weight: 5,
        lineJoin: 'round',
        className: 'mapa__rota',
      }).addTo(camadaRota);
      if (mover) {
        mapa.flyToBounds(L.latLngBounds(caminho), {
          ...margens(),
          maxZoom: 17,
          duration: semAnimacao() ? 0 : 0.8,
        });
      }
    },
    /** Desenha a rota real (ou aproximada), com rótulo de distância e tempo no meio. */
    desenharRota(coordenadas, cor, rotulo = '', meioId = null) {
      pararViajante();
      camadaRota.clearLayers();
      L.polyline(coordenadas, {
        color: '#ffffff',
        weight: 10,
        opacity: 0.95,
        lineJoin: 'round',
      }).addTo(camadaRota);
      L.polyline(coordenadas, {
        color: cor,
        weight: 6,
        opacity: 1,
        lineJoin: 'round',
        className: 'mapa__rota',
      }).addTo(camadaRota);
      L.polyline(coordenadas, {
        color: '#ffffff',
        weight: 3,
        opacity: 0.9,
        interactive: false,
        className: 'mapa__rota-fluxo',
      }).addTo(camadaRota);
      if (rotulo && coordenadas.length > 1) {
        const meio = coordenadas[Math.floor(coordenadas.length / 2)];
        L.tooltip({
          permanent: true,
          direction: 'center',
          className: 'rotulo-rota',
          interactive: false,
        })
          .setLatLng(meio)
          .setContent(rotulo)
          .addTo(camadaRota);
      }
      if (meioId) desenharViajante(coordenadas, meioId, cor);
      mapa.flyToBounds(L.latLngBounds(coordenadas), {
        ...margens(),
        maxZoom: 17,
        duration: semAnimacao() ? 0 : 0.8,
      });
    },
    /** Realça o marcador de um ponto (ao passar o mouse ou o foco na lista). */
    destacar(id) {
      for (const [chave, { marcador }] of marcadores) {
        marcador.getElement()?.classList.toggle('marcador--destacado', chave === id);
      }
    },
    /** Botão de tela cheia no próprio mapa. */
    adicionarBotaoTelaCheia() {
      const palco = elemento.parentElement;
      if (!palco?.requestFullscreen) return;
      const icone = (cheio) =>
        cheio
          ? '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
          : '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      const Controle = L.Control.extend({
        options: { position: 'topright' },
        onAdd() {
          const botao = L.DomUtil.create('button', 'mapa__tela-cheia mapa__expandir');
          botao.type = 'button';
          const atualizar = () => {
            const cheio = document.fullscreenElement === palco;
            botao.innerHTML = icone(cheio);
            botao.setAttribute(
              'aria-label',
              cheio ? 'Sair da tela cheia' : 'Ver o mapa em tela cheia',
            );
            botao.title = botao.getAttribute('aria-label');
          };
          atualizar();
          L.DomEvent.disableClickPropagation(botao);
          L.DomEvent.on(botao, 'click', () =>
            document.fullscreenElement ? document.exitFullscreen() : palco.requestFullscreen(),
          );
          document.addEventListener('fullscreenchange', () => {
            atualizar();
            setTimeout(() => mapa.invalidateSize(), 150);
          });
          return botao;
        },
      });
      new Controle().addTo(mapa);
    },
    centralizarNoMercado() {
      mapa.setView(mercado.coordenadas, 16);
    },
    mostrarCentroHistorico() {
      const doCentro = pontos.filter((p) =>
        ['centro-historico', 'fe', 'cultura'].includes(p.categoria),
      );
      mapa.fitBounds(L.latLngBounds([mercado.coordenadas, ...doCentro.map((p) => p.coordenadas)]), {
        ...margens(),
      });
    },
    mostrarIlhaInteira() {
      mapa.fitBounds(L.latLngBounds([mercado.coordenadas, ...pontos.map((p) => p.coordenadas)]), {
        ...margens(),
      });
    },
    /** Roteiro: paradas numeradas + caminho (real ou em linha reta). */
    mostrarRoteiro({ paradas, coordenadas, cor }) {
      api.selecionar(null, { mover: false });
      emRoteiro = true;
      apagarForaDoRoteiro(new Set(paradas.map((p) => p.id)));
      camadaRaios.clearLayers();
      camadaRoteiro.clearLayers();
      L.polyline(coordenadas, { color: '#ffffff', weight: 9, opacity: 0.9 }).addTo(camadaRoteiro);
      L.polyline(coordenadas, { color: cor, weight: 5, className: 'mapa__rota' }).addTo(
        camadaRoteiro,
      );
      paradas.forEach((parada, i) => {
        const numero = L.marker(parada.coordenadas, {
          icon: L.divIcon({
            className: 'marcador-numero',
            html: `<span style="background:${cor}">${i + 1}</span>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          }),
          keyboard: false, // a lista de paradas ao lado é a forma acessível
          zIndexOffset: 2000,
        }).bindTooltip(`${i + 1}. ${parada.nome}`, { direction: 'top', offset: [0, -14] });
        numero.addTo(camadaRoteiro);
      });
      mapa.fitBounds(L.latLngBounds(coordenadas), margens());
    },
    /** Apaga o caminho desenhado (ex.: enquanto espera a localização da pessoa). */
    limparRota() {
      pararViajante();
      camadaRota.clearLayers();
    },
    limparRoteiro() {
      apagarForaDoRoteiro(null);
      camadaRoteiro.clearLayers();
      emRoteiro = false;
      desenharRaios();
    },
    /**
     * Marca a posição da pessoa (fica só no navegador; nada é enviado).
     * Ponto azul com ondas, rótulo "Você está aqui" e o círculo da precisão.
     */
    mostrarMinhaPosicao(coordenadas, { precisaoM = 0, mover = true } = {}) {
      if (!marcadorEu) {
        marcadorEu = L.marker(coordenadas, {
          icon: L.divIcon({
            className: 'minha-posicao',
            html: `<span class="minha-posicao__onda"></span><span class="minha-posicao__onda minha-posicao__onda--2"></span>
              <span class="minha-posicao__ponto"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="6" r="3.2" fill="#fff"/><path d="M6 21c0-4.2 2.7-7.5 6-7.5s6 3.3 6 7.5z" fill="#fff"/></svg></span>
              <span class="minha-posicao__rotulo">Você está aqui</span>`,
            iconSize: [56, 56],
            iconAnchor: [28, 28],
          }),
          zIndexOffset: 2000,
          keyboard: true,
          title: 'Sua localização',
          alt: 'Sua localização',
        }).addTo(camadaMinhaPosicao);
        circuloPrecisao = L.circle(coordenadas, {
          radius: 1,
          color: '#1a73e8',
          weight: 1,
          fillColor: '#1a73e8',
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(camadaMinhaPosicao);
      }
      marcadorEu.setLatLng(coordenadas);
      circuloPrecisao.setLatLng(coordenadas);
      circuloPrecisao.setRadius(precisaoM && precisaoM < 3000 ? precisaoM : 0);
      if (mover) {
        mapa.flyToBounds(L.latLngBounds([coordenadas, mercado.coordenadas]), {
          padding: [70, 70],
          maxZoom: 16,
          duration: document.documentElement.dataset.movimento ? 0 : 1,
        });
      }
    },
    centralizarEmMim() {
      if (marcadorEu)
        mapa.flyTo(marcadorEu.getLatLng(), 17, {
          duration: document.documentElement.dataset.movimento ? 0 : 0.8,
        });
    },
    /** Botão "Onde estou" no próprio mapa. */
    adicionarBotaoLocalizar(aoClicar) {
      const Controle = L.Control.extend({
        options: { position: 'topright' },
        onAdd() {
          const botao = L.DomUtil.create('button', 'mapa__localizar');
          botao.type = 'button';
          botao.title = 'Mostrar onde estou';
          botao.setAttribute('aria-label', 'Mostrar onde estou no mapa');
          botao.innerHTML =
            '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
          L.DomEvent.disableClickPropagation(botao);
          L.DomEvent.on(botao, 'click', aoClicar);
          return botao;
        },
      });
      new Controle().addTo(mapa);
    },
    redimensionar: () => mapa.invalidateSize(),
  };

  desenharRaios();
  mapa.setView(mercado.coordenadas, 16);
  ajustarPeloZoom();
  api.adicionarBotaoTelaCheia();
  // botão único no mapa para voltar a ver tudo (ilha inteira com o Mercado)
  const Controle = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const botao = L.DomUtil.create('button', 'mapa__tela-cheia mapa__ilha');
      botao.type = 'button';
      botao.title = 'Ver todos os pontos de São Luís';
      botao.setAttribute('aria-label', 'Ver todos os pontos de São Luís');
      botao.innerHTML =
        '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6M12 8v8M8 12h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
      L.DomEvent.disableClickPropagation(botao);
      L.DomEvent.on(botao, 'click', () => api.mostrarIlhaInteira());
      return botao;
    },
  });
  new Controle().addTo(mapa);
  return api;
}

/** Dá nome acessível ao marcador (o Leaflet só põe `title`). */
function rotularMarcador(marcador, rotulo) {
  const elemento = marcador.getElement?.();
  if (!elemento) return;
  elemento.setAttribute('role', 'button');
  elemento.setAttribute('aria-label', rotulo);
}
