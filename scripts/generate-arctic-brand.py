"""Rebuild original vector brand artwork and its production raster exports.

Run with the isolated Python toolchain (Pillow and Playwright/Edge). No external
image downloads are needed. Segoe UI Bold Italic lettering is outlined at build
time. Icons use the exact supplied 3D raster master.
"""
import argparse,base64,json
import shutil
from pathlib import Path
from PIL import Image,ImageOps
from playwright.sync_api import sync_playwright
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

parser=argparse.ArgumentParser();parser.add_argument('--out',default='public');parser.add_argument('--master',default='public/brand/ivygoo-app-icon-master.png');parser.add_argument('--font',default='C:/Windows/Fonts/segoeuiz.ttf');args=parser.parse_args()
out=Path(args.out);brand=out/'brand';brand.mkdir(parents=True,exist_ok=True)
paths=json.loads(Path('src/components/brand/penguin-paths.json').read_text(encoding='utf8'))
def svg(body,box='0 0 256 256',width=256,height=256,label='ivyGoo'):
 return f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="{box}" role="img" aria-label="{label}">{body}</svg>\n'
def penguin(ink='#101A2B',belly='#F1F5FC'):
 return f'<path d="{paths["body"]}" fill="{ink}"/><path d="{paths["belly"]}" fill="{belly}"/><path d="{paths["flipper"]}" fill="{ink}"/><circle cx="157" cy="85" r="2.4" fill="{belly}"/>'
defs='''<defs><linearGradient id="ice" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#F1F5FC" stop-opacity=".92"/><stop offset=".5" stop-color="#A9C3E5" stop-opacity=".58"/><stop offset="1" stop-color="#527EB5" stop-opacity=".86"/></linearGradient><linearGradient id="ink" x1="0" y1="0" x2="0.75" y2="1"><stop stop-color="#527EB5"/><stop offset=".4" stop-color="#263B53"/><stop offset="1" stop-color="#0B1424"/></linearGradient><linearGradient id="edge" x2="1" y2="1"><stop stop-color="#FFFFFF"/><stop offset=".5" stop-color="#CEDDF1"/><stop offset="1" stop-color="#7EA4D4"/></linearGradient></defs>'''
leaf=f'<path d="{paths["leaf"]}" fill="url(#ice)" stroke="url(#edge)" stroke-width="2"/><path d="M30 220C82 177 160 184 230 167" fill="none" stroke="#F1F5FC" stroke-opacity=".8" stroke-width="3"/>'
symbol=svg(defs+leaf+penguin())
mono=svg(f'<path d="{paths["leaf"]}" fill="none" stroke="currentColor" stroke-width="5"/>'+penguin('currentColor','#FFFFFF'))
# Outline professionally drawn lettering at its natural proportions; no runtime
# font request or machine-specific browser text metrics affect the brand.
font=TTFont(args.font);glyph_set=font.getGlyphSet();cmap=font.getBestCmap()
glyph_paths=[];advance=0
for char in 'ivyGoo':
 name=cmap[ord(char)];pen=SVGPathPen(glyph_set)
 glyph_set[name].draw(TransformPen(pen,(1,0,0,-1,advance,0)))
 glyph_paths.append(f'<path d="{pen.getCommands()}"/>')
 advance+=font['hmtx'][name][0]-24
glyphs=''.join(glyph_paths);letter_scale=557/advance
def logo(light=False):
 ink='#EAF3FF' if light else 'url(#ink)'
 return svg(defs+f'<g transform="translate(0 24) scale(1.02)">{leaf}{penguin("#101A2B","#F1F5FC")}</g><g transform="translate(264 228) scale({letter_scale:.6f})" fill="{ink}">{glyphs}</g>','0 0 844 310',844,310)
files={'brand/ivygoo-logo.svg':logo(),'brand/ivygoo-logo-light.svg':logo(True),'brand/ivygoo-logo-dark.svg':logo(),'brand/ivygoo-symbol.svg':symbol,'brand/ivygoo-symbol-monochrome.svg':mono,'brand/ivygoo-horizontal.svg':logo(),'logo.svg':symbol}
# The browser receives the supplied PNG bytes directly. Retire the old redraw.
master_bytes=Path(args.master).read_bytes()
(out/'favicon.svg').unlink(missing_ok=True)
(out/'favicon.png').write_bytes(master_bytes)
motion=svg('<style>@keyframes walk{0%,50%,100%{transform:rotate(-1deg)}25%,75%{transform:translate(1px,-2px) rotate(1.3deg)}}g{transform-origin:143px 202px;animation:walk 1.6s ease-in-out infinite}@media(prefers-reduced-motion:reduce){g{animation:none}}</style><ellipse cx="143" cy="211" rx="36" ry="4" fill="#263B53" opacity=".13"/><g>'+penguin()+'</g>','88 62 110 160',56,56)
files['brand/ivygoo-loader.svg']=motion
for name,content in files.items():(out/name).write_text(content,encoding='utf8')
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True);page=browser.new_page()
 def png(content,destination,width,height=None):
  height=height or width
  encoded=base64.b64encode(content.encode()).decode()
  data=page.evaluate('''async ({encoded,width,height})=>{const img=new Image();img.src='data:image/svg+xml;base64,'+encoded;await img.decode();const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(img,0,0,width,height);return canvas.toDataURL('image/png').split(',')[1]}''',{'encoded':encoded,'width':width,'height':height})
  (out/destination).write_bytes(base64.b64decode(data))
 png(logo(),'brand/ivygoo-logo.png',1688,620);png(logo(),'brand/ivygoo-horizontal.png',1688,620)
 master=Image.open(args.master).convert('RGBA')
 for size in [16,32,48]:master.resize((size,size),Image.Resampling.LANCZOS).save(out/f'favicon-{size}x{size}.png',optimize=True)
 if Path(args.master).resolve()!=(brand/'ivygoo-app-icon-master.png').resolve():shutil.copyfile(args.master,brand/'ivygoo-app-icon-master.png')
 for size in [192,512]:
  resized=master.resize((size,size),Image.Resampling.LANCZOS)
  resized.save(out/f'icon-{size}x{size}.png',optimize=True);resized.save(out/f'ivygoo-icon-{size}.png',optimize=True)
 for filename,size in [('icon-maskable-512x512.png',512),('apple-touch-icon.png',180)]:
  canvas=Image.new('RGBA',(size,size),'#152236');art=ImageOps.contain(master,(round(size*.8),round(size*.8)),Image.Resampling.LANCZOS)
  canvas.alpha_composite(art,((size-art.width)//2,(size-art.height)//2));canvas.convert('RGB').save(out/filename,optimize=True)
 master.save(out/'favicon.ico',sizes=[(16,16),(32,32),(48,48)])
 # Preserve the existing social-card composition and wording; migrate its artwork.
 social=Path('public/og-image-source.svg').read_text(encoding='utf8')
 for old,new in {'#e1405a':'#527EB5','#a11936':'#152236','#cc4a65':'#7EA4D4','#a8203a':'#263B53','#be2644':'#37659C'}.items():social=social.replace(old,new)
 social=social.replace('id="crimson"','id="arctic"').replace('url(#crimson)','url(#arctic)')
 (out/'og-image-source.svg').write_text(social,encoding='utf8')
 embedded=social.replace('brand/ivygoo-horizontal.svg','data:image/svg+xml;base64,'+base64.b64encode(logo().encode()).decode())
 png(embedded,'og-image.png',1200,630)
 browser.close()
print(f'Built {len(files)} brand SVG assets and production PNG/ICO exports in {out}.')
