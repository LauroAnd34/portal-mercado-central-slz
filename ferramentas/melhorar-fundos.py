#!/usr/bin/env python3
"""
Melhora a nitidez dos fundos das páginas do livro.

O PDF exportado do .indd pelo Adobe Express traz parte das fotos em baixa
resolução, porque as imagens originais ficam no computador de quem diagramou
(o .indd só guarda uma prévia). O PDF antigo da diagramação tem muitas dessas
mesmas fotos em alta resolução. Este script procura cada foto de baixa
resolução de uma página nova dentro das páginas do PDF antigo (pontos SIFT +
homografia) e, quando acha, cola a versão nítida por cima, só onde as duas
imagens coincidem.

Uso: python3 ferramentas/melhorar-fundos.py livro-novo.pdf livro-antigo.pdf
Altera: publico/livro/paginas/pNN.webp (gerados antes por gerar-paginas-livro.py)
"""
import sys

import cv2
import numpy as np
import pymupdf
from PIL import Image

LADO = 1600
DPI_MINIMO = 150  # abaixo disso a foto aparece borrada no fundo de 1600 px
ESCALA_BUSCA = 0.5  # procura em 800 px para ser rápido


def render(pagina, lado=LADO):
    e = lado / pagina.rect.width
    pix = pagina.get_pixmap(matrix=pymupdf.Matrix(e, e), colorspace=pymupdf.csRGB)
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3).copy()


def regioes_borradas(pagina):
    caixas = []
    for info in pagina.get_image_info():
        x0, y0, x1, y1 = info['bbox']
        larg = x1 - x0
        if larg <= 0:
            continue
        dpi = info['width'] / larg * 72
        vis = pymupdf.Rect(info['bbox']) & pagina.rect
        if vis.is_empty or vis.width < 40 or vis.height < 40:
            continue
        if dpi < DPI_MINIMO:
            caixas.append(vis)
    return caixas


def main(novo, antigo):
    dn = pymupdf.open(novo)
    da = pymupdf.open(antigo)
    sift = cv2.SIFT_create(nfeatures=4000)
    print('lendo o PDF antigo…')
    antigas = []
    for p in da:
        # sem o texto antigo, para não colar letras que não existem na página nova
        p.add_redact_annot(p.rect)
        p.apply_redactions(images=0, graphics=0, text=0)
        img = render(p)
        peq = cv2.resize(cv2.cvtColor(img, cv2.COLOR_RGB2GRAY), None, fx=ESCALA_BUSCA, fy=ESCALA_BUSCA)
        kp, des = sift.detectAndCompute(peq, None)
        antigas.append((img, kp, des))
    casador = cv2.BFMatcher()
    for n in range(1, len(dn) + 1):
        caminho = f'publico/livro/paginas/p{n:02d}.webp'
        try:
            fundo = np.array(Image.open(caminho).convert('RGB'))
        except FileNotFoundError:
            continue
        pagina = dn[n - 1]
        caixas = regioes_borradas(pagina)
        if not caixas:
            continue
        e = LADO / pagina.rect.width
        # títulos em letra cursiva ficam no fundo: não podem ser cobertos
        protegido = np.zeros(fundo.shape[:2], np.uint8)
        for bloco in pagina.get_text('dict')['blocks']:
            for linha in bloco.get('lines', []):
                for s in linha['spans']:
                    if 'Zapfino' in s['font'] and s['text'].strip():
                        x0, y0, x1, y1 = (int(v * e) for v in s['bbox'])
                        protegido[max(0, y0 - 12) : y1 + 12, max(0, x0 - 12) : x1 + 12] = 255
        cinza = cv2.resize(cv2.cvtColor(fundo, cv2.COLOR_RGB2GRAY), None, fx=ESCALA_BUSCA, fy=ESCALA_BUSCA)
        trocou = 0
        for caixa in caixas:
            x0, y0, x1, y1 = (int(v * e * ESCALA_BUSCA) for v in caixa)
            mascara_busca = np.zeros_like(cinza)
            mascara_busca[y0:y1, x0:x1] = 255
            kp, des = sift.detectAndCompute(cinza, mascara_busca)
            if des is None or len(kp) < 20:
                continue
            melhor = None
            for j, (img_a, kp_a, des_a) in enumerate(antigas):
                if des_a is None or len(kp_a) < 20:
                    continue
                pares = casador.knnMatch(des, des_a, k=2)
                bons = [m for m, *r in pares if r and m.distance < 0.7 * r[0].distance]
                if len(bons) < 25:
                    continue
                src = np.float32([kp_a[m.trainIdx].pt for m in bons]) / ESCALA_BUSCA
                dst = np.float32([kp[m.queryIdx].pt for m in bons]) / ESCALA_BUSCA
                H, ok = cv2.findHomography(src, dst, cv2.RANSAC, 6.0)
                if H is None:
                    continue
                inl = int(ok.sum())
                if inl >= 25 and (melhor is None or inl > melhor[0]):
                    melhor = (inl, j, H)
            if not melhor:
                continue
            inl, j, H = melhor
            img_a = antigas[j][0]
            quente = cv2.warpPerspective(img_a, H, (fundo.shape[1], fundo.shape[0]), flags=cv2.INTER_CUBIC)
            valido = cv2.warpPerspective(
                np.full(img_a.shape[:2], 255, np.uint8), H, (fundo.shape[1], fundo.shape[0])
            )
            # só onde o conteúdo bate (fora disso pode ter moldura, texto ou outra arte)
            a = cv2.GaussianBlur(fundo.astype(np.float32), (0, 0), 3)
            b = cv2.GaussianBlur(quente.astype(np.float32), (0, 0), 3)
            dif = np.abs(a - b).mean(axis=2)
            mascara = ((dif < 24) & (valido > 250) & (protegido == 0)).astype(np.uint8) * 255
            regiao = np.zeros_like(mascara)
            X0, Y0, X1, Y1 = (int(v * e) for v in caixa)
            regiao[Y0:Y1, X0:X1] = 255
            mascara &= regiao
            mascara = cv2.morphologyEx(mascara, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
            mascara = cv2.erode(mascara, np.ones((3, 3), np.uint8))
            suave = cv2.GaussianBlur(mascara, (0, 0), 1.5).astype(np.float32)[..., None] / 255
            fundo = (fundo * (1 - suave) + quente * suave).astype(np.uint8)
            trocou += 1
            print(f'p{n:02d}: foto nítida da página antiga {j + 1} ({inl} pontos, {int(mascara.mean() / 2.55)}% da página)')
        if trocou:
            Image.fromarray(fundo).save(caminho, 'webp', quality=78, method=6)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
