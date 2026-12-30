// Give partial credit for each correct answer, with a larger share for mastery.
export const LINEAR_SHARE = 0.4
export function performanceShare(ratio: number) {
  const score = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0
  return score * (LINEAR_SHARE + (1 - LINEAR_SHARE) * score)
}
