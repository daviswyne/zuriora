# Zuriora brand

**Mark:** a Z folded from two page strips joined by a gold fold, so it is a letter first and a sheet of paper second. In the full logo the folded Z is the first letter of the name, followed by "uriora" with "ora" in coral. "Zuri" means good or beautiful in Swahili.

| Colour | Hex | Use |
|---|---|---|
| Ink | `#171A2E` | Tile background, text on light |
| Fold gold | `#F2B705` | The fold |
| Coral | `#FF6A4D` | "ora"; `#D9482B` for "ora" on light, `#FF8A70` on dark |
| Page white | `#FFFFFF` | The two strips on the dark tile |

Files in `public/brand/`: `zuriora-mark.svg`, `zuriora-mark-512.png`, `zuriora-logo.svg` (light), `zuriora-logo-dark.svg`, `zuriora-logo-mono.svg` (one colour, for print), `og-card.svg`.
Generated automatically: `app/icon.svg` (browser tab), `app/apple-icon.png` (home screen), `app/opengraph-image.png` (link previews).

Wordmark letters are outlines (Inter Bold), so no font is needed. To rebuild everything from one source: `python3 scripts/build-brand.py` (needs `pip install fonttools`), then re-render the PNGs.

Rules: keep clear space of one strip-height (the thickness of a bar of the Z) around the mark; do not recolour, stretch or add effects; below 24 px use the mark alone.
