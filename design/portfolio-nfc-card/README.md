# KV_ / Portfolio NFC Card

Final print-ready, two-sided NFC portfolio card matching the visual identity, typography (`Geist` and `Geist Mono`), and light/dark monochrome palette of [khenjoshua.dev](https://khenjoshua.dev).

## Files

| File | Description |
| --- | --- |
| `portfolio-nfc-card-print.pdf` | **Print-ready 2-page vector PDF** — Page 1: Front, Page 2: Back. Includes **3 mm bleed** on all sides (`91.6 × 60 mm` per page, vector text, embedded font subsets, vector QR). |
| `front.png` | Trim-size front (`85.6 × 54 mm`, `2025 × 1275 px` @ 600 DPI). |
| `back.png` | Trim-size back (`85.6 × 54 mm`, `2025 × 1275 px` @ 600 DPI). |
| `front-bleed.png` | Front with 3 mm bleed (`91.6 × 60 mm`, `2163 × 1419 px` @ 600 DPI). |
| `back-bleed.png` | Back with 3 mm bleed (`91.6 × 60 mm`, `2163 × 1419 px` @ 600 DPI). |
| `preview.png` | Side-by-side presentation mockup (CR80 rounded corners shown for preview only). |
| `portfolio-qr.svg` | Standalone vector QR code linking to `https://khenjoshua.dev` (4-module quiet zone). |
| `index.html` / `card.css` | Editable single-source layout in physical `mm` / `pt` units. |
| `geist-latin.woff2` / `geist-mono-latin.woff2` | Local copies of Geist and Geist Mono (see `OFL.txt`). |

## Print Specifications

- **Finished (trim) size:** `85.6 × 54 mm` landscape (ISO/IEC 7810 ID-1 / CR80).
- **Bleed:** `3 mm` on all four sides (`91.6 × 60 mm` artwork size).
- **Safe margin:** `5.5 mm` left/right, `4.5 mm` top, `4.3 mm` bottom from the trim edge.
- **Orientation:** Same landscape orientation on both sides. The back is **not mirrored** unless your print provider specifically requests it.
- **Corner radius:** Leave corners square in the artwork; ask the printer to die-cut standard CR80 (`3.18 mm`) rounded corners if desired.
- **Recommended finish:** Matte PVC or uncoated/matte heavy card stock (`350–400 gsm`). Matte finish prevents glare on the dark back and improves QR scanning reliability.
- **Color profile:** Convert to your printer's requested CMYK profile during prepress. Front background is warm off-white (`#f7f4ee`) with `#0a0a0a` ink; back background is the portfolio dark tone (`#0c0c0f`) with `#f4f4f5` text and `#3a3a42` hairline rules.

## QR & NFC Setup

- **QR code:** Encodes `https://khenjoshua.dev` at `29.4 × 29.4 mm` with a white 4-module quiet zone. Always scan a physical proof with a phone before placing a bulk order.
- **NFC chip:** Write `https://khenjoshua.dev` as an **NDEF URI record** to the card's embedded NFC chip (e.g., NTAG215/NTAG216). Printed artwork alone does not enable tap functionality.

## Re-exporting from HTML/CSS

Edit copy in `index.html` or styles in `card.css`, then open `index.html` in a browser to preview. Hash modes are supported for single-side inspection/export:

- `index.html#front-only` / `index.html#back-only` — trim-size single side
- `index.html#front-bleed` / `index.html#back-bleed` — full-bleed single side
- Printing `index.html` (Save as PDF, Margins: None, Scale: 100%, Background graphics: ON) outputs the 2-page `91.6 × 60 mm` PDF with 3 mm bleed.
