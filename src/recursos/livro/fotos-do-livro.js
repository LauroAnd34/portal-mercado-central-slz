/**
 * Fotos do livro: tocar numa figura do capítulo abre a foto ampliada
 * (com as outras fotos do capítulo nas setas), e "Folhear as páginas"
 * mostra as páginas diagramadas do livro, uma a uma, com zoom.
 */
import { criarVisualizador } from '../fotos/visualizador.js';
import { escaparHtml } from '../../nucleo/dom.js';

// páginas exportadas da diagramação (publico/livro/paginas). As páginas de
// rascunho (modelos com texto provisório) ficam de fora até a versão final.
const PAGINAS = [1, 3, 8, 9, 10, 12, ...Array.from({ length: 68 }, (_, i) => i + 14)];

export function iniciarFotosDoLivro() {
  const visualizador = criarVisualizador();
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
      visualizador.abrir(
        PAGINAS.map((n) => ({
          src: `./livro/paginas/p${String(n).padStart(2, '0')}.webp`,
          alt: `Página ${n} do livro Mercado Central`,
          titulo: n === 1 ? 'Capa' : `Página ${n}`,
          credito: 'Livro Mercado Central, 1ª edição, 2026. Versão em diagramação.',
        })),
        0,
      );
    }
  });
}
