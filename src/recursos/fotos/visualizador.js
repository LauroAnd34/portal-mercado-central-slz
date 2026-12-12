/**
 * Janela de foto ampliada, usada na página inicial e no livro.
 * dialog nativo: prende o foco e fecha com Esc. Zoom com +, −, roda do mouse
 * e pinça; setas trocam de foto quando há mais de uma.
 *
 * Uso: const ver = criarVisualizador(); ver.abrir(itens, indice)
 *   itens: [{ src, srcset?, alt, titulo, credito (HTML já escapado) }]
 */
import { ativarZoomDeImagem } from '../../nucleo/zoom-de-imagem.js';
import { anunciar } from '../../nucleo/anunciador.js';

let instancia = null;

export function criarVisualizador() {
  if (instancia) return instancia;
  const janela = document.querySelector('[data-visualizador]');
  if (!janela) return null;

  const imagem = janela.querySelector('[data-visualizador-foto]');
  const titulo = janela.querySelector('[data-visualizador-titulo]');
  const credito = janela.querySelector('[data-visualizador-credito]');
  const contador = janela.querySelector('[data-visualizador-contador]');
  const setas = janela.querySelectorAll('[data-foto-anterior], [data-foto-proxima]');
  let itens = [];
  let atual = 0;

  const mostrar = (indice) => {
    atual = (indice + itens.length) % itens.length;
    const item = itens[atual];
    zoom.restaurar();
    if (item.srcset) {
      imagem.srcset = item.srcset;
      imagem.sizes = '100vw';
    } else imagem.removeAttribute('srcset');
    imagem.src = item.src;
    imagem.alt = item.alt ?? '';
    titulo.textContent = item.titulo ?? '';
    credito.innerHTML = item.credito ?? '';
    const varias = itens.length > 1;
    contador.textContent = varias ? `${atual + 1} de ${itens.length}` : '';
    setas.forEach((seta) => (seta.hidden = !varias));
    if (varias) anunciar(`${item.titulo ?? ''}. ${atual + 1} de ${itens.length}.`);
  };
  const trocar = (passo) => {
    if (itens.length < 2 || !janela.open) return;
    mostrar(atual + passo);
  };

  const zoom = ativarZoomDeImagem(janela.querySelector('[data-area-zoom]'), imagem, {
    aoDeslizar: trocar,
  });
  janela.addEventListener('click', (evento) => {
    const acao = evento.target.closest('[data-zoom-foto]')?.dataset.zoomFoto;
    if (acao === 'mais') zoom.aproximar(1.5);
    if (acao === 'menos') zoom.aproximar(1 / 1.5);
    if (acao === 'normal') zoom.restaurar();
    if (evento.target.closest('[data-foto-anterior]')) trocar(-1);
    if (evento.target.closest('[data-foto-proxima]')) trocar(1);
  });
  janela
    .querySelector('[data-fechar-visualizador]')
    .addEventListener('click', () => janela.close());

  instancia = {
    abrir(lista, indice = 0) {
      itens = lista;
      mostrar(indice);
      janela.showModal();
      janela.querySelector('[data-area-zoom]').focus();
    },
  };
  return instancia;
}
