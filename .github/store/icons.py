"""Draw Blokla PNG icons (same design as icon.svg). Usage: python icons.py OUTDIR"""
import sys
from PIL import Image, ImageDraw

CELLS = [(0, 0, '#ff5d73'), (0, 1, '#ffd84d'), (0, 2, None), (1, 0, '#5fe08a'), (1, 1, '#3fc6ff'), (1, 2, '#8b7bff'),
         (2, 0, None), (2, 1, '#ffa94d'), (2, 2, '#ff6fd8')]

def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

def draw(size, maskable=False):
    S = 4 * size
    c1, c2 = (0x2c, 0x2f, 0x7d), (0x5a, 0x2f, 0xb0)
    grad = Image.new('RGB', (2, 2))
    grad.putpixel((0, 0), c1); grad.putpixel((1, 1), c2)
    mid = tuple((a + b) // 2 for a, b in zip(c1, c2))
    grad.putpixel((1, 0), mid); grad.putpixel((0, 1), mid)
    grad = grad.resize((S, S), Image.BILINEAR).convert('RGBA')
    mask = Image.new('L', (S, S), 0)
    md = ImageDraw.Draw(mask)
    if maskable:
        md.rectangle([0, 0, S, S], fill=255)
    else:
        md.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 112 / 512), fill=255)
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    scale = 0.8 if maskable else 1.0
    u = S / 512 * scale
    off = S * (1 - scale) / 2
    B, GP, O = 110, 14, 77
    over = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    for r, c, col in CELLS:
        x0, y0 = off + (O + c * (B + GP)) * u, off + (O + r * (B + GP)) * u
        box = [x0, y0, x0 + B * u, y0 + B * u]
        if col is None:
            d.rounded_rectangle(box, radius=24 * u, fill=(0, 0, 0, 56))
            continue
        d.rounded_rectangle(box, radius=24 * u, fill=rgb(col) + (255,))
    img = Image.alpha_composite(img, over)
    over2 = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(over2)
    for r, c, col in CELLS:
        if col is None:
            continue
        x0, y0 = off + (O + c * (B + GP)) * u, off + (O + r * (B + GP)) * u
        d2.rounded_rectangle([x0, y0 + (B - 12) * u, x0 + B * u, y0 + B * u], radius=6 * u, fill=(0, 0, 0, 38))
        d2.rounded_rectangle([x0 + 15 * u, y0 + 11 * u, x0 + (B - 15) * u, y0 + 39 * u], radius=12 * u, fill=(255, 255, 255, 82))
    img = Image.alpha_composite(img, over2)
    return img.resize((size, size), Image.LANCZOS)

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    draw(192).save(f'{out}/icon-192.png')
    draw(512).save(f'{out}/icon-512.png')
    draw(512, True).save(f'{out}/icon-maskable-512.png')
    print('icons ok')
