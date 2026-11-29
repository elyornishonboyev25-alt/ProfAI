"""Validate shipping brand assets and the built PWA manifest."""
import json,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image

expected={'favicon-16x16.png':16,'favicon-32x32.png':32,'favicon-48x48.png':48,'apple-touch-icon.png':180,'icon-192x192.png':192,'icon-512x512.png':512,'icon-maskable-512x512.png':512,'ivygoo-icon-192.png':192,'ivygoo-icon-512.png':512}
for name,size in expected.items():
 with Image.open(Path('public')/name) as im:assert im.size==(size,size),(name,im.size)
with Image.open('public/favicon.ico') as im:assert im.ico.sizes()=={(16,16),(32,32),(48,48)}
with Image.open('public/brand/ivygoo-logo.png') as im:assert im.mode=='RGBA' and im.getpixel((0,0))[3]==0
with Image.open('public/brand/ivygoo-app-icon-master.png') as im:assert im.mode=='RGBA' and im.width>=1024 and im.height>=1024
for name in ['ivygoo-logo.svg','ivygoo-logo-light.svg','ivygoo-logo-dark.svg','ivygoo-symbol.svg','ivygoo-symbol-monochrome.svg']:
 text=(Path('public/brand')/name).read_text(encoding='utf8');root=ET.fromstring(text)
 assert '<image' not in text and 'data:image' not in text,name
 assert root.attrib['viewBox'] in ['0 0 844 310','0 0 256 256']
 assert any(element.tag.endswith('path') for element in root.iter()),name
html=Path('index.html').read_text(encoding='utf8')
assert html.count('rel="icon"')==1 and 'type="image/png"' in html
assert 'href="/favicon.png?v=20261129-original"' in html
assert Path('public/favicon.png').read_bytes()==Path('public/brand/ivygoo-app-icon-master.png').read_bytes(), 'Favicon must be the unmodified supplied PNG'
assert 'src="/brand/ivygoo-loader.svg?v=20261128-arctic"' in html
manifest_path=Path('dist/manifest.webmanifest')
if manifest_path.exists():
 manifest=json.loads(manifest_path.read_text(encoding='utf8'))
 assert manifest['theme_color']=='#152236'
 assert any(item.get('purpose')=='maskable' for item in manifest['icons'])
 for item in manifest['icons']:
  path=Path('dist')/item['src'].split('?')[0].lstrip('/');assert path.exists(),str(path)
  width,height=map(int,item['sizes'].split('x'))
  with Image.open(path) as im:assert im.size==(width,height)
print('PASS: PNG sizes, multi-resolution ICO, transparent logo/master, genuine SVG paths, metadata, boot loader and built manifest icons.')
