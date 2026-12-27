# Riyankali — Golden Warriors Cricket Jersey

Official match jersey design for the **Golden Warriors** cricket team, inspired by
modern sublimation jersey design studio aesthetics (bold color blocking, gold
gradient panels, sharp angular geometry).

## Files

| File | Description |
|---|---|
| `jersey-front.png` | Front view mockup (photorealistic) |
| `jersey-back.png` | Back view mockup (photorealistic) |
| `jersey-front.svg` | Front view vector artwork (print-ready) |
| `jersey-back.svg` | Back view vector artwork (print-ready) |
| `golden-warriors-logo.svg` | Team logo — RCB-style circular lion crest (master vector artwork) |
| `golden-warriors-logo.png` | Team logo render (transparent background) |
| `jersey-360.html` | Interactive 360° jersey viewer (drag to rotate, scroll to zoom) |
| `jersey-360.gif` | Rotating 360° jersey animation |
| `jersey-360/angle-*.png` | Six 360° frames at 60° steps (000° front → 180° back) |

## Logo

The team logo is a circular crest in the style of the Royal Challengers
Bangalore IPL badge:

- Thick metallic gold outer ring around a deep navy badge
- Fierce roaring gold lion head with spiky mane at the center
- "GOLDEN WARRIORS" curved along the top, "EST · 2025" along the bottom
- Gold stars on both sides

The logo artwork is embedded in both jersey SVG files (left chest on the front,
below the player number on the back).

## Design Specs

- **Base color:** Deep navy blue (`#16233F` → `#24365E` gradient)
- **Accent color:** Metallic gold gradient (`#F6D365` → `#D4AF37` → `#B8860B`)
- **Pattern:** Angular geometric gold panels sweeping across shoulders, sides,
  and lower body — full sublimation print
- **Collar:** Gold V-neck with navy piping (front), gold crew collar (back)
- **Sleeves:** Short sleeves with gold cuff bands and "GW" monogram
- **Front:**
  - "GOLDEN WARRIORS" in bold gold athletic lettering across the chest
  - Circular lion crest logo on the left chest
  - Brand mark on the right chest
  - Sponsor text below the team name
  - "GW" monogram watermark on the lower body
- **Back:**
  - Player name arched above a large gold number (shown: RIYAN / 07)
  - Circular lion crest below the number
- **Hem:** Gold band along the bottom edge

## Customization

To personalize for each player, edit the back artwork:
- Replace `RIYAN` with the player name
- Replace `07` with the player number

To change the logo (e.g. the EST year), edit `golden-warriors-logo.svg` and
re-embed its artwork into the jersey SVGs.

The SVG files can be opened in any vector editor (Illustrator, Inkscape, Figma)
and exported for sublimation printing.

## 360° View

Open `jersey-360.html` in a browser (or serve the repo root with any static
file server) to spin the jersey through six angles — Front (0°), Front-Right
¾ (60°), Back-Right ¾ (120°), Back (180°), Back-Left ¾ (240°), Front-Left ¾
(300°). Supports drag/touch rotation with inertia, auto-rotate with speed
control, scroll/slider zoom, thumbnail jumps, and arrow-key stepping.
`jersey-360.gif` is the same rotation as a shareable looping animation.
