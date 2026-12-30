import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateXp } from '../dist/services/gamification.service.js'
import { calculateActivityXp } from '../dist/services/xpRewards.service.js'

test('higher scores earn more and zero scores receive no award', () => {
  for (const [source, cap] of [
    ['SAT_PRACTICE', 100],
    ['SPEAKING', 70],
    ['WRITING', 80],
  ]) {
    const award = (p) => calculateActivityXp({ source, accuracy: p, band: (p * 9) / 100, durationSec: 3600 })
    assert.equal(award(0), 0)
    assert.equal(award(50), Math.round(cap * 0.35))
    assert.equal(award(100), cap)
    for (let p = 1; p <= 100; p++) assert.ok(award(p) >= award(p - 1))
  }
})
test('test length scales XP, daily streak bonus is capped and only perfect scores get the bonus', () => {
  const award = (performancePercent, baseXp = 100, streak = 0) =>
    calculateXp({ difficulty: 'HARD', performancePercent, baseXp, streak })
  assert.equal(award(50), 35)
  assert.equal(award(80), 70)
  assert.equal(award(80, 50), 35)
  assert.equal(award(99.95), 100)
  assert.equal(award(100), 110)
  assert.equal(award(100, 100, 100), 130)
  assert.equal(award(0, 100, 100), 0)
})
