#!/usr/bin/env python3
"""
Transforma cada página do PDF da diagramação numa "página viva" para o site:
  - um fundo (imagem) com toda a arte da página, mas SEM o texto corrido;
  - o texto em JSON, com posição, tamanho, cor e fonte de cada linha.
No site, o texto é desenhado por cima do fundo com a mesma fonte (Urbanist),
então a página fica igual à do livro e o texto continua sendo texto: dá para
selecionar, buscar, ampliar sem borrar e ser lido por leitor de tela.
Os títulos em letra cursiva (Zapfino, fonte paga) ficam no fundo, como na
arte, e ganham uma camada de texto transparente por cima.

Uso: python3 ferramentas/gerar-paginas-livro.py livro.pdf
Saída: publico/livro/paginas/pNN.webp e src/dados/paginas-do-livro.json
"""
import io
import json
import sys

import pymupdf
from PIL import Image

PAGINAS = range(1, 82)  # 82 a 89 estão em branco
LADO_PX = 1600
SEM_JUSTIFICAR = {7}  # sumário: linhas curtas, alinhadas à esquerda

# a fonte Zapfino tem ligaduras que o PDF guarda com códigos trocados
CORRECOES = {
    'Ʋa ǖraça ̫ o ƨçougue à': 'Da Praça do Açougue à',
    'ǖraça do ǌerca̫ o': 'Praça do Mercado',
    'das ǖedras': 'das Pedras',
    'Novo ǌercado  Central': 'Novo Mercado Central',
    'ǌercado Centra͑': 'Mercado Central',
}
# textos que estão desenhados como imagem (sem camada de texto) no PDF
TEXTO_DA_ARTE = {1: 'Mercado Central. São Luís, Maranhão.'}


def cor(c):
    return f'#{c:06x}'


def fonte(nome):
    if 'Zapfino' in nome:
        return 'z'
    if 'Italic' in nome:
        return 'ui'
    if 'Bold' in nome or 'SemiBold' in nome:
        return 'ub'
    return 'u'


def main(origem):
    doc = pymupdf.open(origem)
    saida = {}
    for n in PAGINAS:
        pagina = doc[n - 1]
        L = pagina.rect.width
        A = pagina.rect.height
        linhas = []
        apagar = []
        for bloco in pagina.get_text('dict')['blocks']:
            if 'lines' not in bloco:
                continue
            larguras = [l['bbox'][2] - l['bbox'][0] for l in bloco['lines']]
            maior = max(larguras) if larguras else 0
            for i, linha in enumerate(bloco['lines']):
                trechos = []
                for s in linha['spans']:
                    t = s['text'].replace('\t', ' ')
                    if not t.strip() and not trechos:
                        continue
                    f = fonte(s['font'])
                    trechos.append({'t': t, 'f': f, 'c': cor(s['color']), 's': round(s['size'] / L * 100, 3)})
                    if f != 'z':
                        apagar.append(pymupdf.Rect(s['bbox']))
                if not trechos or not ''.join(x['t'] for x in trechos).strip():
                    continue
                texto = ''.join(x['t'] for x in trechos).rstrip()
                if trechos[0]['f'] == 'z':
                    texto = CORRECOES.get(texto.strip(), texto)
                    trechos = [{**trechos[0], 't': texto.strip()}]
                x0, y0, x1, y1 = linha['bbox']
                ultima = i == len(bloco['lines']) - 1
                justificar = (
                    not ultima
                    and maior > 0
                    and (x1 - x0) >= maior * 0.96
                    and len(texto) > 25
                    and n not in SEM_JUSTIFICAR
                )
                linhas.append(
                    {
                        'x': round(x0 / L * 100, 3),
                        'y': round(y0 / A * 100, 3),
                        'w': round((x1 - x0) / L * 100, 3),
                        'h': round((y1 - y0) / A * 100, 3),
                        'j': justificar,
                        'z': trechos[0]['f'] == 'z',
                        'p': trechos,
                    }
                )
        # tira o texto do fundo (mantém fotos, desenhos e os títulos cursivos)
        for r in apagar:
            pagina.add_redact_annot(r)
        pagina.apply_redactions(images=0, graphics=0)
        escala = LADO_PX / L
        pix = pagina.get_pixmap(matrix=pymupdf.Matrix(escala, escala), colorspace=pymupdf.csRGB)
        Image.open(io.BytesIO(pix.tobytes('png'))).save(
            f'publico/livro/paginas/p{n:02d}.webp', 'webp', quality=78, method=6
        )
        saida[n] = {'linhas': linhas, 'arte': TEXTO_DA_ARTE.get(n, '')}
        print(n, len(linhas), 'linhas')
    with open('src/dados/paginas-do-livro.json', 'w', encoding='utf-8') as arq:
        json.dump(saida, arq, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])
