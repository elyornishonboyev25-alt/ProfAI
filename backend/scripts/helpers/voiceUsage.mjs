// A transaction-local usage ledger for provider integration tests.
export function voiceUsageFixture() {
  const counts = new Map()
  const key = ({ userId, feature, period }) => JSON.stringify([userId, feature, period])
  return {
    findUnique: async ({ where }) => {
      const count = counts.get(key(where.userId_feature_period))
      return count === undefined ? null : { count }
    },
    upsert: async ({ where, create, update }) => {
      const id = key(where.userId_feature_period)
      const count = counts.has(id) ? counts.get(id) + update.count.increment : create.count
      counts.set(id, count)
      return { count }
    },
    updateMany: async ({ where, data }) => {
      const id = key(where)
      const count = counts.get(id)
      if (count === undefined || count < where.count.gte) return { count: 0 }
      counts.set(id, count - data.count.decrement)
      return { count: 1 }
    },
  }
}
