/**
 * Galeria "A cidade dos azulejos": padrões do Inventário do Patrimônio Azulejar
 * do Maranhão, que abrem ampliadas na janela de foto (visualizador.js).
 */
import { FOTOS, GALERIA_AZULEJOS, urlDaFoto, srcsetDaFoto } from '../../dados/fotos.js';
import { escaparHtml } from '../../nucleo/dom.js';
import { criarVisualizador } from '../fotos/visualizador.js';

const creditoDaFoto = (foto) =>
  foto.fonte
    ? `Foto: ${escaparHtml(foto.autor)}, <a href="${foto.fonte}" target="_blank" rel="noopener">${escaparHtml(foto.licenca)}<span class="somente-leitor"> (abre em nova aba)</span></a>`
    : `Foto: ${escaparHtml(foto.autor)}, ${escaparHtml(foto.licenca)}.`;

export function montarGaleriaDeAzulejos() {
  const lista = document.querySelector('[data-galeria-azulejos]');
  const visualizador = criarVisualizador();
  if (!lista || !visualizador) return;

  const chaves = GALERIA_AZULEJOS.filter((chave) => FOTOS[chave]);
  lista.innerHTML = chaves
    .map((chave) => {
      const foto = FOTOS[chave];
      return `<li>
        <button type="button" class="azulejaria__item" data-chave="${chave}" aria-haspopup="dialog">
          <img src="${urlDaFoto(chave)}" srcset="${srcsetDaFoto(chave)}" sizes="(max-width: 860px) 50vw, 300px" alt="" loading="lazy" decoding="async" width="${foto.largura}" height="${foto.altura}" />
          <span class="azulejaria__nome">${escaparHtml(foto.lugar)}<span class="somente-leitor">: ampliar foto</span></span>
        </button>
      </li>`;
    })
    .join('');

  const itens = chaves.map((chave) => ({
    src: urlDaFoto(chave),
    srcset: srcsetDaFoto(chave),
    alt: FOTOS[chave].lugar,
    titulo: FOTOS[chave].lugar,
    credito: creditoDaFoto(FOTOS[chave]),
  }));

  lista.addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-chave]');
    if (botao) visualizador.abrir(itens, chaves.indexOf(botao.dataset.chave));
  });
  // fotos avulsas (painel do TRE, Mercado de 1940, projeto): abrem sem setas
  document.querySelectorAll('[data-ampliar-painel], [data-ampliar-foto]').forEach((botao) =>
    botao.addEventListener('click', () => {
      const foto = botao.querySelector('img');
      visualizador.abrir([
        {
          src: foto.currentSrc || foto.src,
          alt: foto.alt,
          titulo:
            botao.dataset.titulo ?? 'Painel de azulejos no Fórum Eleitoral de São Luís (TRE-MA)',
          credito: escaparHtml(
            botao.dataset.credito ?? 'Assinatura no painel: “Santos, 09”. Foto: Lauro Andrade.',
          ),
        },
      ]);
    }),
  );
}
