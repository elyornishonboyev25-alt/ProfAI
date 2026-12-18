import { lazy, memo, Suspense } from 'react'

type Drawing = { width: number; height: number; paths: { fill: string; d: string }[] }

// Preserve source lettering, compass, people, walls and geometry as native SVG
// paths. Load only the requested drawing; timer ticks never rebuild its paths.
function drawingComponent(load: () => Promise<{ default: Drawing }>) {
  return lazy(async () => {
    const { default: drawing } = await load()
    return { default: memo(function Drawing({ alt }: { alt: string }) {
      return <svg className="source-map-image" data-annotation-ignore="true" viewBox={`0 0 ${drawing.width} ${drawing.height}`}
        width={drawing.width} height={drawing.height} role="img" aria-label={alt} shapeRendering="crispEdges">
        <rect width={drawing.width} height={drawing.height} fill="white" />
        {drawing.paths.map(({ fill, d }) => <path key={fill} fill={fill} d={d} />)}
      </svg>
    }) }
  })
}

const BritishLibrary = drawingComponent(() => import('@/assets/ielts/british-library-paths.json'))
const CommunityCentre = drawingComponent(() => import('@/assets/ielts/community-centre-paths.json'))

export default memo(function SourceMapDrawing({ id, alt }: { id: string; alt: string }) {
  if (id === 'selmore') return <svg className="source-map-image" data-annotation-ignore="true"
    viewBox="0 0 763 460" width="763" height="460" role="img" aria-label={alt}>
    <defs><pattern id="selmore-tree-lines" width="3" height="3" patternUnits="userSpaceOnUse">
      <path d="M0 3L3 0" stroke="#475569" strokeWidth=".6" />
    </pattern></defs>
    <rect width="763" height="460" fill="white" />
    <g fill="none" stroke="#172637" strokeWidth="2">
      <path d="M236 2H42V457H465V386H646V141M646 123V76H464V2H290" />
      <path d="M464 238V250H354V297H464V325H338V398H464" strokeWidth="1.2" />
      <path d="M236 2V138H42M97 138V217M42 217H190V291H282V457M42 291H190M290 2V180H464V2M584 76V228H646" strokeWidth="1.2" strokeDasharray="5 4" />
    </g>
    <g fill="url(#selmore-tree-lines)" stroke="#475569" strokeWidth=".7">
      {[23, 59, 95, 131, 167, 203, 239, 275, 311, 347, 383, 419, 455].map(y => <circle key={y} cx={y > 200 ? 29 : 25} cy={y} r="7" />)}
    </g>
    <g fill="#172637" fontFamily="Arial, sans-serif" fontSize="16">
      <text x="105" y="71">CAFÉ</text><text x="499" y="262">GALLERY</text>
      <text x="367" y="277">ISSUE DESK</text>
      <text x="353" y="352">INFORMATION</text><text x="353" y="375">DESK</text>
      <text x="96" y="348">11…………</text><text x="63" y="252">12…………</text>
      <text x="63" y="186">13…………</text><text x="345" y="92">14…………</text>
      <text x="611" y="138">15…………</text>
    </g>
  </svg>
  const Map = id === 'british-library' ? BritishLibrary : CommunityCentre
  return <Suspense fallback={<div className="source-map-loading" role="status" aria-label="Loading map" />}><Map alt={alt} /></Suspense>
})
