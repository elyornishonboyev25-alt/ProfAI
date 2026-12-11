/** Reserves the next rows while the existing tests stay interactive. */
export default function CatalogSkeleton({ count, columns, height }: {
  count: number; columns: number; height: number
}) {
  return <div className="catalog-skeleton-grid" aria-hidden="true" data-catalog-skeleton
    style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
    {Array.from({ length: count }, (_, index) => <div className="catalog-skeleton-card" key={index} style={{ height }}>
      <div className="catalog-skeleton-heading">
        <span className="catalog-skeleton-icon" />
        <div><span className="catalog-skeleton-title" /><span className="catalog-skeleton-subtitle" /></div>
      </div>
      <span className="catalog-skeleton-tag" />
      <span className="catalog-skeleton-score" />
      <span className="catalog-skeleton-line" />
      <span className="catalog-skeleton-action" />
    </div>)}
  </div>
}
