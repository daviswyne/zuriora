"""Builds the Zuriora brand files in public/brand from one source of truth.
Wordmark letters are converted to outlines, so the SVGs need no font installed.
Usage: python3 scripts/build-brand.py [path/to/Font-Bold.otf]
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONT = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
INK, GOLD, CORAL, WHITE = '#171A2E', '#F2B705', '#FF6A4D', '#FFFFFF'

def zmark(top=WHITE, diag=GOLD, bot=WHITE):
    return (f'<rect x="22" y="22" width="52" height="13" fill="{top}"/>'
            f'<polygon points="46,35 74,35 50,61 22,61" fill="{diag}"/>'
            f'<rect x="22" y="61" width="52" height="13" fill="{bot}"/>')
MARK_INNER = zmark()
def mark(bg=INK, inner=MARK_INNER):
    return f'<rect width="96" height="96" rx="22" fill="{bg}"/>{inner}'

font = TTFont(FONT)
gs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm
def outline(text, size, x0, baseline, fills):
    """Returns (svg paths, width). fills: colour per character."""
    k, x, out = size / upm, x0, []
    for ch, fill in zip(text, fills):
        g = gs[cmap[ord(ch)]]
        pen = SVGPathPen(gs)
        g.draw(TransformPen(pen, (k, 0, 0, -k, x, baseline)))
        out.append(f'<path d="{pen.getCommands()}" fill="{fill}"/>')
        x += g.width * k
    return ''.join(out), x - x0

def lockup(ink, accent, bg=None, title='Zuriora', z=None):
    # Z occupies the cap height of the 64 px wordmark (cap top ~ y 22, baseline 68)
    zsvg = z or zmark(ink, GOLD, ink)
    word, w = outline('uriora', 64, 60, 68, [ink] * 3 + [accent] * 3)
    W = 60 + w + 8
    back = f'<rect width="{W:.0f}" height="96" fill="{bg}"/>' if bg else ''
    # scale Z (52 wide, 52 tall) to cap height ~46: scale .885 -> origin so top at y22
    g = f'<g transform="translate(-15.5 2) scale(.885)">{zsvg}</g>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} 96" role="img" aria-label="{title}">'
            f'<title>{title}</title>{back}{g}{word}</svg>\n')

def write(path, s):
    open(path, 'w').write(s); print('wrote', path)

write('public/brand/zuriora-mark.svg',
      f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="Zuriora"><title>Zuriora</title>{mark()}</svg>\n')
write('app/icon.svg',
      f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">{mark()}</svg>\n')
write('public/brand/zuriora-logo.svg', lockup(INK, '#D9482B'))
write('public/brand/zuriora-logo-dark.svg', lockup(WHITE, '#FF8A70', bg=INK))
# one-colour version for print, stamps, fax: everything in ink on transparent
write('public/brand/zuriora-logo-mono.svg', lockup(INK, INK, z=zmark(INK, INK, INK).replace('<polygon', '<polygon stroke="#FFFFFF" stroke-width="1.6"')))

# social share card 1200x630 (SVG, rendered to PNG by the next step)
word, w = outline('Zuriora', 150, 0, 0, [WHITE] * 4 + ['#FF8A70'] * 3)
tag, _ = outline('Learn. Teach. Publish. Together.', 38, 0, 0, ['#C9CDE6'] * 32)
total = 190 + 30 + w
x0 = (1200 - total) / 2
card = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="{INK}"/>'
        f'<g transform="translate({x0:.0f} 170) scale(1.98)">{mark(bg="#2A2F4F")}</g>'
        f'<g transform="translate({x0 + 220:.0f} 330)">{word}</g>'
        f'<g transform="translate({x0 + 220:.0f} 400)">{tag}</g></svg>\n')
write('public/brand/og-card.svg', card)
