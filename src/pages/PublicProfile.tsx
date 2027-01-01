import { useCopy } from '@/i18n/interface'

import LearnerLevel from '@/components/profile/LearnerLevel'
import UiText from '@/components/common/UiText'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ProfileAvatar } from '@/components/profile/ProfileAvatar'
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Flame,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Star,
  X,
  Zap,
} from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { useBillingText } from '@/features/billing/copy'
import avatar from './hub/profile-avatar.webp'
import tests from './hub/public-tests.webp'
import score from './hub/public-score.webp'
import target from './hub/public-accuracy.webp'
import cup from './hub/public-rank.webp'
import school from './hub/public-campus.webp'
import crown from './hub/public-crown.webp'
import star from './hub/public-star.webp'
import gem from './hub/public-gem.webp'
import book from './hub/public-book.webp'
import '@/styles/public-profile.css'
import { ApiError } from '@/lib/apiClient'
import { fetchPublicProfile, type PublicProfilePayload } from '@/lib/profileApi'
import { formatUniversityRank, getUniversityBySlug } from '@/data/admission'

import AchievementCard from '@/components/achievements/AchievementCard'
import { TRACK_ORDER, TRACK_META } from '@/components/achievements/badgeMeta'
import { useAuthStore } from '@/store/authStore'

function Shell({
  children,
  onBack,
  backLabel,
}: {
  children: React.ReactNode
  onBack?: () => void
  backLabel?: string
}) {
  return (
    <div className="public-study">
      <div className="public-wrap">
        {onBack ? (
          <button onClick={onBack} className="public-back">
            <ArrowLeft className="h-3.5 w-3.5" /> <UiText text={backLabel ?? 'Back'} />
          </button>
        ) : null}
        {children}
      </div>
    </div>
  )
}

function Info({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="public-info flex flex-col items-center p-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
        {icon}
      </span>
      <h2 className="mt-3 text-xl font-black text-slate-900">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-slate-600">{text}</p>
    </div>
  )
}

export default function PublicProfile() {
  const { c: uiCopy, language } = useCopy()
  const t = useBillingText()
  const { nickname = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const returnTo = (location.state as { from?: string } | null)?.from
  const backPath = ['/community', '/community?mode=partner', '/account', '/leaderboard'].includes(
    returnTo ?? '',
  )
    ? returnTo!
    : null
  const user = useAuthStore((state) => state.user)
  const requestKey = JSON.stringify([user?.id, nickname])
  const [snapshot, setSnapshot] = useState<{ key: string; payload: PublicProfilePayload } | null>(null)
  const serverData = snapshot?.key === requestKey ? snapshot.payload : null
  const destination = backPath ?? (serverData?.profile.isSelf ? '/account' : '/explore')
  const shellBack = {
    onBack: () => navigate(destination),
    backLabel: destination.startsWith('/community')
      ? 'Back to Community'
      : destination === '/leaderboard'
        ? 'Back to leaderboard'
        : destination === '/account'
          ? t('Back to My Profile', 'Profilimga qaytish', 'Назад в мой профиль')
          : t('Back to Explore', 'Explore bo‘limiga qaytish', 'Назад к обзору'),
  }
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [error, setError] = useState<{ status: number; message: string } | null>(null)

  useEffect(() => {
    let active = true
    let requestVersion = 0
    setLoading(true)
    setError(null)
    setSnapshot(null)
    const refresh = () => {
      const version = ++requestVersion
      return fetchPublicProfile(nickname)
        .then((payload) => {
          if (!active || version !== requestVersion) return
          if (!payload?.profile || !payload.visibility || !Number.isFinite(payload.profile.xp)) {
            throw new Error(t('Please try again.', 'Qayta urinib ko‘ring.', 'Попробуйте ещё раз.'))
          }
          setSnapshot({ key: requestKey, payload })
          setError(null)
        })
        .catch((e) => {
          if (!active || version !== requestVersion) return
          const status = e instanceof ApiError ? e.status : 0
          setError({ status, message: e instanceof Error ? e.message : 'Could not load this profile.' })
        })
        .finally(() => active && version === requestVersion && setLoading(false))
    }
    const onRefresh = () => {
      void refresh()
    }
    void refresh()
    window.addEventListener('focus', onRefresh)
    window.addEventListener('smarttest:profile-updated', onRefresh)
    window.addEventListener('smarttest:badges-synced', onRefresh)
    window.addEventListener('smarttest:attempt-submitted', onRefresh)
    window.addEventListener('online', onRefresh)
    return () => {
      active = false
      window.removeEventListener('focus', onRefresh)
      window.removeEventListener('smarttest:profile-updated', onRefresh)
      window.removeEventListener('smarttest:badges-synced', onRefresh)
      window.removeEventListener('smarttest:attempt-submitted', onRefresh)
      window.removeEventListener('online', onRefresh)
    }
  }, [nickname, requestKey, reloadKey])

  // The public preview uses exactly the same server snapshot as every visitor.
  const data = serverData

  const targetUniversity = useMemo(
    () => (data?.university?.slug ? getUniversityBySlug(data.university.slug) : undefined),
    [data?.university?.slug],
  )

  const showcaseBadges = useMemo(() => {
    if (!data?.badges?.length) return []
    return [...data.badges].sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        TRACK_ORDER.indexOf(a.track) - TRACK_ORDER.indexOf(b.track) ||
        b.tier - a.tier,
    )
  }, [data?.badges])

  const xpBreakdown = useMemo(() => {
    const grouped = new Map<string, number>()
    ;(data?.xpBreakdown ?? []).forEach((item) => {
      const label =
        item.source === 'TEST'
          ? 'Tests'
          : item.source === 'DAILY_LOGIN'
            ? 'Daily login'
            : item.source.startsWith('VOCAB_') || item.source === 'STUDY_VOCABULARY'
              ? 'Vocabulary'
              : item.source === 'WRITING'
                ? 'Writing'
                : item.source === 'SPEAKING'
                  ? 'Speaking'
                  : item.source === 'DEVICE_HISTORY'
                    ? 'Saved practice'
                    : 'Learning activities'
      grouped.set(label, (grouped.get(label) ?? 0) + item.amount)
    })
    return [...grouped.entries()]
      .map(([label, amount]) => ({ label, amount }))
      .filter((item) => item.amount > 0)
      .sort((left, right) => right.amount - left.amount)
  }, [data?.xpBreakdown])

  if (loading) {
    return (
      <Shell {...shellBack}>
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      </Shell>
    )
  }

  if (error) {
    return (
      <Shell {...shellBack}>
        {error.status === 403 ? (
          <Info
            icon={<Lock className="h-6 w-6" />}
            title={uiCopy('This profile is private')}
            text="This learner has chosen to keep their profile hidden."
          />
        ) : (
          <div className="space-y-4">
            <Info
              icon={<AtSign className="h-6 w-6" />}
              title={
                error.status === 404 ? uiCopy('Profile not found') : uiCopy('Could not load this profile.')
              }
              text={error.message}
            />
            {error.status !== 404 ? (
              <button
                type="button"
                className="public-back"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                <UiText text="Try again" />
              </button>
            ) : null}
          </div>
        )}
      </Shell>
    )
  }

  if (!data) return null

  const p = data.profile
  const v = data.visibility

  const rank = v.showLeaderboard ? data.competitive : null
  const stats = v.showResults ? data.stats : null
  const university = v.showUniversity ? targetUniversity : undefined
  const badges = v.showBadges ? showcaseBadges : []
  const skills = data.skillAnalytics?.trackBreakdown.filter((metric) => metric.attempts > 0) ?? []
  const joined = new Date(p.memberSince).toLocaleDateString(language, { month: 'long', year: 'numeric' })
  return (
    <Shell {...shellBack}>
      <section className={p.premium ? 'public-intro premium-member-hero' : 'public-intro'}>
        <div className="public-avatar">
          {p.avatarUrl ? (
            <ProfileAvatar src={p.avatarUrl} name={p.nickname || nickname} alt="" />
          ) : (
            <img src={avatar} alt="" />
          )}
        </div>
        <div className="public-name">
          <h1>
            @{p.nickname || nickname}
            {p.premium && <img src={crown} alt="Premium" className="premium-identity-badge" />}
          </h1>
          <p>
            <span className={p.online ? 'online' : ''}>
              {p.online ? uiCopy('Online now') : uiCopy('Offline')}
            </span>{' '}
            · <UiText text="Member since" /> {joined}
          </p>
          {p.fieldOfStudy && <p>{p.fieldOfStudy}</p>}
          {p.bio && <p className="public-bio">{p.bio}</p>}
          <div className="public-chips">
            <Popup
              label={uiCopy('XP sources')}
              trigger={
                <>
                  <Zap />
                  {p.xp.toLocaleString(language)} XP
                </>
              }
            >
              <h2>
                <UiText text="XP sources" />
              </h2>
              <LearnerLevel xp={p.xp} />
              <strong>{p.xp.toLocaleString(language)} XP</strong>
              {xpBreakdown.map((item) => (
                <p key={item.label}>
                  <UiText text={item.label} /> <b>{item.amount.toLocaleString(language)} XP</b>
                </p>
              ))}
            </Popup>
            <span>
              <Flame />
              {p.streak} <UiText text="day streak" />
            </span>
            {p.country && (
              <span>
                <MapPin />
                {p.country}
              </span>
            )}
          </div>
        </div>
        {p.isSelf && (
          <button className="public-edit" onClick={() => navigate('/account')}>
            <Pencil />
            <UiText text="Edit profile" />
          </button>
        )}
      </section>
      {(stats || rank) && (
        <div className="public-stats">
          {stats && (
            <>
              <Kpi
                image={tests}
                label={uiCopy('Tests')}
                value={stats.totalAttempts.toLocaleString(language)}
              />
              <Kpi image={score} label={uiCopy('Avg Score')} value={stats.averageScore.toFixed(1) + '%'} />
              <Kpi image={target} label={uiCopy('Accuracy')} value={stats.averageAccuracy.toFixed(1) + '%'} />
            </>
          )}
          {rank && (
            <Kpi image={cup} label={uiCopy('Rank')} value={'#' + rank.rank}>
              <Popup
                label={uiCopy('Leaderboard')}
                trigger={
                  <span className="sr-only">
                    <UiText text="Leaderboard" />
                  </span>
                }
              >
                <h2>
                  <UiText text="Leaderboard" />
                </h2>
                <strong>#{rank.rank}</strong>
                <p>
                  {rank.divisionLabel} <UiText text="division" />
                </p>
                <p>
                  <UiText text="Ranking score" /> <b>{Math.round(rank.rankingScore)}</b>
                </p>
              </Popup>
            </Kpi>
          )}
        </div>
      )}
      <div className="public-data">
        {v.showResults && (
          <article className="public-panel public-skills">
            <h2>
              <UiText text="Skill averages" />
            </h2>
            {skills.length ? (
              <div>
                {skills.map((m) => (
                  <details key={m.key}>
                    <summary>
                      <span>
                        <UiText text={m.label} />
                      </span>
                      <progress
                        value={Math.min(100, Math.max(0, m.accuracy))}
                        max="100"
                        aria-label={uiCopy(m.label)}
                      />
                      <b>{Number(m.accuracy.toFixed(1))}%</b>
                    </summary>
                    <p>
                      {m.attempts} <UiText text={m.attempts === 1 ? 'attempt' : 'attempts'} /> ·{' '}
                      <UiText text="Skill power" /> {Math.round(m.skillPower)}
                    </p>
                  </details>
                ))}
              </div>
            ) : (
              <div className="public-empty">
                <img src={tests} alt="" />
                <b>
                  <UiText text="No scored practice yet" />
                </b>
                <p>
                  <UiText text="Completed IELTS and SAT results will appear here automatically." />
                </p>
              </div>
            )}
          </article>
        )}
        {(university || badges.length > 0) && (
          <div className="public-extra">
            {university && (
              <article className="public-panel public-university">
                <h2>
                  <UiText text="Dream university" />
                </h2>
                <button onClick={() => navigate('/admission/universities/' + university.slug)}>
                  <img src={school} alt="" />
                  <span>
                    <strong>{university.name}</strong>
                    <small>
                      <MapPin />
                      {university.city}, {university.country}
                    </small>
                    {typeof university.rank === 'number' && (
                      <span className="sr-only">{formatUniversityRank(university)}</span>
                    )}
                  </span>
                  <b>
                    <UiText text="View" />
                    <ArrowRight />
                  </b>
                </button>
              </article>
            )}
            {badges.length > 0 && (
              <article className="public-panel public-medals">
                <h2>
                  {t('Achievements', 'Yutuqlar', 'Достижения')}
                  <span className="sr-only">
                    <UiText text="Achievement badges" />
                  </span>
                </h2>
                <div>
                  {badges.map((b) => (
                    <Popup
                      key={b.id}
                      label={uiCopy(TRACK_META[b.track].title) + ' · ' + b.band}
                      trigger={
                        <>
                          <img
                            src={b.track.endsWith('OVERALL') ? gem : b.track.startsWith('SAT') ? book : star}
                            alt=""
                          />
                          {b.pinned && <Star className="public-pin" />}
                        </>
                      }
                    >
                      <AchievementCard track={b.track} band={b.band} tier={b.tier} pinned={b.pinned} compact>
                        {b.pinned && (
                          <span>
                            <UiText text="Pinned" />
                          </span>
                        )}
                      </AchievementCard>
                    </Popup>
                  ))}
                </div>
              </article>
            )}
          </div>
        )}
      </div>
    </Shell>
  )
}

function Kpi({
  image,
  label,
  value,
  children,
}: {
  image: string
  label: string
  value: string
  children?: ReactNode
}) {
  return (
    <div className="public-panel public-kpi surface-card p-4">
      <img src={image} alt="" />
      <span>{label}</span>
      <p>{value}</p>
      {children}
    </div>
  )
}

function Popup({ label, trigger, children }: { label: string; trigger: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { c } = useCopy()
  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        {trigger}
      </button>
      <dialog
        className="public-dialog"
        ref={dialog}
        aria-label={label}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close()
        }}
      >
        <div>
          <button className="public-close" aria-label={c('Close')} onClick={() => dialog.current?.close()}>
            <X />
          </button>
          {children}
        </div>
      </dialog>
    </>
  )
}
