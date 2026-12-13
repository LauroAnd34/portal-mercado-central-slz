#!/usr/bin/env bash
# Gera as versões para download do livro a partir dos capítulos em Markdown:
#   - PDF acessível (PDF/UA, com marcação de estrutura) via WeasyPrint
#   - EPUB 3 (o formato mais acessível para leitores de tela e apps de leitura)
#   - TXT simples
# Requisitos: pandoc e weasyprint (pip install weasyprint)
# Uso: npm run gerar-livro
set -euo pipefail
export LC_ALL=C.UTF-8 LANG=C.UTF-8 PYTHONIOENCODING=utf-8
cd "$(dirname "$0")/.."

ORIGEM="conteudo/livro"
DESTINO="publico/livro"
NOME="mercado-central-sao-luis"
TITULO=$(python3 -c "import json;print(json.load(open('$ORIGEM/livro.json'))['titulo'])")
SUBTITULO=$(python3 -c "import json;print(json.load(open('$ORIGEM/livro.json'))['subtitulo'])")
AUTORIA=$(python3 -c "import json;print(json.load(open('$ORIGEM/livro.json'))['autoria'])")
EDICAO=$(python3 -c "import json;print(json.load(open('$ORIGEM/livro.json')).get('edicao',''))")
mkdir -p "$DESTINO"
TMP=$(mktemp -d)
# páginas diagramadas ({{pagina:N}}): nas versões para baixar entram como
# imagem da página inteira (com o texto), gerada a partir do PDF da diagramação
PDF_DIAGRAMACAO="${PDF_DIAGRAMACAO:-conteudo/livro/diagramacao.pdf}"
python3 - "$ORIGEM" "$TMP" "$PDF_DIAGRAMACAO" <<'PY'
import os, re, shutil, sys
origem, tmp, pdf = sys.argv[1:4]
doc = None
if os.path.exists(pdf):
    import pymupdf
    doc = pymupdf.open(pdf)
for nome in sorted(os.listdir(origem)):
    if not re.match(r'\d+.*\.md$', nome):
        continue
    texto = open(os.path.join(origem, nome), encoding='utf-8').read()
    def trocar(m):
        n = int(m.group(1))
        arquivo = f'pagina-{n:02d}.jpg'
        if doc and not os.path.exists(os.path.join(tmp, arquivo)):
            fundo = f'publico/livro/paginas/p{n:02d}.webp'
            if os.path.exists(fundo):
                # fundo nítido do site + só o texto da página do PDF por cima
                import io
                from PIL import Image
                pagina = doc[n - 1]
                pagina.add_redact_annot(pagina.rect)
                pagina.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
                                        graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED,
                                        text=pymupdf.PDF_REDACT_TEXT_NONE)
                base = Image.open(fundo).convert('RGBA')
                e = base.width / pagina.rect.width
                pix = pagina.get_pixmap(matrix=pymupdf.Matrix(e, e), alpha=True)
                base.alpha_composite(Image.open(io.BytesIO(pix.tobytes('png'))).resize(base.size))
                base.convert('RGB').resize((1070, 1070)).save(os.path.join(tmp, arquivo), quality=80)
            else:
                pix = doc[n - 1].get_pixmap(matrix=pymupdf.Matrix(1.3, 1.3), colorspace=pymupdf.csRGB)
                pix.save(os.path.join(tmp, arquivo), jpg_quality=78)
        return f'![Página {n} do livro]({arquivo})' if doc else ''
    texto = re.sub(r'^\{\{pagina:(\d+)\}\}$', trocar, texto, flags=re.M)
    open(os.path.join(tmp, nome), 'w', encoding='utf-8').write(texto)
PY
CAPITULOS=$(ls "$TMP"/[0-9]*.md | sort)

# --- capa em Markdown para EPUB/TXT
printf '%% %s\n%% %s\n\n' "$TITULO: $SUBTITULO" "$AUTORIA" > "$TMP/meta.md"

# --- EPUB
pandoc "$TMP/meta.md" $CAPITULOS \
  --resource-path="$ORIGEM:$TMP" --toc --toc-depth=1 --split-level=1 \
  -M lang=pt-BR -M title="$TITULO" -M subtitle="$SUBTITULO" -M author="$AUTORIA" \
  -o "$DESTINO/$NOME.epub"

# --- TXT
{ echo "$TITULO: $SUBTITULO"; echo "$AUTORIA"; echo; echo "$EDICAO"; echo;
  pandoc $CAPITULOS -t plain --wrap=auto --columns=80; } > "$DESTINO/$NOME.txt"

# --- PDF (HTML intermediário + CSS de impressão)
pandoc $CAPITULOS --resource-path="$ORIGEM:$TMP" -s --toc --toc-depth=1 \
  -M lang=pt-BR -M title="$TITULO" -M subtitle="$SUBTITULO" -M author="$AUTORIA" \
  -M aviso="$EDICAO" --template=ferramentas/modelo-livro.html \
  -o "$TMP/livro.html"
cp "$ORIGEM"/*.svg "$ORIGEM"/*.jpg "$ORIGEM"/*.png "$ORIGEM"/*.webp "$TMP/" 2>/dev/null || true
weasyprint --pdf-variant pdf/ua-1 --optimize-images -j 65 -D 100 -s ferramentas/livro-pdf.css "$TMP/livro.html" "$DESTINO/$NOME.pdf"

rm -rf "$TMP"
echo "Livro gerado em $DESTINO:"; ls -lh "$DESTINO"
