"""Verify approved source integrity, production exports and metadata wiring."""
import hashlib
import json
from pathlib import Path
from PIL import Image

masters = {
 'ivygoo-app-icon-master.png': 'f902525877d9f178472d19b449d7ed23dccaf8aa3494cc93d5c7db88fc8fa53e',
 'ivygoo-logo-master.png': '82c7ebf1904a242d9272db0da24280cb4a51c41dc9d6c026332983725df19a91',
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
 assert f'href="/favicon-{size}x{size}.png?v=ivy-rise-blue-v1"' in html
assert 'class="brand-loading-screen"' in html and 'brand/brand-loading.css?v=' in html
assert 'ivygoo-loader.svg' not in html
assert not list(Path('public/brand').glob('*.svg')), 'Retired redraws must not ship'
manifest_path = Path('dist/manifest.webmanifest')
if manifest_path.exists():
 manifest = json.loads(manifest_path.read_text(encoding='utf8'))
 assert any(item.get('purpose') == 'maskable' for item in manifest['icons'])
 for item in manifest['icons']:
  assert 'ivy-rise-blue-v1' in item['src']
  path = Path('dist') / item['src'].split('?')[0].lstrip('/')
  with Image.open(path) as im:
   assert im.size == tuple(map(int,item['sizes'].split('x')))
print('PASS: byte-exact approved masters, transparent raster exports, small PNG/ICO sizes, startup CSS and PWA metadata.')
