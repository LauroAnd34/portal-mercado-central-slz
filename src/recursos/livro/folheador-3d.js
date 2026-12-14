/**
 * Folhear o livro em 3D: as páginas diagramadas viram como num livro de
 * verdade. No computador aparecem duas páginas abertas; no celular, uma.
 * Teclado: setas viram a página, Home/End vão para o começo e o fim, Esc fecha.
 * Com "reduzir movimento", a troca é só um esmaecer.
 */
import { anunciar } from '../../nucleo/anunciador.js';
import { htmlDaPagina, urlDoFundo } from './paginas-vivas.js';

// páginas exportadas da diagramação (publico/livro/paginas), na ordem do livro.
export const PAGINAS = Array.from({ length: 81 }, (_, i) => i + 1); // páginas 1 a 81 (82 a 89 estão em branco)
const url = urlDoFundo;
const DURACAO = 1100;

/** Pares de páginas abertas: a capa sozinha à direita, depois de duas em duas. */
function montarAberturas(paginas) {
  const aberturas = [[null, paginas[0]]];
  for (let i = 1; i < paginas.length; i += 2) aberturas.push([paginas[i], paginas[i + 1] ?? null]);
  return aberturas;
}

export function criarFolheador() {
  const janela = document.querySelector('[data-folheador]');
  if (!janela) return null;
  const palco = janela.querySelector('[data-folheador-palco]');
  const livro = janela.querySelector('[data-folheador-livro]');
  const contador = janela.querySelector('[data-folheador-contador]');
  const barra = janela.querySelector('[data-folheador-barra]');
  const anterior = janela.querySelector('[data-folheador-anterior]');
  const proxima = janela.querySelector('[data-folheador-proxima]');
  const aberturas = montarAberturas(PAGINAS);
  const reduzido = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches ||
    Boolean(document.documentElement.dataset.movimento);

  let duplo = true; // duas páginas (computador) ou uma (celular)
  let posicao = 0; // índice da abertura (duplo) ou da página (simples)
  let virando = false;

  const preparar = new Map();
  const carregar = (n) => {
    if (n === null || n === undefined || preparar.has(n)) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = url(n);
    preparar.set(n, img);
  };

  /** Uma página: papel com a imagem e um brilho/sombra que muda ao virar. */
  const pagina = (n, lado) => {
    const el = document.createElement('div');
    el.className = `pagina-3d pagina-3d--${lado}`;
    if (n === null || n === undefined) {
      el.classList.add('pagina-3d--vazia');
      return el;
    }
    // só a imagem da página (leve para virar); o texto selecionável fica no "ampliar"
    el.innerHTML = htmlDaPagina(n, { carregamento: 'eager', texto: false });
    const img = el.querySelector('img');
    if (!img || img.complete) el.classList.add('pagina-3d--pronta');
    else img.addEventListener('load', () => el.classList.add('pagina-3d--pronta'), { once: true });
    return el;
  };

  const total = () => (duplo ? aberturas.length : PAGINAS.length);
  const paginasEm = (i) => (duplo ? aberturas[i] : [null, PAGINAS[i]]);

  const atualizarControles = () => {
    anterior.disabled = posicao === 0;
    proxima.disabled = posicao >= total() - 1;
    barra.max = String(total() - 1);
    barra.value = String(posicao);
    const [esq, dir] = paginasEm(posicao);
    const nomes = [esq, dir]
      .filter((n) => n !== null && n !== undefined)
      .map((n) => (n === 1 ? 'Capa' : `página ${n}`));
    const texto = nomes.join(' e ');
    contador.textContent = texto.charAt(0).toUpperCase() + texto.slice(1);
    barra.setAttribute('aria-valuetext', contador.textContent);
    // livro fechado (capa) ou na última página: centraliza o que aparece
    livro.classList.toggle('folheador__livro--capa', duplo && posicao === 0);
    livro.classList.toggle(
      'folheador__livro--fim',
      duplo && posicao === total() - 1 && aberturas.at(-1)[1] === null,
    );
    // espessura das pilhas de páginas de cada lado
    const progresso = posicao / Math.max(1, total() - 1);
    livro.style.setProperty('--pilha-esq', `${Math.round(progresso * 10)}px`);
    livro.style.setProperty('--pilha-dir', `${Math.round((1 - progresso) * 10)}px`);
    for (let k = 1; k <= 3; k++) paginasEm(Math.min(total() - 1, posicao + k)).forEach(carregar);
  };

  const desenhar = () => {
    const [esq, dir] = paginasEm(posicao);
    livro.querySelectorAll('.pagina-3d, .virada-3d').forEach((el) => el.remove());
    if (duplo) livro.append(pagina(esq, 'esquerda'));
    livro.append(pagina(dir, 'direita'));
    atualizarControles();
  };

  const medir = () => {
    const largura = palco.clientWidth;
    const altura = palco.clientHeight;
    const novoDuplo = largura >= 820 && largura / altura > 1.25;
    // no meio de uma virada não troca o modo (evita voltar de página)
    if (novoDuplo !== duplo && !virando) {
      // mantém a página que a pessoa estava vendo
      const atual = paginasEm(posicao).find((n) => n !== null && n !== undefined);
      duplo = novoDuplo;
      const idx = PAGINAS.indexOf(atual);
      posicao = duplo ? (idx <= 0 ? 0 : Math.ceil(idx / 2)) : Math.max(0, idx);
      desenhar();
    }
    const lado = duplo
      ? Math.min((largura - 48) / 2, altura - 24)
      : Math.min(largura - 24, altura - 24);
    livro.style.setProperty('--lado', `${Math.max(140, Math.floor(lado))}px`);
    livro.classList.toggle('folheador__livro--duplo', duplo);
  };

  /** Celular: uma página por vez, deslizando para o lado (como num leitor
      digital). A página nova só entra depois de a imagem estar pronta, para
      nunca aparecer em branco. */
  const deslizar = async (destino, passo) => {
    virando = true;
    const atual = livro.querySelector('.pagina-3d');
    const nova = pagina(PAGINAS[destino], 'direita');
    const img = nova.querySelector('img');
    nova.style.transform = `translateX(${passo > 0 ? 105 : -105}%)`;
    livro.append(nova);
    try {
      await Promise.race([img?.decode(), new Promise((r) => setTimeout(r, 1500))]);
    } catch {
      /* segue mesmo assim */
    }
    nova.classList.add('pagina-3d--pronta');
    const tempo = { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' };
    const sai = atual?.animate(
      [{ transform: 'translateX(0)' }, { transform: `translateX(${passo > 0 ? -105 : 105}%)` }],
      tempo,
    );
    const entra = nova.animate(
      [{ transform: nova.style.transform }, { transform: 'translateX(0)' }],
      tempo,
    );
    await Promise.all([sai?.finished, entra.finished].filter(Boolean)).catch(() => {});
    atual?.remove();
    nova.style.transform = '';
    entra.cancel();
    posicao = destino;
    atualizarControles();
    virando = false;
    anunciar(contador.textContent);
  };

  /** Vira uma folha para frente (+1) ou para trás (-1), com animação 3D. */
  const virar = (passo) => {
    const destino = posicao + passo;
    if (virando || destino < 0 || destino >= total()) return;
    if (reduzido()) {
      livro.classList.add('folheador__livro--esmaecendo');
      setTimeout(() => {
        posicao = destino;
        desenhar();
        livro.classList.remove('folheador__livro--esmaecendo');
      }, 180);
      return;
    }
    if (!duplo) return deslizar(destino, passo);
    virando = true;
    const [esqAtual, dirAtual] = paginasEm(posicao);
    const [esqNova, dirNova] = paginasEm(destino);
    const folha = document.createElement('div');
    folha.className = `virada-3d virada-3d--${passo > 0 ? 'frente' : 'tras'}`;
    if (!duplo) folha.classList.add('virada-3d--simples');
    const frente = pagina(passo > 0 ? dirAtual : duplo ? esqAtual : dirNova, 'frente');
    const verso = pagina(passo > 0 ? (duplo ? esqNova : null) : duplo ? dirNova : null, 'verso');
    folha.append(frente, verso);

    // o que fica por baixo da folha que está virando
    const fixas = livro.querySelectorAll('.pagina-3d');
    if (duplo) {
      if (passo > 0) fixas[1]?.replaceWith(pagina(dirNova, 'direita'));
      else fixas[0]?.replaceWith(pagina(esqNova, 'esquerda'));
    } else if (passo > 0) fixas[0]?.replaceWith(pagina(dirNova, 'direita'));
    livro.append(folha);
    livro.classList.add('folheador__livro--virando');
    // a capa/fim mudam a posição do livro junto com a virada
    if (duplo) {
      livro.classList.toggle('folheador__livro--capa', destino === 0);
      livro.classList.toggle(
        'folheador__livro--fim',
        destino === total() - 1 && aberturas.at(-1)[1] === null,
      );
    }
    requestAnimationFrame(() => requestAnimationFrame(() => folha.classList.add('virada-3d--ir')));
    setTimeout(
      () => {
        posicao = destino;
        desenhar();
        livro.classList.remove('folheador__livro--virando');
        virando = false;
        anunciar(contador.textContent);
      },
      (duplo ? DURACAO : 750) + 30,
    );
  };

  const irPara = (indice) => {
    posicao = Math.max(0, Math.min(total() - 1, indice));
    desenhar();
  };

  /* Ampliar: a página atual em tamanho grande, com rolagem. O texto é texto
     de verdade, então fica nítido em qualquer tamanho. */
  const zoom = janela.querySelector('[data-folheador-zoom]');
  const abrirZoom = (n) => {
    zoom.querySelector('[data-folheador-zoom-pagina]').innerHTML = htmlDaPagina(n, {
      carregamento: 'eager',
    });
    zoom.hidden = false;
    zoom.querySelector('[data-folheador-zoom-fechar]').focus();
  };
  const fecharZoom = () => {
    zoom.hidden = true;
    janela.querySelector('[data-folheador-ampliar]')?.focus();
  };
  janela.querySelector('[data-folheador-ampliar]')?.addEventListener('click', () => {
    const [esq, dir] = paginasEm(posicao);
    abrirZoom(dir ?? esq);
  });
  zoom.querySelector('[data-folheador-zoom-fechar]').addEventListener('click', fecharZoom);
  janela.addEventListener('cancel', (evento) => {
    if (!zoom.hidden) {
      evento.preventDefault();
      fecharZoom();
    }
  });

  anterior.addEventListener('click', () => virar(-1));
  proxima.addEventListener('click', () => virar(1));
  barra.addEventListener('input', () => irPara(Number(barra.value)));
  janela.querySelector('[data-fechar-folheador]').addEventListener('click', () => janela.close());
  janela.addEventListener('keydown', (evento) => {
    if (evento.target === barra || !zoom.hidden) return;
    const acoes = {
      ArrowRight: () => virar(1),
      ArrowLeft: () => virar(-1),
      PageDown: () => virar(1),
      PageUp: () => virar(-1),
      Home: () => irPara(0),
      End: () => irPara(total() - 1),
    };
    if (acoes[evento.key]) {
      evento.preventDefault();
      acoes[evento.key]();
    }
  });

  // tocar na metade direita vira para frente; na esquerda, para trás. Arrastar também.
  let toque = null;
  let abertoEm = 0;
  palco.addEventListener('pointerdown', (evento) => {
    // ignora o toque que abriu o livro (às vezes ele "vaza" para cá)
    if (performance.now() - abertoEm < 450) return;
    toque = { x: evento.clientX, t: performance.now() };
  });
  palco.addEventListener('pointerup', (evento) => {
    if (!toque) return;
    if (evento.target.closest('a')) return (toque = null);
    const dx = evento.clientX - toque.x;
    const rapido = performance.now() - toque.t < 800;
    toque = null;
    if (Math.abs(dx) > 40 && rapido) return virar(dx < 0 ? 1 : -1);
    if (Math.abs(dx) > 8) return;
    const caixa = livro.getBoundingClientRect();
    if (evento.clientX < caixa.left || evento.clientX > caixa.right) return;
    // duas páginas: metade direita avança. Uma página: o terço esquerdo volta.
    const corte = duplo ? caixa.width / 2 : caixa.width / 3;
    virar(evento.clientX > caixa.left + corte ? 1 : -1);
  });

  new ResizeObserver(() => janela.open && medir()).observe(palco);

  return {
    /** Página que está à vista (a da direita, se houver duas). */
    paginaAtual: () => {
      const [esq, dir] = paginasEm(posicao);
      return dir ?? esq;
    },
    abrir(indicePagina = 0) {
      abertoEm = performance.now();
      toque = null;
      virando = false;
      zoom.hidden = true;
      janela.showModal();
      duplo = null; // força o primeiro cálculo
      const idx = Math.max(0, indicePagina);
      posicao = 0;
      medir();
      posicao = duplo ? (idx === 0 ? 0 : Math.ceil(idx / 2)) : idx;
      desenhar();
      proxima.focus();
    },
  };
}
