#!/usr/bin/env python3
"""
Último passo das páginas do livro: põe o texto da diagramação, com a fonte e o
espaçamento originais do livro, por cima do fundo já nítido.

Ordem:
  1. gerar-paginas-livro.py livro.pdf      (fundos sem texto + texto em JSON)
  2. melhorar-fundos.py livro.pdf antigo.pdf (fotos nítidas nos fundos)
  3. compor-paginas.py livro.pdf          (este: texto do livro por cima)

O site mostra a imagem da página igual ao livro e, por cima, uma camada de
texto invisível (do JSON) para selecionar, buscar e para leitores de tela.

Uso: python3 ferramentas/compor-paginas.py livro.pdf
"""
import io
import sys

import pymupdf
from PIL import Image

from importlib.machinery import SourceFileLoader

PAGINAS = SourceFileLoader('g', 'ferramentas/gerar-paginas-livro.py').load_module().PAGINAS


def main(origem):
    doc = pymupdf.open(origem)
    for n in PAGINAS:
        caminho = f'publico/livro/paginas/p{n:02d}.webp'
        fundo = Image.open(caminho).convert('RGBA')
        pagina = doc[n - 1]
        # só o texto (sem fotos nem desenhos), com fundo transparente
        pagina.add_redact_annot(pagina.rect)
        pagina.apply_redactions(
            images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
            graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED,
            text=pymupdf.PDF_REDACT_TEXT_NONE,
        )
        e = fundo.width / pagina.rect.width
        pix = pagina.get_pixmap(matrix=pymupdf.Matrix(e, e), alpha=True)
        texto = Image.open(io.BytesIO(pix.tobytes('png'))).resize(fundo.size)
        fundo.alpha_composite(texto)
        fundo.convert('RGB').save(caminho, 'webp', quality=82, method=6)
        print(n)


if __name__ == '__main__':
    main(sys.argv[1])
