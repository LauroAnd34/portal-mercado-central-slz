import { FOTOS, FOTO_DO_PONTO } from './fotos.js';
import creditos from './creditos-mapa.json';

const imagens = import.meta.glob('../imagens/mapa/*.webp', { eager: true, import: 'default' });

export function miniatura(id) {
  return imagens[`../imagens/mapa/${id}-160.webp`];
}

export function fotoDoMapa(id) {
  const chave = id === 'rua-portugal' ? 'rua-portugal-azulejos' : FOTO_DO_PONTO[id];
  return {
    ...(creditos[id] ?? FOTOS[chave]),
    editorial: id === 'rua-portugal',
    url: imagens[`../imagens/mapa/${id}-960.webp`],
  };
}
