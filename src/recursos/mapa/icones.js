import L from 'leaflet';

export function criarIconeDeCategoria(categoria, { selecionado = false, imagem, mercado = false }) {
  const tamanho = mercado ? 66 : selecionado ? 60 : 48;
  const tipo = mercado ? 'mercado' : selecionado ? 'selecionado' : 'normal';
  return L.divIcon({
    className: `marcador marcador--${tipo}`,
    iconSize: [tamanho, tamanho],
    iconAnchor: [tamanho / 2, tamanho + 5],
    popupAnchor: [0, -tamanho],
    html: `<span class="marcador__foto" style="--cor-categoria:${categoria.cor}" aria-hidden="true">
      <img src="${imagem}" alt="" decoding="async">
    </span>`,
  });
}
