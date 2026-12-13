#!/usr/bin/env python3
"""
Extrai o texto de um arquivo do InDesign (.indd) sem precisar do InDesign.

O .indd é um banco de dados binário da Adobe, sem documentação pública. Pela
análise do arquivo do livro, o texto das caixas fica em trechos assim:
    [2 bytes de cabeçalho][texto em cp1252]
onde o cabeçalho guarda o tamanho: byte1 | (byte2 & 0x3F) << 8, e byte2 tem o
bit 0x40 ligado (texto de 1 byte por letra). Um parágrafo longo é quebrado em
vários trechos, às vezes espalhados por páginas diferentes do banco (4 KB).

O que este script faz: acha todos esses trechos, junta os que estão colados,
descarta lixo binário e metadados (XMP) e grava o texto em ordem de arquivo.
Limitações: não sabe em que página do livro cada texto está, nem a ordem
exata entre histórias; imagens ficam vinculadas (fora do .indd).

Uso: python3 ferramentas/extrair-texto-indd.py "Livro.indd" saida.txt
"""
import re
import sys


def trechos(dados):
    i, fim_ultimo = 4, 0
    while i < len(dados) - 2:
        marca = dados[i + 1]
        if marca & 0xC0 == 0x40:
            n = dados[i] | ((marca & 0x3F) << 8)
            corpo = dados[i + 2 : i + 2 + n]
            if n >= 3 and len(corpo) == n and 0 not in corpo:
                ruins = sum(1 for b in corpo if b < 32 and b not in (9, 10, 13))
                texto = corpo.decode('cp1252', errors='replace')
                if ruins <= max(1, n // 50) and sum(c.isalpha() for c in texto) >= n * 0.5:
                    if i >= fim_ultimo:
                        yield i, texto
                        fim_ultimo = i + 2 + n
                        i = fim_ultimo
                        continue
        i += 1


def parece_texto(t):
    if len(t) < 40 or '<' in t or '="' in t or 'xmp' in t:
        return False
    letras = [c for c in t.lower() if c.isalpha()]
    vogais = sum(c in 'aeiouáéíóúâêôãõà' for c in letras) / max(1, len(letras))
    return t.count(' ') / len(t) > 0.1 and 0.33 < vogais < 0.6


def main(origem, destino):
    dados = open(origem, 'rb').read()
    blocos, atual, fim = [], None, 0
    for pos, texto in trechos(dados):
        if atual is not None and pos - fim <= 24:
            atual += texto
        else:
            if atual:
                blocos.append(atual)
            atual = texto
        fim = pos + 2 + len(texto)
    blocos.append(atual or '')
    vistos, saida = set(), []
    for b in blocos:
        chave = re.sub(r'\W', '', b.lower())[:80]
        if parece_texto(b) and chave not in vistos and 'gerada por IA' not in b:
            vistos.add(chave)
            saida.append(b.replace('\r', '\n').strip())
    open(destino, 'w', encoding='utf-8').write('\n\n----\n\n'.join(saida))
    print(f'{len(saida)} blocos de texto gravados em {destino}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
