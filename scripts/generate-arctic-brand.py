"""Rebuild original vector brand artwork and its production raster exports.

Run with the isolated Python toolchain (Pillow and Playwright/Edge). No external
fonts or image downloads are needed. Wordmark glyphs and the penguin are original
vector paths. Large app icons use the separately prepared 3D raster master.
"""
import argparse,base64,json
import shutil
from pathlib import Path
from PIL import Image,ImageOps
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser();parser.add_argument('--out',default='public');parser.add_argument('--master',default='public/brand/ivygoo-app-icon-master.png');args=parser.parse_args()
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
# Original geometric lettering: i + v + y + G + o + o. No runtime font dependency.
glyphs='''<path d="M5 28H22V93H5Z M5 16C5 2 15-5 30-5C29 8 20 17 5 16Z"/>
<path d="M33 28H51L67 73L82 28H100L75 93H58Z"/>
<path d="M106 28H124L142 72L158 28H176L147 101C142 114 133 120 119 120H111V104H118C126 104 129 100 132 93Z"/>
<path d="M267 23L255 35C249 27 242 23 232 23C214 23 203 36 203 57C203 78 215 90 233 90C242 90 250 87 255 82V65H231V49H273V90C263 102 249 108 232 108C203 108 184 88 184 57C184 26 204 7 232 7C247 7 259 12 267 23Z"/>
<path fill-rule="evenodd" d="M318 26C340 26 354 40 354 61C354 82 340 96 318 96C296 96 282 82 282 61C282 40 296 26 318 26ZM318 42C307 42 300 50 300 61C300 73 307 81 318 81C329 81 336 73 336 61C336 50 329 42 318 42Z"/>
<path fill-rule="evenodd" d="M397 26C419 26 433 40 433 61C433 82 419 96 397 96C375 96 361 82 361 61C361 40 375 26 397 26ZM397 42C386 42 379 50 379 61C379 73 386 81 397 81C408 81 415 73 415 61C415 50 408 42 397 42Z"/>'''
def logo(light=False):
 ink='#EAF3FF' if light else 'url(#ink)'
 return svg(defs+f'<g transform="translate(0 24) scale(1.02)">{leaf}{penguin("#101A2B","#F1F5FC")}</g><g transform="translate(264 72) scale(1.30 1.49)" fill="{ink}">{glyphs}</g>','0 0 844 310',844,310)
files={'brand/ivygoo-logo.svg':logo(),'brand/ivygoo-logo-light.svg':logo(True),'brand/ivygoo-logo-dark.svg':logo(),'brand/ivygoo-symbol.svg':symbol,'brand/ivygoo-symbol-monochrome.svg':mono,'brand/ivygoo-horizontal.svg':logo(),'logo.svg':symbol}
def icon():
 panel='<rect width="256" height="256" rx="55" fill="url(#ink)"/>'
 panel+='<path d="M58 6H198Q249 6 250 59" fill="none" stroke="#CEDDF1" stroke-opacity=".8" stroke-width="2"/>'
 panel+='<g transform="translate(-5 -12) scale(1.03)">'+penguin('#F1F5FC','#7EA4D4')+'</g>'
 return svg(defs+panel,label='ivyGoo penguin app icon')
files.update({'favicon.svg':icon()})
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
 for size in [16,32,48]:png(icon(),f'favicon-{size}x{size}.png',size)
 master=Image.open(args.master).convert('RGBA')
 if Path(args.master).resolve()!=(brand/'ivygoo-app-icon-master.png').resolve():shutil.copyfile(args.master,brand/'ivygoo-app-icon-master.png')
 for size in [192,512]:
  resized=master.resize((size,size),Image.Resampling.LANCZOS)
  resized.save(out/f'icon-{size}x{size}.png',optimize=True);resized.save(out/f'ivygoo-icon-{size}.png',optimize=True)
 for filename,size in [('icon-maskable-512x512.png',512),('apple-touch-icon.png',180)]:
  canvas=Image.new('RGBA',(size,size),'#152236');art=ImageOps.contain(master,(round(size*.8),round(size*.8)),Image.Resampling.LANCZOS)
  canvas.alpha_composite(art,((size-art.width)//2,(size-art.height)//2));canvas.convert('RGB').save(out/filename,optimize=True)
 png(icon(),'brand/favicon-source.png',256)
 Image.open(brand/'favicon-source.png').save(out/'favicon.ico',sizes=[(16,16),(32,32),(48,48)])
 (brand/'favicon-source.png').unlink()
 # Preserve the existing social-card composition and wording; migrate its artwork.
 social=Path('public/og-image-source.svg').read_text(encoding='utf8')
 for old,new in {'#e1405a':'#527EB5','#a11936':'#152236','#cc4a65':'#7EA4D4','#a8203a':'#263B53','#be2644':'#37659C'}.items():social=social.replace(old,new)
 social=social.replace('id="crimson"','id="arctic"').replace('url(#crimson)','url(#arctic)')
 (out/'og-image-source.svg').write_text(social,encoding='utf8')
 embedded=social.replace('brand/ivygoo-horizontal.svg','data:image/svg+xml;base64,'+base64.b64encode(logo().encode()).decode())
 png(embedded,'og-image.png',1200,630)
 browser.close()
print(f'Built {len(files)} original SVG assets and production PNG/ICO exports in {out}.')
