import { iniciarPaginaComum } from './comum.js';
import '../estilos/paginas/tour.css';

iniciarPaginaComum();
const painel = document.querySelector('[data-tour-painel]');
import('../recursos/modelo3d/cena-do-tour.js')
  .then(({ iniciarCenaDoTour }) => iniciarCenaDoTour(painel))
  .catch((erro) => {
    console.error(erro);
    painel.querySelector('[data-tour="pt"]').textContent =
      'Não foi possível abrir a cena. Recarregue a página para tentar novamente.';
    painel.querySelector('[data-tour="pb"]').hidden = true;
  });

/* Tela cheia: usa a do navegador quando existe; senão (iPhone), só o visual. */
const botaoTelaCheia = painel.querySelector('[data-tour-tela-cheia]');
const conteudo = painel.querySelector('.tour__conteudo');
const aplicarTelaCheia = (ligada) => {
  painel.classList.toggle('tour--tela-cheia', ligada);
  document.body.classList.toggle('tour-em-tela-cheia', ligada);
  botaoTelaCheia.setAttribute('aria-pressed', String(ligada));
  botaoTelaCheia.setAttribute(
    'aria-label',
    ligada ? 'Sair da tela cheia' : 'Ver o tour em tela cheia',
  );
};
botaoTelaCheia?.addEventListener('click', async () => {
  const ligada = painel.classList.contains('tour--tela-cheia');
  if (ligada) {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    aplicarTelaCheia(false);
  } else {
    aplicarTelaCheia(true);
    await conteudo.requestFullscreen?.().catch(() => {});
  }
  painel.querySelector('[data-tour="c"]')?.focus();
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && painel.classList.contains('tour--tela-cheia'))
    aplicarTelaCheia(false);
});
document.addEventListener('keydown', (evento) => {
  if (
    evento.key === 'Escape' &&
    painel.classList.contains('tour--tela-cheia') &&
    !document.fullscreenElement
  )
    aplicarTelaCheia(false);
});
