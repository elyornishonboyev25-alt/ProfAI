"""Export approved raster originals without redrawing. Masters stay byte-exact."""
import argparse
import base64
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageOps
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--out', default='public')
args = parser.parse_args()
out = Path(args.out)
(out / 'brand').mkdir(parents=True, exist_ok=True)
master = Image.open('public/brand/ivygoo-app-icon-master.png').convert('RGBA')
horizontal = Image.open('public/brand/ivygoo-logo-master.png').convert('RGBA')
assert master.size == (1254, 1254) and horizontal.size == (2172, 724)
# Discard exterior padding, preserving all internal source pixels and geometry.
symbol = master.crop((112, 132, 1120, 1148))
# Trim only the exterior square glow at rounded corners. The internal penguin,
# casing and reflections keep their original RGB pixels and alpha values.
mask = Image.new('L', symbol.size)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, symbol.width-1, symbol.height-1), radius=280, fill=255)
symbol.putalpha(ImageChops.multiply(symbol.getchannel('A'), mask))
logo = horizontal.crop((274, 141, 1930, 590))
wordmark = horizontal.crop((752, 198, 1930, 586))

def save(image, name, size=None):
    if size:
        image = ImageOps.contain(image, size, Image.Resampling.LANCZOS)
    image.save(out / name, optimize=True)

save(symbol, 'brand/ivygoo-symbol.png', (192, 192))
save(logo, 'brand/ivygoo-logo.png', (552, 150))
save(logo, 'brand/ivygoo-horizontal.png', (1656, 449))
save(wordmark, 'brand/ivygoo-wordmark.png', (372, 123))
save(symbol, 'favicon.png', (48, 48))
for size in (16, 32, 48, 192, 512):
    canvas = Image.new('RGBA', (size, size))
    art = ImageOps.contain(symbol, (size, size), Image.Resampling.LANCZOS)
    canvas.alpha_composite(art, ((size-art.width)//2, (size-art.height)//2))
    if size <= 48:
        save(canvas, f'favicon-{size}x{size}.png')
    else:
        save(canvas, f'icon-{size}x{size}.png')
        save(canvas, f'ivygoo-icon-{size}.png')
symbol.save(out / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
save(ImageOps.fit(symbol, (180, 180), Image.Resampling.LANCZOS), 'apple-touch-icon.png')
# Dedicated opaque maskable canvas keeps artwork inside the circular safe zone.
canvas = Image.new('RGBA', (512, 512), '#152236')
art = ImageOps.contain(symbol, (358, 358), Image.Resampling.LANCZOS)
canvas.alpha_composite(art, ((512-art.width)//2, (512-art.height)//2))
save(canvas.convert('RGB'), 'icon-maskable-512x512.png')
# Preserve the existing social-card layout; change only its logo image.
social = Path('public/og-image-source.svg').read_text(encoding='utf8')
social = social.replace('brand/ivygoo-horizontal.svg', 'brand/ivygoo-horizontal.png')
(out / 'og-image-source.svg').write_text(social, encoding='utf8')
embedded = social.replace('brand/ivygoo-horizontal.png', 'data:image/png;base64,' +
    base64.b64encode((out / 'brand/ivygoo-horizontal.png').read_bytes()).decode())
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    page = browser.new_page()
    data = page.evaluate('''async svg => {
      const image = new Image();
      image.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 630;
      canvas.getContext('2d').drawImage(image, 0, 0, 1200, 630);
      return canvas.toDataURL('image/png').split(',')[1];
    }''', embedded)
    (out / 'og-image.png').write_bytes(base64.b64decode(data))
    browser.close()
print('Exported approved raster logos, wordmark, browser/application icons and social artwork.')
