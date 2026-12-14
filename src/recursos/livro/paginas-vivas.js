/**
 * "Páginas vivas": a imagem da página exatamente como foi diagramada (com a
 * fonte do livro) e, por cima, o texto de verdade numa camada invisível, na
 * mesma posição: dá para selecionar, buscar e o leitor de tela lê. No sumário,
 * cada linha é um link para o capítulo. Gerado por ferramentas/gerar-paginas-livro.py,
 * melhorar-fundos.py e compor-paginas.py.
 */
import paginas from '../../dados/paginas-do-livro.json';
import { escaparHtml } from '../../nucleo/dom.js';

export const urlDoFundo = (n) => `./livro/paginas/p${String(n).padStart(2, '0')}.webp`;

const classeDaFonte = { u: 'pv-u', ui: 'pv-ui', ub: 'pv-ub', z: 'pv-z' };

/** Liga as linhas do sumário aos capítulos do leitor (quando houver). */
const normalizar = (t) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Só as linhas do sumário viram links para os capítulos. */
const PAGINA_DO_SUMARIO = 7;
const VAZIAS = new Set(['a', 'o', 'as', 'os', 'da', 'do', 'de', 'das', 'dos', 'e']);

function linhaHtml(linha, capitulos) {
  const estilo = `left:${linha.x}%;top:${linha.y}%;width:${linha.w}%;line-height:${linha.h}cqw`;
  let conteudo = linha.p
    .map((p) => {
      const texto = escaparHtml(p.t);
      const palavras = linha.j
        ? texto
            .trim()
            .split(/\s+/)
            .map((w) => `<span>${w}</span>`)
            .join(' ')
        : texto;
      return `<span class="${classeDaFonte[p.f] ?? 'pv-u'}" style="font-size:${p.s}cqw;color:${p.c}">${palavras}</span>`;
    })
    .join('');
  const alvo = capitulos?.find((c) => {
    const t = normalizar(linha.p.map((p) => p.t).join(''));
    const n = normalizar(c.titulo);
    if (t.length <= 4) return false;
    if (t === n || t.startsWith(n) || n.startsWith(t)) return true;
    // o sumário do arquivo às vezes escreve o título de outro jeito
    // ("Merca do da cidade", "Da praça açougue a Praça do Mercado")
    const junto = (s) => s.replace(/ /g, '');
    if (junto(t).startsWith(junto(n))) return true;
    const palavras = (s) => s.split(' ').filter((p) => !VAZIAS.has(p));
    const daLinha = new Set(palavras(t));
    const doTitulo = palavras(n);
    return doTitulo.length > 1 && doTitulo.every((p) => daLinha.has(p));
  });
  if (alvo)
    conteudo = `<a href="#cap-${alvo.id}" data-ir-capitulo="${alvo.id}" class="pv-link">${conteudo}</a>`;
  return `<span class="pv-linha${linha.j ? ' pv-j' : ''}${linha.z ? ' pv-zl' : ''}" style="${estilo}">${conteudo}</span>`;
}

/** HTML de uma página (n = número da página no livro). */
export function htmlDaPagina(n, { capitulos, carregamento = 'lazy', texto = true } = {}) {
  const dados = paginas[n];
  if (!dados) return '';
  const rotulo = n === 1 ? 'Capa do livro' : `Página ${n} do livro`;
  return `<div class="pagina-viva" data-pagina-viva="${n}" role="group" aria-label="${rotulo}">
    <img class="pagina-viva__fundo" src="${urlDoFundo(n)}" alt="${escaparHtml(dados.arte)}" loading="${carregamento}" decoding="async" draggable="false" />
    ${texto ? `<div class="pagina-viva__texto">${dados.linhas.map((l) => linhaHtml(l, n === PAGINA_DO_SUMARIO ? capitulos : null)).join('')}</div>` : ''}
  </div>`;
}

/** Texto corrido da página (para busca e leitura em voz alta). */
export function textoDaPagina(n) {
  const dados = paginas[n];
  if (!dados) return '';
  return [dados.arte, ...dados.linhas.map((l) => l.p.map((p) => p.t).join(''))]
    .filter(Boolean)
    .join(' ')
    .replace(/(\w)- (\w)/g, '$1$2');
}
