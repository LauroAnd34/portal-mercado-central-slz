import L from 'leaflet';
import { escaparHtml } from '../../nucleo/dom.js';

/** Nome curto para a etiqueta do mapa (sem o que vem entre parênteses). */
const nomeCurto = (nome) => nome.replace(/\s*\(.*\)\s*$/, '');

export function criarIconeDeCategoria(
  categoria,
  { selecionado = false, imagem, mercado = false, nome = '' },
) {
  const tamanho = mercado ? 66 : selecionado ? 60 : 48;
  const tipo = mercado ? 'mercado' : selecionado ? 'selecionado' : 'normal';
  // o nome é só visual: o leitor de tela já ouve o nome pelo rótulo do marcador
  const etiqueta = nome
    ? `<span class="marcador__nome">${escaparHtml(nomeCurto(nome))}</span>`
    : '';
  return L.divIcon({
    className: `marcador marcador--${tipo}`,
    iconSize: [tamanho, tamanho],
    iconAnchor: [tamanho / 2, tamanho + 5],
    popupAnchor: [0, -tamanho],
    html: `<span class="marcador__foto" style="--cor-categoria:${categoria.cor}" aria-hidden="true">
      <img src="${imagem}" alt="" decoding="async">${etiqueta}
    </span>`,
  });
}
