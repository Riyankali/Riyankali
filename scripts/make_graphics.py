#!/usr/bin/env python3
"""Render the reel graphics (title cards, lower third, end card) with Pillow.

Everything is generated from text + geometry, so the cards stay crisp and the
copy is easy to change. Layout stacks tight ink boxes, so nothing can collide.

Run:  python scripts/make_graphics.py
"""
from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "assets" / "fonts"
OUT_DIR = ROOT / "graphics"

# --- look & feel ------------------------------------------------------------
INK = (10, 12, 11)
INK_SOFT = (24, 28, 26)
LIME = (214, 255, 62)
CHALK = (245, 247, 244)
GREY = (150, 158, 152)

# --- match facts (edit these) ----------------------------------------------
PLAYER = "Imtiyaz Qureshi"
KICKER = "KSPL SEASON 03  ·  MATCH 45"
MATCHUP = "Yogashree Raichur Kings  vs  CMM Lions Haveri"
ROLE = "Batter"
CHANNEL = "Softball Cricket Foundation  ·  KSPL / ISCL"

F = {
    "display": FONT_DIR / "anton-latin-400-normal.ttf",
    "condensed": FONT_DIR / "bebas-neue-latin-400-normal.ttf",
    "body": FONT_DIR / "inter-latin-400-normal.ttf",
    "semibold": FONT_DIR / "inter-latin-600-normal.ttf",
    "bold": FONT_DIR / "inter-latin-700-normal.ttf",
}


def font(style: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(F[style]), max(8, int(size)))


def text_layer(text, style, size, fill, tracking=0.0, stroke=0, stroke_fill=None):
    """Render text to a tightly cropped RGBA layer (tracking = per-char gap)."""
    fnt = font(style, size)
    widths = [fnt.getlength(ch) for ch in text]
    total = int(sum(widths) + tracking * max(0, len(text) - 1)) + 4
    layer = Image.new("RGBA", (max(total, 4), int(size * 1.8)), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x = 0.0
    for ch, w in zip(text, widths):
        d.text((x, size * 0.25), ch, font=fnt, fill=fill, stroke_width=stroke,
               stroke_fill=stroke_fill)
        x += w + tracking
    box = layer.getbbox()
    return layer.crop(box) if box else layer


def fit_name(words, style, max_width, start_size, tracking_ratio=0.01):
    size = start_size
    while size > 30:
        layers = [text_layer(w, style, size, CHALK, size * tracking_ratio) for w in words]
        if max(l.width for l in layers) <= max_width:
            return layers, size
        size -= 4
    return [text_layer(w, style, size, CHALK) for w in words], size


def backdrop(w, h, glow_xy=(0.10, 0.92)):
    """Near-black gradient panel, accent glow, vignette."""
    img = Image.new("RGB", (w, h), INK)
    grad = Image.new("L", (1, h))
    for y in range(h):
        grad.putpixel((0, y), int(30 * (1 - y / h)))
    img = Image.composite(Image.new("RGB", (w, h), INK_SOFT), img,
                          grad.resize((w, h)))

    g = Image.new("RGB", (w, h), (0, 0, 0))
    gd = ImageDraw.Draw(g)
    cx, cy = int(w * glow_xy[0]), int(h * glow_xy[1])
    r = int(min(w, h) * 0.6)
    gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=LIME)
    g = g.filter(ImageFilter.GaussianBlur(r // 2))
    glow = Image.blend(Image.new("RGB", (w, h), INK), g, 0.30)
    img = Image.composite(glow, img, g.convert("L").point(lambda v: int(v * 0.5)))

    vig = Image.new("L", (w, h), 0)
    ImageDraw.Draw(vig).ellipse([-w * 0.3, -h * 0.3, w * 1.3, h * 1.3], fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(min(w, h) // 7))
    return Image.composite(img, Image.new("RGB", (w, h), (0, 0, 0)), vig)


def ball_motif(r, color=(255, 255, 255, 95)):
    """Cricket-ball: ring, clipped seam lines, two stitched arcs."""
    s = r * 2 + 4
    layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = s / 2
    d.ellipse([2, 2, s - 2, s - 2], outline=color, width=max(2, r // 16))

    seams = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sd = ImageDraw.Draw(seams)
    for i in range(-4, 5):
        y = c + i * (r / 4)
        sd.line([0, y - r / 10, s, y + r / 10], fill=(255, 255, 255, 34),
                width=max(1, r // 40))
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).ellipse([3, 3, s - 3, s - 3], fill=255)
    layer = Image.alpha_composite(layer, Image.composite(
        seams, Image.new("RGBA", (s, s), (0, 0, 0, 0)), mask))

    d = ImageDraw.Draw(layer)
    for dx in (-r * 0.42, r * 0.42):
        d.arc([c + dx - r * 0.30, 2, c + dx + r * 0.30, s - 2], 252, 288,
              fill=color, width=max(2, r // 22))
    return layer


def title_card(w, h, out):
    vertical = h > w
    img = backdrop(w, h).convert("RGBA")
    d = ImageDraw.Draw(img)
    pad = int(w * 0.075)
    rail_w = max(6, int(w * 0.007))
    d.rectangle([pad - int(w * 0.032), pad, pad - int(w * 0.032) + rail_w, h - pad],
                fill=LIME)

    # footer sits on its own baseline so the stack below can be budgeted
    ff = max(12, int(w * 0.0135))
    footer_y = h - pad - int(ff * 1.2) - (int(h * 0.04) if vertical else 0)
    ff_size = ff

    seal = ball_motif(int(min(w, h) * (0.16 if vertical else 0.17)))
    if vertical:
        img.alpha_composite(seal, (w - pad - seal.width, int(h * 0.10)))
        name_top = int(h * 0.34)
        max_name_w = w - 2 * pad
    else:
        img.alpha_composite(seal, (int(w * 0.745), int(h * 0.26)))
        name_top = int(h * 0.28)
        max_name_w = int(w * 0.60) - 0

    fk = max(16, int(w * 0.0175))
    kicker = text_layer(KICKER, "semibold", fk, LIME, fk * 0.18)
    img.alpha_composite(kicker, (pad, pad + int(h * 0.012)))

    fs = max(18, int(w * 0.024))
    fm = max(15, int(w * 0.0165))
    sub_l = text_layer("BATTING HIGHLIGHTS", "bold", fs, CHALK, fs * 0.11)
    match_l = text_layer(MATCHUP, "body", fm, GREY)
    bar_h = max(6, int(h * 0.0075))
    gap_bar = int(h * 0.035)
    gap_sub = int(h * 0.022)
    tail = bar_h + gap_bar + sub_l.height + gap_sub + match_l.height
    budget = footer_y - int(h * 0.05) - name_top - tail

    words = PLAYER.upper().split()
    size = int(w * (0.16 if vertical else 0.15))
    while size > 30:
        layers = [text_layer(word, "display", size, CHALK, size * 0.01) for word in words]
        overlap = int(size * 0.02)
        block = sum(l.height for l in layers) - overlap * (len(layers) - 1)
        if max(l.width for l in layers) <= max_name_w and block <= budget:
            break
        size -= 4
    overlap = int(size * 0.02)
    name_h = sum(l.height for l in layers) - overlap * (len(layers) - 1)

    if vertical:
        # centre the whole block in the space between header and footer
        block_h = name_h + int(size * 0.12) + tail
        name_top = max(kicker.height + int(h * 0.10), int((h - block_h) / 2))

    y = name_top
    for layer in layers:
        img.alpha_composite(layer, (pad, y))
        y += layer.height - overlap
    y += overlap + int(size * 0.12)

    bar_w = int(w * 0.20)
    d.rectangle([pad, y, pad + bar_w, y + bar_h], fill=LIME)
    y += bar_h + gap_bar
    img.alpha_composite(sub_l, (pad, y))
    y += sub_l.height + gap_sub
    img.alpha_composite(match_l, (pad, y))

    ch = text_layer(CHANNEL.upper(), "semibold", ff_size, GREY, ff_size * 0.15)
    img.alpha_composite(ch, (pad, footer_y))
    chip = text_layer(ROLE.upper(), "semibold", ff_size, INK, ff_size * 0.15)
    cp = int(ff_size * 0.65)
    cx0 = w - pad - chip.width - 2 * cp
    d.rounded_rectangle([cx0, footer_y - cp * 0.55, w - pad,
                         footer_y + chip.height + cp * 0.55],
                        radius=int(ff_size * 0.7), fill=LIME)
    img.alpha_composite(chip, (int(cx0 + cp), int(footer_y + chip.height * 0.0)))

    img.convert("RGB").save(out, quality=96)
    return out


def lower_third(out):
    w, h = 1180, 210
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, w, h], radius=18, fill=(10, 12, 11, 208))
    d.rectangle([0, 0, 15, h], fill=LIME)
    d.rectangle([0, 0, 15, h], fill=LIME)

    name = text_layer(PLAYER.upper(), "display", 78, CHALK, 1.5)
    img.alpha_composite(name, (46, 32))
    role = text_layer(ROLE.upper(), "semibold", 24, LIME, 5)
    img.alpha_composite(role, (48, 140))
    km = text_layer("KSPL S03", "body", 22, GREY)
    img.alpha_composite(km, (w - 34 - km.width, 142))
    img.save(out)
    return out


def end_card(w, h, out, headline="FULL MATCH", sub="KSPL SEASON 03  ·  MATCH 45"):
    img = backdrop(w, h, glow_xy=(0.5, 0.9)).convert("RGBA")
    d = ImageDraw.Draw(img)
    fh = max(48, int(w * 0.095))
    head = text_layer(headline, "display", fh, CHALK, fh * 0.02)
    fs = max(18, int(w * 0.019))
    sub_l = text_layer(sub.upper(), "semibold", fs, GREY, fs * 0.12)

    block = head.height + int(h * 0.045) + int(h * 0.008) + int(h * 0.045) + sub_l.height
    y = int((h - block) / 2)
    img.alpha_composite(head, (int((w - head.width) / 2), y))
    y += head.height + int(h * 0.045)
    d.rectangle([w * 0.5 - w * 0.055, y, w * 0.5 + w * 0.055, y + max(6, int(h * 0.008))], fill=LIME)
    y += max(6, int(h * 0.008)) + int(h * 0.045)
    img.alpha_composite(sub_l, (int((w - sub_l.width) / 2), y))
    img.convert("RGB").save(out, quality=96)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default=str(OUT_DIR))
    args = ap.parse_args()
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)

    made = [
        title_card(1920, 1080, out / "title_16x9.jpg"),
        title_card(1080, 1920, out / "title_9x16.jpg"),
        lower_third(out / "lower_third.png"),
        end_card(1920, 1080, out / "end_16x9.jpg"),
        end_card(1080, 1920, out / "end_9x16.jpg"),
    ]
    for p in made:
        print(f"wrote {p}")


if __name__ == "__main__":
    main()
