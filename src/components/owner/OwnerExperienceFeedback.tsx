import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { apiClient } from '@/lib/apiClient'
import '@/styles/launch.css'
type Data = {
  total: number
  invited: number
  page: number
  distribution: { rating: number; count: number }[]
  items: {
    userId: string
    rating: number
    comment: string | null
    ratedAt: string
    feedbackTest: string
    user: { fullName: string; email: string }
  }[]
}
export default function OwnerExperienceFeedback() {
  const [data, setData] = useState<Data | null>(null),
    [page, setPage] = useState(1),
    [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setError('')
    void apiClient
      .get<Data>(`/billing/welcome/owner/feedback?page=${page}`)
      .then((v) => {
        if (active) setData(v)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [page])
  if (error) return <p role="alert">{error}</p>
  if (!data) return <p role="status">Loading feedback…</p>
  const average = data.total
    ? data.distribution.reduce((sum, r) => sum + r.rating * r.count, 0) / data.total
    : 0
  return (
    <section className="launch-owner-feedback">
      <h2>User Feedback</h2>
      <div className="launch-owner-feedback-summary">
        <div>
          <Star fill="#edb94c" color="#c58a25" />
          <strong>{data.total ? average.toFixed(1) : '—'} / 5</strong>
          <p>
            {data.total} ratings · {data.invited} invited
          </p>
        </div>
        <div>
          {[5, 4, 3, 2, 1].map((n) => {
            const count = data.distribution.find((r) => r.rating === n)?.count ?? 0
            return (
              <div className="launch-feedback-bar" key={n}>
                <span>{n} ★</span>
                <i>
                  <b style={{ width: `${data.total ? (count / data.total) * 100 : 0}%` }} />
                </i>
                <span>{count}</span>
              </div>
            )
          })}
        </div>
      </div>
      {data.items.length === 0 ? (
        <p>No submitted ratings yet.</p>
      ) : (
        data.items.map((item) => (
          <article key={item.userId}>
            <div>
              <strong>{item.user.fullName}</strong>
              <small>
                {item.user.email} · {new Date(item.ratedAt).toLocaleDateString()}
              </small>
            </div>
            <span className="launch-owner-star">
              {'★'.repeat(item.rating)}
              {'☆'.repeat(5 - item.rating)}
            </span>
            <p>{item.feedbackTest}</p>
            {item.comment && <blockquote>{item.comment}</blockquote>}
          </article>
        ))
      )}
      <div className="launch-owner-pages">
        <button disabled={page === 1} onClick={() => setPage((v) => v - 1)}>
          Previous
        </button>
        <span>
          {page} / {Math.max(1, Math.ceil(data.total / 25))}
        </span>
        <button disabled={page * 25 >= data.total} onClick={() => setPage((v) => v + 1)}>
          Next
        </button>
      </div>
    </section>
  )
}
