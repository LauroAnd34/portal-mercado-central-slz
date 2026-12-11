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
