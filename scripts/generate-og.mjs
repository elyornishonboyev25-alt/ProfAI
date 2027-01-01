// Export the website, report, PWA and social assets from the same approved mark.
// Requires the optional development tool @resvg/resvg-js.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const { Resvg } = createRequire(import.meta.url)('@resvg/resvg-js')
const root = fileURLToPath(new URL('../public/', import.meta.url))
const out = resolve(process.env.BRAND_OUTPUT || root)
const mark = readFileSync(new URL('../src/components/brand/rise-blue.svg', import.meta.url), 'utf8')
const wordmark = readFileSync(resolve(root, 'brand/ivygoo-wordmark.png'))
const pngUrl = (png) => 'data:image/png;base64,' + png.toString('base64')
const render = (svg, width) => new Resvg(svg, {
  fitTo: { mode: 'width', value: width },
  font: { defaultFontFamily: 'Liberation Sans' },
}).render().asPng()
const save = (name, data) => writeFileSync(resolve(out, name), data)
const lockup = `<svg xmlns="http://www.w3.org/2000/svg" width="552" height="150">
  ${mark.replace('<svg ', '<svg x="0" y="0" width="150" height="150" ')}
  <image href="${pngUrl(wordmark)}" x="180" y="21" width="372" height="108"/>
</svg>`
const horizontal = render(lockup, 1656)
if (!process.argv.includes('--social-only') && !process.argv.includes('--svg-only')) {
  save('brand/ivygoo-horizontal.png', horizontal)
  save('brand/ivygoo-logo-master.png', horizontal)
  save('brand/ivygoo-app-icon-master.png', render(mark, 1024))
  // Keep previously cached HTML and installed clients on the current artwork.
  for (const suffix of ['', '-peach-v3']) {
    save(`brand/ivygoo-logo${suffix}.png`, render(lockup, 552))
    save(`brand/ivygoo-symbol${suffix}.png`, render(mark, 192))
    save(`brand/ivygoo-wordmark${suffix}.png`, wordmark)
  }
  for (const size of [192, 512]) {
    const icon = render(mark, size)
    save(`icon-${size}x${size}.png`, icon)
    save(`ivygoo-icon-${size}.png`, icon)
  }
  const opaque = mark.replace(' rx="23"', '')
  save('apple-touch-icon.png', render(opaque, 180))
  const maskable = opaque.replace('<path ', '<path transform="translate(10 10) scale(.8)" ')
  save('icon-maskable-512x512.png', render(maskable, 512))
}
const source = readFileSync(resolve(root, 'og-image-source.svg'), 'utf8')
const social = source.replace('brand/ivygoo-horizontal.png', pngUrl(horizontal))
save('og-image.svg', social)
if (!process.argv.includes('--svg-only')) save('og-image.png', render(social, 1200))
