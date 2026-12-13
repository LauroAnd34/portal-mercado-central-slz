/**
 * Fonte de dados do livro. Hoje lê os arquivos Markdown de `conteudo/livro`
 * (empacotados pelo Vite). Para trocar o livro, basta substituir esses
 * arquivos — o restante do site não muda.
 */
import { marked } from 'marked';
import metadados from '../../../conteudo/livro/livro.json';
import { montarCapitulos } from './analisador-de-capitulos.js';
import { escaparHtml } from '../../nucleo/dom.js';
import { htmlDaPagina } from './paginas-vivas.js';

const arquivosMarkdown = import.meta.glob('../../../conteudo/livro/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const imagens = import.meta.glob('../../../conteudo/livro/*.{svg,png,jpg,jpeg,webp}', {
  query: '?url',
  import: 'default',
  eager: true,
});
const urlDaImagem = (nome) =>
  Object.entries(imagens).find(([caminho]) => caminho.endsWith(`/${nome}`))?.[1] ?? nome;

/** Renderizador: imagens viram <figure> com legenda; tocar amplia a foto. */
const renderizador = new marked.Renderer();
renderizador.image = ({ href, text, title }) => `
  <figure class="figura-livro">
    <button type="button" class="figura-livro__ampliar" data-ampliar-figura aria-haspopup="dialog">
      <img src="${urlDaImagem(href)}" alt="${escaparHtml(text)}" loading="lazy" decoding="async" />
      <span class="figura-livro__lupa" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
      </span>
      <span class="somente-leitor">Ampliar foto</span>
    </button>
    ${title ? `<figcaption>${escaparHtml(title)}</figcaption>` : ''}
  </figure>`;
marked.use({ renderer: renderizador, gfm: true });

const capitulos = montarCapitulos(arquivosMarkdown);

export const repositorioDoLivro = {
  metadados,
  listarCapitulos: () => capitulos,
  obterCapitulo: (id) => capitulos.find((c) => c.id === id) ?? capitulos[0],
  /** HTML do capítulo (marked já escapa o texto do Markdown). */
  /** HTML do capítulo; {{pagina:N}} vira a página diagramada do livro. */
  renderizarCapitulo: (capitulo) =>
    marked.parse(
      capitulo.markdown.replace(
        /^\{\{pagina:(\d+)\}\}$/gm,
        (_, n) =>
          `<div class="figura-pagina" data-abrir-pagina="${n}">${htmlDaPagina(Number(n), { capitulos }).replace(/\n\s*/g, '')}</div>`,
      ),
    ),
};
