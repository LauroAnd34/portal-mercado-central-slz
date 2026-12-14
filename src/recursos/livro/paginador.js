/**
 * Leitura em páginas (estilo leitor digital), usada na tela cheia do livro.
 * Técnica: colunas de CSS — o capítulo é dividido em "páginas" lado a lado e o
 * leitor mostra uma (ou duas, em telas largas) de cada vez. Mesma ideia de
 * leitores como o foliate-js e o epub.js.
 *
 * Como virar a página (todas funcionam juntas):
 *  - tocar/clicar na lateral direita ou esquerda do texto;
 *  - arrastar o dedo para o lado;
 *  - setas, Page Up/Down e barra de espaço;
 *  - a barra de progresso embaixo (arrastar para ir a qualquer página);
 *  - tocar no meio do texto mostra/esconde as ferramentas.
 * Leitores de tela continuam lendo o texto inteiro, na ordem normal.
 */
const VAO = 64; // espaço entre colunas, em px

export function criarPaginador({ leitor, texto, aoPrecisarDeOutroCapitulo, minutosDoCapitulo }) {
  let ativo = false;
  let pagina = 0;
  let total = 1;
  let passo = 1;
  let limite = 0;
  let esperaRolagem;
  const posicaoDaPagina = (indice) => Math.min(indice * passo, limite);
  const status = leitor.querySelector('[data-status-pagina]');
  const deslizador = leitor.querySelector('[data-deslizador-pagina]');
  const medir = () => {
    if (!ativo) return;
    const largura = texto.clientWidth;
    if (!largura) return;
    const colunas = largura >= 960 ? 2 : 1;
    texto.classList.toggle('leitor__texto--duas-colunas', colunas === 2);
    texto.style.columnWidth = `${Math.floor((largura - VAO * (colunas - 1)) / colunas)}px`;
    texto.style.columnGap = `${VAO}px`;
    passo = largura + VAO;
    limite = Math.max(0, texto.scrollWidth - largura);
    total = 1 + Math.ceil(Math.max(0, limite - 2) / passo);
    deslizador.max = String(total);
    irPara(Math.min(pagina, total - 1));
  };

  const atualizarStatus = () => {
    const restante = Math.max(0, Math.round(minutosDoCapitulo() * (1 - (pagina + 1) / total)));
    status.textContent = `Página ${pagina + 1} de ${total}${
      restante > 0 ? ` · ${restante} min até o fim do capítulo` : ' · fim do capítulo'
    }`;
    deslizador.value = String(pagina + 1);
    deslizador.setAttribute('aria-valuetext', `Página ${pagina + 1} de ${total}`);
  };

  function irPara(nova) {
    clearTimeout(esperaRolagem);
    pagina = Math.max(0, Math.min(nova, total - 1));
    texto.scrollTo({ left: posicaoDaPagina(pagina), behavior: 'instant' });
    atualizarStatus();
  }

  const proxima = () => {
    if (pagina < total - 1) irPara(pagina + 1);
    else aoPrecisarDeOutroCapitulo(1);
  };
  const anterior = () => {
    if (pagina > 0) irPara(pagina - 1);
    else aoPrecisarDeOutroCapitulo(-1);
  };

  // algo dentro do texto foi trazido à vista (leitura em voz alta, busca, marcador):
  // descobre em que página ficou
  texto.addEventListener('scroll', () => {
    if (!ativo) return;
    clearTimeout(esperaRolagem);
    esperaRolagem = setTimeout(() => {
      const esquerda = texto.scrollLeft;
      if (Math.abs(esquerda - posicaoDaPagina(pagina)) <= 2) return;
      const anterior = Math.min(total - 1, Math.floor(esquerda / passo));
      const seguinte = Math.min(total - 1, anterior + 1);
      const maisPerto = Math.abs(esquerda - posicaoDaPagina(anterior)) <
        Math.abs(esquerda - posicaoDaPagina(seguinte)) ? anterior : seguinte;
      irPara(maisPerto);
    }, 120);
  });

  /* ---------- barras somem sozinhas ----------
   * Como no Kindle: depois de alguns segundos sem mexer nelas, as barras de
   * cima e de baixo somem. Um toque no meio da página traz de volta. */
  const ESPERA_OCULTAR = 4000;
  let temporizador = 0;
  let sobreBarras = false;
  const agendarOcultar = () => {
    clearTimeout(temporizador);
    if (!ativo || document.body.classList.contains('leitura-sem-ferramentas')) return;
    temporizador = setTimeout(() => {
      const emUso =
        sobreBarras ||
        leitor.querySelector(
          '.leitor__topo:focus-within, .leitor__barra:focus-within, .leitor__rodape-leitura:focus-within, [data-gaveta]:not([hidden])',
        ) ||
        leitor.dataset.estadoVoz === 'falando' ||
        document.querySelector('dialog[open]');
      if (emUso) return agendarOcultar();
      if (ativo) document.body.classList.add('leitura-sem-ferramentas');
    }, ESPERA_OCULTAR);
  };
  leitor
    .querySelectorAll('.leitor__topo, .leitor__barra, .leitor__rodape-leitura')
    .forEach((barra) => {
      barra.addEventListener('pointerenter', () => (sobreBarras = true));
      barra.addEventListener('pointerleave', () => {
        sobreBarras = false;
        agendarOcultar();
      });
      barra.addEventListener('focusout', () => agendarOcultar());
    });

  /* ---------- toques, cliques e gestos ---------- */
  let inicio = null;
  texto.addEventListener('pointerdown', (evento) => {
    if (!ativo) return;
    inicio = { x: evento.clientX, y: evento.clientY, t: performance.now() };
  });
  texto.addEventListener('pointerup', (evento) => {
    if (!ativo || !inicio) return;
    const dx = evento.clientX - inicio.x;
    const dy = evento.clientY - inicio.y;
    const rapido = performance.now() - inicio.t < 700;
    inicio = null;
    // não atrapalha quem toca num link, num termo do glossário ou seleciona texto
    if (evento.target.closest('a, button, input, summary, .termo')) return;
    if (String(window.getSelection()).trim()) return;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && rapido) {
      if (dx < 0) proxima();
      else anterior();
      return;
    }
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
    const caixa = texto.getBoundingClientRect();
    const fracao = (evento.clientX - caixa.left) / caixa.width;
    if (fracao > 0.7) proxima();
    else if (fracao < 0.3) anterior();
    else {
      document.body.classList.toggle('leitura-sem-ferramentas');
      agendarOcultar();
    }
  });
  // roda do mouse/trackpad: vira UMA página por gesto. O trackpad continua
  // mandando eventos por um tempo depois que o dedo sai (inércia) — esses
  // eventos fazem parte do mesmo gesto e são ignorados.
  let ultimoEventoRoda = 0;
  let gestoJaVirou = false;
  texto.addEventListener(
    'wheel',
    (evento) => {
      if (!ativo) return;
      evento.preventDefault();
      const agora = performance.now();
      if (agora - ultimoEventoRoda > 300) gestoJaVirou = false; // começou um gesto novo
      ultimoEventoRoda = agora;
      if (gestoJaVirou) return;
      const delta =
        Math.abs(evento.deltaY) > Math.abs(evento.deltaX) ? evento.deltaY : evento.deltaX;
      if (Math.abs(delta) < 15) return;
      gestoJaVirou = true;
      if (delta > 0) proxima();
      else anterior();
    },
    { passive: false },
  );
  document.addEventListener('keydown', (evento) => {
    if (!ativo || evento.altKey || evento.ctrlKey || evento.metaKey) return;
    if (evento.target.closest('input, select, textarea, [contenteditable]')) return;
    if (document.querySelector('dialog[open]')) return;
    const teclas = {
      ArrowRight: proxima,
      ArrowLeft: anterior,
      PageDown: proxima,
      PageUp: anterior,
      ' ': evento.shiftKey ? anterior : proxima,
    };
    if (evento.key === ' ' && evento.target.closest('button, a')) return;
    if (teclas[evento.key]) {
      evento.preventDefault();
      teclas[evento.key]();
    }
  });
  deslizador.addEventListener('input', () =>
    irPara(Number(deslizador.value) - 1),
  );
  leitor.querySelector('[data-pagina-anterior]')?.addEventListener('click', () => anterior());
  leitor.querySelector('[data-pagina-proxima]')?.addEventListener('click', () => proxima());

  // mudou o tamanho da tela ou das letras: refaz as páginas
  const observador = new ResizeObserver(() => medir());
  observador.observe(texto);
  new MutationObserver(() => requestAnimationFrame(medir)).observe(leitor, {
    attributes: true,
    attributeFilter: ['style', 'class'],
  });
  new MutationObserver(() => requestAnimationFrame(medir)).observe(document.documentElement, {
    attributes: true,
  });

  return {
    ligar() {
      ativo = true;
      document.body.classList.add('leitura-paginada');
      document.body.classList.remove('leitura-sem-ferramentas');
      pagina = 0;
      agendarOcultar();
      requestAnimationFrame(medir);
    },
    desligar() {
      ativo = false;
      clearTimeout(temporizador);
      clearTimeout(esperaRolagem);
      document.body.classList.remove('leitura-paginada', 'leitura-sem-ferramentas');
      texto.style.columnWidth = '';
      texto.style.columnGap = '';
      texto.scrollLeft = 0;
    },
    /** chamado quando um capítulo novo aparece: vai para a primeira ou a última página */
    aoTrocarCapitulo({ irParaFim = false } = {}) {
      if (!ativo) return;
      requestAnimationFrame(() => {
        medir();
        irPara(irParaFim ? total - 1 : 0);
      });
    },
    get ativo() {
      return ativo;
    },
  };
}
