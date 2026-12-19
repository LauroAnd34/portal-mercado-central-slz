/**
 * Lista acessível dos pontos turísticos (alternativa completa ao mapa):
 * filtros por categoria, busca por nome, ordenação por distância e painel de
 * detalhes com rota passo a passo.
 */
import {
  calcularDistanciaKm,
  estimarTempos,
  formatarDistancia,
  formatarDuracao,
  direcaoCardeal,
  sugerirModo,
  linkComoChegar,
} from './geografia.js';
import { escaparHtml } from '../../nucleo/dom.js';
import { MEIOS, minutosPorDistancia } from './meios-de-transporte.js';

const normalizar = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Enriquece cada ponto com distância e tempos a partir do Mercado.
 * `obterRota(id, modo)` (opcional) devolve a rota real pelas ruas; quando
 * existe, a distância e os tempos passam a ser os do caminho de verdade.
 */
export function prepararPontos(pontos, mercado, categorias, obterRota = () => null) {
  return pontos
    .map((ponto) => {
      const emLinhaReta = calcularDistanciaKm(mercado.coordenadas, ponto.coordenadas);
      const aPe = obterRota(ponto.id, 'a-pe');
      const carro = obterRota(ponto.id, 'carro');
      const estimados = estimarTempos(emLinhaReta);
      const distanciaKm = aPe?.distanciaKm ?? emLinhaReta;
      return {
        ...ponto,
        categoriaInfo: categorias[ponto.categoria],
        distanciaKm,
        pelasRuas: Boolean(aPe),
        distanciaCarroKm: carro?.distanciaKm ?? emLinhaReta * 1.3,
        tempos: {
          aPeMinutos: aPe ? minutosPorDistancia('a-pe', aPe.distanciaKm) : estimados.aPeMinutos,
          carroMinutos: carro
            ? minutosPorDistancia('carro', carro.distanciaKm)
            : estimados.carroMinutos,
        },
        modoSugerido: sugerirModo(distanciaKm),
        direcao: direcaoCardeal(mercado.coordenadas, ponto.coordenadas),
      };
    })
    .sort((a, b) => a.distanciaKm - b.distanciaKm);
}

/** Filtra por categorias ativas e termo de busca. */
export function filtrarPontos(pontos, { categoriasAtivas, termo = '' }) {
  const alvo = normalizar(termo.trim());
  return pontos.filter(
    (p) =>
      categoriasAtivas.has(p.categoria) &&
      (!alvo || normalizar(`${p.nome} ${p.endereco} ${p.descricao}`).includes(alvo)),
  );
}

export function textoDeResumo(ponto) {
  if (!ponto.tempos) return ponto.endereco ?? ''; // o próprio Mercado, como destino
  const modo =
    ponto.modoSugerido === 'a-pe'
      ? `cerca de ${formatarDuracao(ponto.tempos.aPeMinutos)} a pé`
      : `cerca de ${formatarDuracao(ponto.tempos.carroMinutos)} de carro`;
  const pelas = ponto.pelasRuas ? ' pelas ruas' : '';
  return `${formatarDistancia(ponto.distanciaKm)}${pelas} a ${ponto.direcao} do Mercado, ${modo}`;
}

/** HTML de um item da lista. */
export function renderizarItem(ponto, selecionado, imagem) {
  return `
    <li class="ponto ${selecionado ? 'ponto--selecionado' : ''}" style="--cor-categoria:${ponto.categoriaInfo.cor}">
      <button type="button" class="ponto__botao" data-ponto="${ponto.id}" aria-pressed="${selecionado}">
        ${imagem ? `<img class="ponto__postal" src="${imagem}" alt="" loading="lazy">` : '<span class="ponto__marca" aria-hidden="true"></span>'}
        <span class="ponto__textos">
          <span class="ponto__nome">${escaparHtml(ponto.nome)}</span>
          <span class="ponto__categoria">${escaparHtml(ponto.categoriaInfo.nome)}</span>
          <span class="ponto__distancia">${escaparHtml(textoDeResumo(ponto))}</span>
          ${
            ponto.distanciaDeMimKm !== undefined
              ? `<span class="ponto__de-mim">${formatarDistancia(ponto.distanciaDeMimKm)} de você</span>`
              : ''
          }
        </span>
      </button>
    </li>`;
}

/** HTML do painel de detalhes: o lugar e o "Como chegar" (origem + meio de transporte). */
export function renderizarDetalhes(ponto, mercado, foto = null, deMim = null, comoChegar = {}) {
  const { origem = 'mercado', meio = 'a-pe', tempos = {}, destinoEhMercado = false } = comoChegar;
  const figura = renderizarFoto(foto);
  const distancias = [
    deMim ? `<strong>${formatarDistancia(deMim.distanciaKm)} de você</strong> (em linha reta)` : '',
    destinoEhMercado
      ? escaparHtml(ponto.endereco)
      : `${formatarDistancia(ponto.distanciaKm)} do Mercado`,
  ]
    .filter(Boolean)
    .join(' · ');
  const origens = deMim
    ? destinoEhMercado
      ? ''
      : `<div class="segmentos segmentos--origem" role="group" aria-label="Saindo de">
        <button type="button" class="segmento" data-origem="mim" aria-pressed="${origem === 'mim'}">De onde estou</button>
        <button type="button" class="segmento" data-origem="mercado" aria-pressed="${origem === 'mercado'}">Do Mercado</button>
      </div>`
    : `<button type="button" class="botao botao--contorno botao--pequeno como-chegar__localizar" data-usar-localizacao>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.5" fill="currentColor"/><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        Saindo de onde estou
      </button>`;
  const meios = MEIOS.map(
    (m) => `<button type="button" class="meio" data-meio="${m.id}" aria-pressed="${m.id === meio}">
        <span class="meio__icone" aria-hidden="true">${m.icone}</span>
        <span class="meio__nome">${m.nome}</span>
        <span class="meio__tempo" data-tempo-meio="${m.id}">${tempos[m.id] ? formatarDuracao(tempos[m.id]) : m.servico ? '…' : 'App'}</span>
      </button>`,
  ).join('');
  const meioAtual = MEIOS.find((m) => m.id === meio) ?? MEIOS[0];
  const linkGoogle = linkComoChegar(
    origem === 'mim' && deMim ? deMim.coordenadas : mercado.coordenadas,
    ponto.coordenadas,
    meioAtual.google,
  );
  return `
    <div class="detalhes__cabecalho" style="--cor-categoria:${ponto.categoriaInfo.cor}">
      <span class="detalhes__categoria">${escaparHtml(ponto.categoriaInfo.nome)}</span>
      <h3 id="detalhes-titulo" tabindex="-1">${escaparHtml(ponto.nome)}</h3>
      <p class="detalhes__endereco">${distancias}</p>
    </div>
    <section class="como-chegar" aria-labelledby="como-chegar-titulo">
      <h4 id="como-chegar-titulo" class="como-chegar__titulo">Como chegar</h4>
      ${origens}
      <div class="meios" role="group" aria-label="Meio de transporte">${meios}</div>
      <div class="detalhes__rota" data-area-rota aria-live="polite"></div>
    </section>
    ${figura}
    <p>${escaparHtml(ponto.descricao)}</p>
    <div class="detalhes__mais">
      <button type="button" class="botao botao--texto botao--pequeno" data-ouvir-ponto>Ouvir</button>
      <button type="button" class="botao botao--texto botao--pequeno" data-copiar-link>Compartilhar</button>
      <a class="botao botao--texto botao--pequeno" data-link-google href="${linkGoogle}" target="_blank" rel="noopener">Abrir no Google Maps<span class="somente-leitor"> (abre em nova aba)</span></a>
    </div>`;
}

/** HTML da rota: resumo + passo a passo recolhido. */
export function renderizarRota(rota, meio, { deMim = false } = {}) {
  const nome = (MEIOS.find((m) => m.id === meio)?.nome ?? 'A pé').toLowerCase();
  const aviso = rota.aproximada
    ? '<p class="detalhes__aviso">Sem conexão com o serviço de rotas: o mapa mostra a direção em linha reta e o tempo é estimado.</p>'
    : '';
  const passos = rota.passos?.length
    ? `<details class="detalhes__passo-a-passo"><summary>Ver o caminho passo a passo</summary><ol class="passos">${rota.passos
        .map(
          (p) =>
            `<li>${escaparHtml(p.texto)}${p.distanciaM ? ` <span class="passos__distancia">(${formatarDistancia(p.distanciaM / 1000)})</span>` : ''}</li>`,
        )
        .join('')}</ol></details>`
    : '';
  return `
    <p class="detalhes__resumo-rota"><strong>${formatarDuracao(rota.minutos)}</strong> ${nome} · ${formatarDistancia(rota.distanciaKm)} ${deMim ? 'saindo de onde você está' : 'saindo do Mercado'}</p>
    ${aviso}${passos}`;
}

/**
 * Mini mapa do roteiro: um desenho simples com a saída (o Mercado) e as
 * paradas numeradas, na mesma posição relativa que têm no mapa.
 */
export function desenharMiniRoteiro(origem, paradas, cor) {
  const todos = [origem, ...paradas.map((p) => p.coordenadas)];
  const lats = todos.map((c) => c[0]);
  const lngs = todos.map((c) => c[1]);
  const [minLat, maxLat, minLng, maxLng] = [
    Math.min(...lats),
    Math.max(...lats),
    Math.min(...lngs),
    Math.max(...lngs),
  ];
  const L = 280;
  const A = 120;
  const m = 14;
  const escala = Math.min(
    (L - 2 * m) / (maxLng - minLng || 1e-6),
    (A - 2 * m) / (maxLat - minLat || 1e-6),
  );
  const dx = (L - (maxLng - minLng) * escala) / 2;
  const dy = (A - (maxLat - minLat) * escala) / 2;
  const xy = ([lat, lng]) => [
    +(dx + (lng - minLng) * escala).toFixed(1),
    +(A - dy - (lat - minLat) * escala).toFixed(1),
  ];
  const pts = todos.map(xy);
  const linha = pts.map((p) => p.join(',')).join(' ');
  const [ox, oy] = pts[0];
  return `<svg class="roteiro__mini" viewBox="0 0 ${L} ${A}" aria-hidden="true" focusable="false">
    <rect width="${L}" height="${A}" rx="10" class="roteiro__mini-fundo"/>
    <polyline points="${linha}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline points="${linha}" fill="none" stroke="${cor}" stroke-width="3" stroke-dasharray="1 6" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${ox}" cy="${oy}" r="5" fill="#fff" stroke="#144670" stroke-width="2.5"/>
    ${pts
      .slice(1)
      .map(
        ([x, y], i) =>
          `<g><circle cx="${x}" cy="${y}" r="7" fill="${cor}" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">${i + 1}</text></g>`,
      )
      .join('')}
  </svg>`;
}

/** Cartão de um roteiro pronto. */
export function renderizarCartaoRoteiro(roteiro, paradas, distanciaKm, origem) {
  const modo = roteiro.modo === 'a-pe' ? 'A pé' : 'De carro ou ônibus';
  return `
    <li class="roteiro" style="--cor-roteiro:${roteiro.cor}">
      ${origem ? desenharMiniRoteiro(origem, paradas, roteiro.cor) : ''}
      <h3 class="roteiro__nome">${escaparHtml(roteiro.nome)}</h3>
      <p class="roteiro__meta">${modo} · ${paradas.length} paradas · cerca de ${formatarDistancia(distanciaKm)}</p>
      <p>${escaparHtml(roteiro.descricao)}</p>
      <p class="roteiro__duracao">Sugestão: ${escaparHtml(roteiro.duracaoSugerida)}</p>
      <button type="button" class="botao" data-roteiro="${roteiro.id}">Ver roteiro no mapa</button>
    </li>`;
}

/** Painel de detalhes de um roteiro: paradas + passo a passo. */
export function renderizarDetalhesRoteiro(roteiro, paradas, rota) {
  const modo = roteiro.modo === 'a-pe' ? 'a pé' : 'de carro';
  const aviso = rota.aproximada
    ? '<p class="detalhes__aviso">Sem conexão com o serviço de rotas: o mapa mostra as paradas ligadas em linha reta.</p>'
    : '';
  const passos = rota.passos?.length
    ? `<details class="detalhes__passo-a-passo">
        <summary>Ver instruções passo a passo (${rota.passos.length})</summary>
        <ol class="passos">${rota.passos
          .map(
            (p) =>
              `<li class="${p.parada ? 'passos__parada' : ''}">${escaparHtml(p.texto)}${
                p.distanciaM
                  ? ` <span class="passos__distancia">(${formatarDistancia(p.distanciaM / 1000)})</span>`
                  : ''
              }</li>`,
          )
          .join('')}</ol>
      </details>`
    : '';
  return `
    <div class="detalhes__cabecalho" style="--cor-categoria:${roteiro.cor}">
      <span class="detalhes__categoria">Roteiro ${modo}</span>
      <h3 id="detalhes-titulo" tabindex="-1">${escaparHtml(roteiro.nome)}</h3>
      <p class="detalhes__endereco">${formatarDistancia(rota.distanciaKm)} · ${formatarDuracao(rota.minutos)} de deslocamento (sem contar as visitas)</p>
    </div>
    ${aviso}
    <div class="passeio-audio">
      <button type="button" class="botao botao--de-mim" data-passeio-audio aria-pressed="false">Começar passeio em áudio</button>
      <button type="button" class="botao botao--contorno" data-proxima-parada>Ouvir a próxima parada</button>
      <p class="passeio-audio__nota" data-passeio-status>Com a localização ligada, o celular conta a história de cada lugar quando você chegar perto. Use fones de ouvido na rua.</p>
    </div>
    <ol class="paradas">
      <li class="paradas__item paradas__item--inicio"><strong>Mercado Central</strong><span>Ponto de partida</span></li>
      ${paradas
        .map(
          (p, i) =>
            `<li class="paradas__item" style="--atraso:${i + 1}"><button type="button" class="paradas__botao" data-ponto="${p.id}">
            <strong>${escaparHtml(p.nome)}</strong><span>${escaparHtml(p.descricao)}</span></button></li>`,
        )
        .join('')}
    </ol>
    ${passos}`;
}

/** Painel do ônibus: parada do Mercado, linhas e terminal (sem tempo, que depende da linha). */
export function renderizarOnibus(onibus, linkTransporte) {
  return `
    <div class="onibus">
      <p class="detalhes__resumo-rota"><strong>De ônibus</strong></p>
      <p>Os ônibus de São Luís servem para circular pelos bairros da ilha e quase nunca vão direto
        de um ponto turístico a outro. Para saber qual linha pegar e quando ela passa, use o
        aplicativo oficial da cidade, o <strong>${escaparHtml(onibus.app.nome)}</strong>.</p>
      <a class="botao botao--secundario botao--pequeno onibus__app" data-abrir-meu-onibus href="${onibus.app.android}" target="_blank" rel="noopener">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path d="M5 17V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11M5 13h14M7 17v2h2v-2m6 0v2h2v-2M8 9h8M7.5 15h.1m8.4-.1h.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Abrir o ${escaparHtml(onibus.app.nome)}<span class="somente-leitor"> (abre o aplicativo ou a loja)</span>
      </a>
      <p class="onibus__fonte">Também dá para ver o trajeto de ônibus no <a href="${linkTransporte}" target="_blank" rel="noopener">Google Maps<span class="somente-leitor"> (abre em nova aba)</span></a>.</p>
    </div>`;
}

export function renderizarFoto(foto) {
  if (!foto) return '';
  const credito = escaparHtml(foto.autor);
  const fonte = foto.fonte
    ? `<a href="${foto.fonte}" target="_blank" rel="noopener">${credito}</a>`
    : credito;
  const licenca = escaparHtml(foto.licenca);
  return `<figure class="detalhes__foto">
    <div class="postal"><img src="${foto.url}" alt="${escaparHtml(foto.lugar)}"></div>
    <figcaption>${foto.editorial ? 'Arte com IA sobre foto de' : 'Foto de'} ${fonte} · ${foto.link ? `<a href="${foto.link}">${licenca}</a>` : licenca}</figcaption>
  </figure>`;
}
