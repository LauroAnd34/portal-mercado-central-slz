/**
 * Fotos do livro: tocar numa figura do capítulo abre a foto ampliada
 * (com as outras fotos do capítulo nas setas), e "Folhear as páginas"
 * mostra as páginas diagramadas do livro, uma a uma, com zoom.
 */
import { criarVisualizador } from '../fotos/visualizador.js';
import { escaparHtml } from '../../nucleo/dom.js';
import { criarFolheador, PAGINAS as PAGINAS_DO_LIVRO } from './folheador-3d.js';

const PAGINAS = PAGINAS_DO_LIVRO;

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
    if (evento.target.closest('[data-folheador-ampliar]')) {
      visualizador.abrir(
        PAGINAS.map((n) => ({
          src: `./livro/paginas/p${String(n).padStart(2, '0')}.webp`,
          alt: `Página ${n} do livro Mercado Central`,
          titulo: n === 1 ? 'Capa' : `Página ${n}`,
          credito: 'Livro Mercado Central, 1ª edição, 2026. Versão em diagramação.',
        })),
        Math.max(0, PAGINAS.indexOf(folheador?.paginaAtual())),
      );
    }
  });
}
