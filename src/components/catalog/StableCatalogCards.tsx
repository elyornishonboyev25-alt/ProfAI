import { Children, cloneElement, Fragment, isValidElement, memo, type ReactNode } from 'react'

const StableCard = memo(function StableCard({ children }: { children: ReactNode; revision: object }) {
  return children
}, (before, after) => before.revision === after.revision)

/** Preserve existing card subtrees when a batch appends new keyed articles.
 * A new renderer, item list or filter revision still updates every card. */
export function stableCatalogCards(node: ReactNode, revision: object): ReactNode {
  if (Array.isArray(node)) return Children.map(node, child => stableCatalogCards(child, revision))
  if (!isValidElement<{ children?: ReactNode }>(node)) return node
  if (node.type === 'article' && node.key !== null) {
    return <StableCard key={node.key} revision={revision}>{node}</StableCard>
  }
  if ((typeof node.type === 'string' || node.type === Fragment) && node.props.children !== undefined) {
    return cloneElement(node, {}, stableCatalogCards(node.props.children, revision))
  }
  return node
}
