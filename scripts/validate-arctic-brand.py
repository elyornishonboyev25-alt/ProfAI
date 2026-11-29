"""Verify approved source integrity, production exports and metadata wiring."""
import hashlib
import json
from pathlib import Path
from PIL import Image

masters = {
 'ivygoo-app-icon-master.png': 'd7d5de95129fbc025ec8bc57a87427dc50d27dd1900d30fbb3f2cc32d2e9186f',
 'ivygoo-logo-master.png': '25ce173a7102cbd8d414b81911f619bc14cab2a064f9546ce2fb4b5fc2b2b089',
}
for name, digest in masters.items():
 assert hashlib.sha256((Path('public/brand') / name).read_bytes()).hexdigest() == digest, name
expected = {'favicon-16x16.png':16, 'favicon-32x32.png':32, 'favicon-48x48.png':48,
 'apple-touch-icon.png':180, 'icon-192x192.png':192, 'icon-512x512.png':512,
 'icon-maskable-512x512.png':512, 'ivygoo-icon-192.png':192, 'ivygoo-icon-512.png':512}
for name, size in expected.items():
 with Image.open(Path('public') / name) as im:
  assert im.size == (size, size), (name, im.size)
with Image.open('public/favicon.ico') as im:
 assert im.ico.sizes() == {(16,16), (32,32), (48,48)}
for name in ('ivygoo-logo.png', 'ivygoo-horizontal.png', 'ivygoo-symbol.png', 'ivygoo-wordmark.png'):
 with Image.open(Path('public/brand') / name) as im:
  assert im.mode == 'RGBA' and im.getchannel('A').getextrema()[0] < 16, name
html = Path('index.html').read_text(encoding='utf8')
assert html.count('rel="icon"') == 3
for size in (16,32,48):
 assert f'href="/favicon-{size}x{size}.png?v=20261129-approved"' in html
assert 'class="brand-loading-screen"' in html and 'brand/brand-loading.css?v=' in html
assert 'ivygoo-loader.svg' not in html
assert not list(Path('public/brand').glob('*.svg')), 'Retired redraws must not ship'
manifest_path = Path('dist/manifest.webmanifest')
if manifest_path.exists():
 manifest = json.loads(manifest_path.read_text(encoding='utf8'))
 assert any(item.get('purpose') == 'maskable' for item in manifest['icons'])
 for item in manifest['icons']:
  assert '20261129-approved' in item['src']
  path = Path('dist') / item['src'].split('?')[0].lstrip('/')
  with Image.open(path) as im:
   assert im.size == tuple(map(int,item['sizes'].split('x')))
print('PASS: byte-exact approved masters, transparent raster exports, small PNG/ICO sizes, startup CSS and PWA metadata.')
