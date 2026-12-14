/**
 * Fotos do livro: tocar numa figura do capítulo abre a foto ampliada
 * (com as outras fotos do capítulo nas setas), e "Folhear as páginas"
 * mostra as páginas diagramadas do livro, uma a uma, com zoom.
 */
import { criarVisualizador } from '../fotos/visualizador.js';
import { escaparHtml } from '../../nucleo/dom.js';
import { criarFolheador, PAGINAS as PAGINAS_DO_LIVRO } from './folheador-3d.js';
import { urlDoFundo } from './paginas-vivas.js';

const PAGINAS = PAGINAS_DO_LIVRO;

/** Página do livro impresso em que cada capítulo começa. */
const PAGINA_DO_CAPITULO = {
  capa: 1,
  prefacio: 4,
  sumario: 6,
  apresentacao: 8,
  prefeitura: 10,
  semispe: 12,
  'linha-do-tempo': 14,
  'da-praca-do-acougue-a-praca-do-mercado': 17,
  'mercado-central': 26,
  'a-transicao-mercado-da-cidade': 54,
  'vida-no-mercado': 66,
  'proposta-do-mercado-novo': 56,
};

export function iniciarFotosDoLivro() {
  const visualizador = criarVisualizador();
  const folheador = criarFolheador();
  if (!visualizador) return;

  document.addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-ampliar-figura]');
    if (botao) {
      const figuras = [...botao.closest('[data-texto-capitulo]').querySelectorAll('.figura-livro')];
      const itens = figuras.map((figura) => {
        const img = figura.querySelector('img');
        const legenda = figura.querySelector('figcaption')?.textContent ?? '';
        return {
          src: img.currentSrc || img.src,
          alt: img.alt,
          titulo: legenda || img.alt,
          credito: legenda ? escaparHtml(img.alt) : '',
        };
      });
      visualizador.abrir(itens, figuras.indexOf(botao.closest('.figura-livro')));
      return;
    }
    if (evento.target.closest('[data-folhear-livro]')) {
      folheador?.abrir(0);
      return;
    }
    // página diagramada dentro do capítulo: abre a página ampliada, com zoom
    // (as setas passam pelas outras páginas e fotos do capítulo)
    const pagina = evento.target.closest('[data-abrir-pagina]');
    if (pagina && !evento.target.closest('a')) {
      const capitulo = pagina.closest('[data-texto-capitulo]');
      const itens = [...capitulo.querySelectorAll('[data-abrir-pagina]')].map((el) => {
        const n = Number(el.dataset.abrirPagina);
        const nome = n === 1 ? 'Capa do livro' : `Página ${n} do livro`;
        return { src: urlDoFundo(n), alt: nome, titulo: nome, credito: '' };
      });
      const todas = [...capitulo.querySelectorAll('[data-abrir-pagina]')];
      visualizador.abrir(itens, todas.indexOf(pagina));
      return;
    }
    // botão do leitor: ver o capítulo atual como no livro impresso
    if (evento.target.closest('[data-ver-impresso]')) {
      const id = document.querySelector('[data-texto-capitulo] .leitor__titulo-capitulo')?.id;
      const n = PAGINA_DO_CAPITULO[id?.replace(/^cap-/, '')] ?? 1;
      folheador?.abrir(PAGINAS.indexOf(n));
    }
  });
}
