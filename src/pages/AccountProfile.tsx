import defaultAvatar from './hub/profile-avatar.webp'
import handle from './hub/profile-handle.webp'
import card from './hub/profile-card.webp'
import lock from './hub/profile-lock.webp'
import trophy from './hub/cup.webp'
import friends from './hub/community.webp'
import goal from './hub/coach-results.webp'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'
import { isPremiumUser } from '@/utils/premiumAccess'
import { useAccountAccess } from '@/features/billing/useAccountAccess'
import CrownBadge from '@/components/fx/CrownBadge'
import LearnerLevel from '@/components/profile/LearnerLevel'
import { normalizeSATScore as normalizeSatScore, SAT_TARGET_SCORE_MIN } from '@/features/sat/scoreGoals'
import UiText from '@/components/common/UiText'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Send,
  MonitorSmartphone,
  Trophy,
  Settings,
  Phone,
  Globe,
  Copy,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  GraduationCap,
  Loader2,
  LogOut,
  Lock,
  Mail,
  Pencil,
  Search,
  ShieldAlert,
  ShieldCheck,
  Target,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore, type AuthState } from '@/store/authStore'
import { useToastStore, type ToastState } from '@/store/toastStore'
import {
  fetchAccount,
  removeAvatar,
  updateAccount,
  uploadAvatar,
  type AccountProfileFields,
  type ExamTargetKey,
} from '@/lib/profileApi'
import { setNickname as apiSetNickname, checkNicknameAvailable } from '@/lib/speakingApi'
import { compressImageToDataUrl } from '@/utils/imageCompress'
import { apiClient } from '@/lib/apiClient'
import { formatUniversityRank, getUniversityBySlug } from '@/data/admission'
import { CountUp } from '@/components/fx'
import BadgeShelf from '@/components/achievements/BadgeShelf'
import DeleteAccountDialog from '@/components/profile/DeleteAccountDialog'
import TelegramAccountCard from '@/components/profile/TelegramAccountCard'
import AccountDevices from '@/components/profile/AccountDevices'
import { ProfileAvatar } from '@/components/profile/ProfileAvatar'
import { setFlashToast } from '@/utils/authFlash'
import { purgeAccountClientData } from '@/utils/purgeAccountClientData'
import { POPULAR_STUDY_FIELDS, WORLD_COUNTRIES } from '@/data/countries'
import { hasOwnerAccess } from '@/utils/ownerAccess'
import '@/styles/account-profile.css'

const NICKNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,19}$/
const PROFILE_SECTIONS = [
  { id: 'identity', icon: UserRound, label: 'Profile' },
  { id: 'targets', icon: Target, label: 'Study targets' },
  { id: 'privacy', icon: Lock, label: 'Privacy' },
  { id: 'referral', icon: Send, label: 'Invite & Telegram' },
  { id: 'devices', icon: MonitorSmartphone, label: 'Devices' },
  { id: 'achievements', icon: Trophy, label: 'Achievements' },
  { id: 'danger', icon: Settings, label: 'Account' },
] as const

function parseTargetCountries(value: string) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 5)
}

const EMPTY_PROFILE: AccountProfileFields = {
  gender: null,
  gradeLevel: null,
  phone: '',
  country: '',
  timezone: '',
  targetExam: 'BOTH',
  targetScore: '',
  examDate: '',
  targetCountries: [],
  currentIeltsScore: null,
  targetIeltsScore: null,
  currentSatScore: null,
  targetSatScore: null,
  dailyStudyHours: null,
  onboardingCompletedAt: null,
  bio: '',
  fieldOfStudy: '',
  gpa: '',
  degreeLevel: 'bachelor',
  budgetUsd: null,
  targetUniversitySlug: null,
  isPublic: true,
  showResults: true,
  showLeaderboard: true,
  showUniversity: true,
  showBadges: true,
}

const PRIVACY_TOGGLES: { key: keyof AccountProfileFields; label: string; detail: string }[] = [
  {
    key: 'isPublic',
    label: 'Public profile',
    detail: 'Let other learners find and view your profile by nickname.',
  },
  {
    key: 'showResults',
    label: 'Show results & skill chart',
    detail: 'Display your skill averages and accuracy on your public profile.',
  },
  {
    key: 'showLeaderboard',
    label: 'Show leaderboard rank',
    detail: 'Reveal your competitive rank and division to visitors.',
  },
  {
    key: 'showUniversity',
    label: 'Show target university',
    detail: 'Show the university you are aiming for.',
  },
  { key: 'showBadges', label: 'Show badges', detail: 'Display all your earned achievement badges.' },
]

function PrivacyToggle({
  label,
  detail,
  enabled,
  onToggle,
  disabled,
}: {
  label: string
  detail: string
  enabled: boolean
  disabled: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className="account-profile-privacy-toggle flex w-full items-start justify-between gap-3 rounded-xl border border-blue-200 bg-white/90 px-3 py-2.5 text-left"
      aria-pressed={enabled}
    >
      <div>
        <p className="text-sm font-semibold text-slate-900">
          <UiText text={label} />
        </p>
        <p className="mt-0.5 text-xs leading-5 text-slate-600">
          <UiText text={detail} />
        </p>
      </div>
      <span
        className={`mt-0.5 inline-flex h-6 min-w-[2.7rem] items-center rounded-full border px-1 transition ${
          enabled
            ? 'justify-end border-emerald-300 bg-emerald-100'
            : 'justify-start border-slate-300 bg-slate-100'
        }`}
      >
        <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
      </span>
    </button>
  )
}

function CountryPicker({ value, onChange }: { value: string; onChange: (country: string) => void }) {
  const { c: uiCopy } = useCopy()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState(value)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const normalizedQuery = query.trim().toLocaleLowerCase('en')
  const visibleCountries = useMemo(
    () =>
      WORLD_COUNTRIES.filter(
        (option) => !normalizedQuery || option.name.toLocaleLowerCase('en').includes(normalizedQuery),
      ),
    [normalizedQuery],
  )
  const selected = WORLD_COUNTRIES.find(
    (option) => option.name.toLocaleLowerCase('en') === value.trim().toLocaleLowerCase('en'),
  )

  useEffect(() => {
    if (!open) setQuery(value)
  }, [open, value])

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const choose = (country: string) => {
    onChange(country)
    setQuery(country)
    setOpen(false)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
      setQuery(value)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((index) => Math.max(0, Math.min(visibleCountries.length - 1, index + delta)))
      return
    }
    if (event.key === 'Enter' && open && visibleCountries[activeIndex]) {
      event.preventDefault()
      choose(visibleCountries[activeIndex].name)
    }
  }

  return (
    <div ref={rootRef} className="relative mt-1">
      <span
        className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-base"
        aria-hidden="true"
      >
        {selected?.flag ?? '🌍'}
      </span>
      <input
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value)
          onChange(event.target.value)
          setOpen(true)
          setActiveIndex(0)
        }}
        onKeyDown={onKeyDown}
        className="input w-full !pl-10 !pr-11"
        placeholder={uiCopy('Start typing a country...')}
        autoComplete="off"
        role="combobox"
        aria-label={uiCopy('Country')}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
      />
      <button
        type="button"
        onClick={() => {
          setOpen((current) => !current)
          if (!open) {
            setQuery('')
            setActiveIndex(0)
          }
        }}
        className="absolute right-1.5 top-1/2 z-10 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        aria-label={open ? 'Close country list' : 'Open country list'}
        aria-controls={listId}
        aria-expanded={open}
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.4rem)] z-[80] overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_22px_55px_rgba(15,23,42,0.24)]">
          <div className="flex items-center gap-2 border-b border-slate-100 px-2 pb-2 text-xs font-semibold text-slate-500">
            <Search className="h-3.5 w-3.5" /> <UiText text={'Select your country'} />{' '}
          </div>
          <ul id={listId} role="listbox" className="mt-1 max-h-56 overflow-y-auto overscroll-contain">
            {visibleCountries.map((option, index) => (
              <li key={option.code} role="option" aria-selected={option.name === value}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(option.name)}
                  className={`flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold transition ${index === activeIndex ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}
                >
                  <span className="text-base" aria-hidden="true">
                    {option.flag}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option.name}</span>
                  {option.name === value ? <Check className="h-4 w-4 text-emerald-500" /> : null}
                </button>
              </li>
            ))}
            {!visibleCountries.length ? (
              <li className="px-3 py-5 text-center text-xs font-medium text-slate-500">
                {' '}
                <UiText text={'No country found'} />{' '}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export default function AccountProfile() {
  const { c: uiCopy } = useCopy()
  const location = useLocation()
  const navigate = useNavigate()
  const user = useAuthStore((state: AuthState) => state.user)
  const access = useAccountAccess()
  const premiumMember = isPremiumUser(access ? { ...user, access } : user)
  const setUserNickname = useAuthStore((state) => state.setUserNickname)
  const setUserAvatar = useAuthStore((state) => state.setUserAvatar)
  const setUserFullName = useAuthStore((state) => state.setUserFullName)
  const refreshToken = useAuthStore((state: AuthState) => state.refreshToken)
  const clearSession = useAuthStore((state: AuthState) => state.clearSession)
  const pushToast = useToastStore((state: ToastState) => state.pushToast)

  const [form, setForm] = useState<AccountProfileFields>(EMPTY_PROFILE)
  const [targetCountriesDraft, setTargetCountriesDraft] = useState('')
  const t = useBillingText()
  const hash = location.hash === '#telegram' ? 'referral' : location.hash.slice(1)
  const activeSection = PROFILE_SECTIONS.find((item) => item.id === hash)?.id ?? 'identity'
  const [privacyBusy, setPrivacyBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const signup = new URL('/register', window.location.origin).href
  const inviteField = useRef<HTMLInputElement>(null)
  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(signup)
      setCopied(true)
    } catch {
      inviteField.current?.select()
      pushToast({
        type: 'error',
        title: t('Copy the selected link', 'Belgilangan havolani nusxalang', 'Скопируйте выделенную ссылку'),
        message: signup,
      })
    }
  }
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null)
  const [googleAvatarUrl, setGoogleAvatarUrl] = useState<string | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const nameEditRef = useRef<HTMLButtonElement>(null)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [nameError, setNameError] = useState('')

  const closeNameEditor = () => {
    setEditingName(false)
    setNameError('')
    requestAnimationFrame(() => nameEditRef.current?.focus())
  }

  const saveName = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (savingName) return
    const fullName = nameDraft.trim()
    if (fullName.length < 2 || fullName.length > 120) {
      setNameError('Use 2 to 120 characters for your name.')
      return
    }
    if (fullName === user?.fullName) {
      closeNameEditor()
      return
    }
    setSavingName(true)
    setNameError('')
    try {
      const result = await updateAccount({ fullName })
      setUserFullName(result.fullName ?? fullName)
      closeNameEditor()
      pushToast({ type: 'success', title: 'Name updated', message: 'Your name has been saved.' })
    } catch (error) {
      setNameError(error instanceof Error ? error.message : 'Could not save your name. Please try again.')
    } finally {
      setSavingName(false)
    }
  }

  const savedNickname = user?.nickname ?? ''
  const [nicknameDraft, setNicknameDraft] = useState(savedNickname)
  const [nickStatus, setNickStatus] = useState<
    'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'error'
  >('idle')
  const [nicknameCheckAttempt, setNicknameCheckAttempt] = useState(0)
  const [savingNickname, setSavingNickname] = useState(false)
  const nickDebounce = useRef<number | null>(null)

  // Load the permanently-stored profile from the backend.
  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError(false)
    fetchAccount()
      .then((data) => {
        if (!active) return
        setForm({ ...EMPTY_PROFILE, ...data.profile })
        setTargetCountriesDraft((data.profile.targetCountries ?? []).join(', '))
        setAvatarUrl(data.avatarUrl)
        setGoogleAvatarUrl(data.googleAvatarUrl)
        useAuthStore.getState().updateUserProgress({ xp: data.xp, level: data.level })
        setUserAvatar(data.avatarUrl)
        setUserFullName(data.fullName)
        if (data.nickname) {
          setUserNickname(data.nickname)
          setNicknameDraft(data.nickname)
        }
      })
      .catch(() => {
        if (!active) return
        setLoadError(true)
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [loadAttempt, setUserAvatar, setUserFullName, setUserNickname])

  useEffect(() => {
    setNicknameDraft(savedNickname)
  }, [savedNickname])

  // Live nickname availability check.
  useEffect(() => {
    let cancelled = false
    if (nickDebounce.current) window.clearTimeout(nickDebounce.current)
    const v = nicknameDraft.trim()
    if (!v || v === savedNickname) {
      setNickStatus('idle')
      return
    }
    if (!NICKNAME_RE.test(v)) {
      setNickStatus('invalid')
      return
    }
    setNickStatus('checking')
    nickDebounce.current = window.setTimeout(async () => {
      try {
        const ok = await checkNicknameAvailable(v)
        if (!cancelled) setNickStatus(ok ? 'available' : 'taken')
      } catch {
        if (!cancelled) setNickStatus('error')
      }
    }, 450)
    return () => {
      cancelled = true
      if (nickDebounce.current) window.clearTimeout(nickDebounce.current)
    }
  }, [nicknameDraft, savedNickname, nicknameCheckAttempt])

  const completion = useMemo(() => {
    const fields = [
      form.country,
      form.targetScore,
      form.examDate,
      form.fieldOfStudy,
      form.gpa,
      form.phone,
      avatarUrl,
      savedNickname,
    ]
    const filled = fields.filter((v) => (v ?? '').toString().trim().length > 0).length
    return Math.round((filled / fields.length) * 100)
  }, [form, avatarUrl, savedNickname])

  const targetUniversity = form.targetUniversitySlug
    ? getUniversityBySlug(form.targetUniversitySlug)
    : undefined

  const updateField = <K extends keyof AccountProfileFields>(key: K, value: AccountProfileFields[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const saveProfile = async () => {
    if (loading || loadError || saving) return
    setSaving(true)
    try {
      const patch =
        activeSection === 'identity'
          ? {
              gender: form.gender,
              gradeLevel: form.gradeLevel,
              phone: form.phone,
              country: form.country,
              timezone: form.timezone,
            }
          : {
              targetExam: form.targetExam,
              targetScore: form.targetScore,
              examDate: form.examDate,
              targetCountries: form.targetCountries,
              currentIeltsScore: form.currentIeltsScore,
              targetIeltsScore: form.targetIeltsScore,
              currentSatScore: form.currentSatScore,
              targetSatScore: form.targetSatScore,
              dailyStudyHours: form.dailyStudyHours,
              bio: form.bio,
              fieldOfStudy: form.fieldOfStudy,
              gpa: form.gpa,
              degreeLevel: form.degreeLevel,
              budgetUsd: form.budgetUsd,
            }
      const res = await updateAccount(patch)
      setForm((prev) => {
        const next = { ...prev }
        for (const key of Object.keys(patch) as (keyof AccountProfileFields)[]) {
          if (prev[key] === form[key] && res.profile[key] !== undefined)
            Object.assign(next, { [key]: res.profile[key] })
        }
        return next
      })
      pushToast({
        type: 'success',
        title: 'Profile saved',
        message: 'Your profile is stored on your account and synced across devices.',
      })
    } catch (e) {
      pushToast({
        type: 'error',
        title: 'Could not save',
        message: e instanceof Error ? e.message : 'Please try again.',
      })
    } finally {
      setSaving(false)
    }
  }

  const toggleFlag = async (key: keyof AccountProfileFields) => {
    if (privacyBusy) return
    setPrivacyBusy(true)
    const next = !form[key]
    setForm((prev) => ({ ...prev, [key]: next }))
    try {
      await updateAccount({ [key]: next } as Partial<AccountProfileFields>)
    } catch {
      setForm((prev) => ({ ...prev, [key]: !next }))
      pushToast({
        type: 'error',
        title: 'Could not update',
        message: 'Privacy setting was not saved. Try again.',
      })
    } finally {
      setPrivacyBusy(false)
    }
  }

  const onPickAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadingAvatar(true)
    try {
      const dataUrl = await compressImageToDataUrl(file, { size: 256 })
      const res = await uploadAvatar(dataUrl)
      setAvatarUrl(res.avatarUrl)
      setUserAvatar(res.avatarUrl)
      pushToast({ type: 'success', title: 'Photo updated', message: 'Your profile photo has been saved.' })
    } catch (e) {
      pushToast({
        type: 'error',
        title: 'Upload failed',
        message: e instanceof Error ? e.message : 'Choose a smaller image and try again.',
      })
    } finally {
      setUploadingAvatar(false)
    }
  }

  const onRemoveAvatar = async () => {
    setUploadingAvatar(true)
    try {
      await removeAvatar()
      const account = await fetchAccount()
      setAvatarUrl(account.avatarUrl)
      setUserAvatar(account.avatarUrl)
    } catch {
      pushToast({ type: 'error', title: 'Could not remove', message: 'Try again.' })
    } finally {
      setUploadingAvatar(false)
    }
  }

  const saveNickname = async () => {
    const value = nicknameDraft.trim()
    if (!NICKNAME_RE.test(value) || nickStatus !== 'available') return
    setSavingNickname(true)
    try {
      await apiSetNickname(value)
      setUserNickname(value)
      setNickStatus('idle')
      pushToast({ type: 'success', title: 'Nickname saved', message: 'Your public handle has been updated.' })
    } catch (e) {
      pushToast({
        type: 'error',
        title: 'Could not save',
        message: e instanceof Error ? e.message : 'That nickname may be taken.',
      })
    } finally {
      setSavingNickname(false)
    }
  }

  const signOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      if (refreshToken) await apiClient.post('/auth/logout', { refreshToken })
    } catch {
      // A local sign-out must still succeed if the API is temporarily offline.
    } finally {
      clearSession()
      window.location.replace('/login')
    }
  }

  const deleteAccount = async (payload: { email: string; confirmation: 'DELETE' }) => {
    if (deletingAccount) return
    setDeletingAccount(true)
    try {
      await apiClient.delete('/auth/account', { body: payload })
      clearSession()
      if (user?.id) purgeAccountClientData(user.id)
      setFlashToast({
        type: 'success',
        title: 'Account deleted',
        message: 'Your Ivygoo account and personal learning data were permanently removed.',
      })
      window.location.replace('/login')
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Account was not deleted',
        message: error instanceof Error ? error.message : 'Please verify the confirmation and try again.',
      })
      setDeletingAccount(false)
    }
  }

  const saveButton = (
    <button type="submit" className="me-primary" disabled={saving}>
      {saving ? <Loader2 className="animate-spin" /> : <Check />}
      <UiText text="Save profile" />
    </button>
  )
  return (
    <div className="me-page">
      <main className="me-wrap">
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPickAvatar} />

        <Link className="me-back" to="/explore">
          <ArrowLeft />
          {t('Back to Explore', 'Explore bo‘limiga qaytish', 'Назад к обзору')}
        </Link>
        <header className="me-top">
          <div className="me-avatar">
            {avatarUrl ? (
              <ProfileAvatar
                src={avatarUrl}
                name={user?.fullName}
                alt={uiCopy('Profile')}
                className="me-photo"
              />
            ) : (
              <img src={defaultAvatar} alt="" />
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploadingAvatar}
              className="me-camera"
              aria-label={uiCopy('Change photo')}
              title={uiCopy('Change photo')}
            >
              {uploadingAvatar ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
            </button>
          </div>
          <div className="me-name">
            {editingName ? (
              <form
                onSubmit={saveName}
                className="mx-auto max-w-lg lg:mx-0"
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !savingName) {
                    event.preventDefault()
                    closeNameEditor()
                  }
                }}
              >
                <label htmlFor="profile-full-name" className="sr-only">
                  <UiText text={'Full name'} />
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="profile-full-name"
                    autoFocus
                    autoComplete="name"
                    value={nameDraft}
                    onChange={(event) => {
                      setNameDraft(event.target.value)
                      setNameError('')
                    }}
                    maxLength={120}
                    disabled={savingName}
                    aria-invalid={Boolean(nameError)}
                    aria-describedby={nameError ? 'profile-name-error' : undefined}
                    className="input min-w-0 flex-1 !text-xl font-bold"
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    aria-label={uiCopy('Save name')}
                    title={uiCopy('Save name')}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 transition hover:bg-blue-100 disabled:opacity-60"
                  >
                    {savingName ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={savingName}
                    onClick={closeNameEditor}
                    aria-label={uiCopy('Cancel name editing')}
                    title={uiCopy('Cancel')}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {nameError ? (
                  <p id="profile-name-error" role="alert" className="mt-2 text-sm text-red-600">
                    <UiText text={nameError} />
                  </p>
                ) : null}
              </form>
            ) : (
              <div className="flex items-center justify-start gap-2">
                <h1 className="min-w-0 break-words text-3xl font-black tracking-tight text-slate-900">
                  {user?.fullName ?? <UiText text={'Learner'} />}
                </h1>
                <button
                  ref={nameEditRef}
                  type="button"
                  disabled={loading || loadError}
                  onClick={() => {
                    setNameDraft(user?.fullName ?? '')
                    setNameError('')
                    setEditingName(true)
                  }}
                  aria-label={uiCopy('Edit full name')}
                  title={uiCopy('Edit name')}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-blue-50 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:opacity-50"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            )}

            <p>{savedNickname ? '@' + savedNickname : uiCopy('My Profile')}</p>
          </div>
          <div className="me-actions">
            <Link to="/profile" className="me-silver">
              <BarChart3 />
              {t('My results', 'Natijalarim', 'Результаты')}
            </Link>
            <button
              className="me-primary"
              disabled={!savedNickname}
              onClick={() => navigate('/u/' + savedNickname, { state: { from: '/account' } })}
              title={savedNickname ? undefined : uiCopy('Public nickname')}
            >
              <UiText text="View public profile" />
              <ArrowUpRight />
            </button>
          </div>
        </header>
        {loading ? (
          <div className="mt-6 flex items-center justify-center py-16 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : loadError ? (
          <section className="surface-card mt-6 p-8" role="alert">
            <h2 className="text-xl font-bold">
              <UiText text="Unable to load your saved profile." />
            </h2>
            <p className="my-4 text-slate-600">
              <UiText text="Your saved information is unchanged. Please try again." />
            </p>
            <button className="liquid-button primary" onClick={() => setLoadAttempt((value) => value + 1)}>
              <UiText text="Try again" />
            </button>
          </section>
        ) : (
          <>
            <nav className="me-tabs" aria-label={uiCopy('Profile sections')}>
              {PROFILE_SECTIONS.map(({ id, label, icon: Icon }) => (
                <Link
                  key={id}
                  to={{ pathname: location.pathname, search: location.search, hash: '#' + id }}
                  aria-current={id === activeSection ? 'page' : undefined}
                >
                  <Icon />
                  <UiText text={label} />
                </Link>
              ))}
            </nav>
            <div className="me-content" key={activeSection}>
              {activeSection === 'identity' && (
                <section className="me-grid">
                  <article className="me-panel me-nick">
                    <h2>
                      <UiText text="Public nickname" />
                    </h2>
                    <img src={handle} alt="" />
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (!savingNickname) void saveNickname()
                      }}
                    >
                      <div className="me-handle">
                        <span className="text-lg font-bold text-blue-500">@</span>
                        <input
                          disabled={savingNickname}
                          value={nicknameDraft}
                          aria-label={uiCopy('Public nickname')}
                          onChange={(e) => setNicknameDraft(e.target.value.replace(/\s/g, ''))}
                          placeholder="your_handle"
                          maxLength={20}
                          className="w-full bg-transparent py-2.5 text-sm font-semibold text-slate-900 outline-none"
                        />
                        {nickStatus === 'checking' ? (
                          <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                        ) : null}

                        {nickStatus === 'available' || (savedNickname && savedNickname === nicknameDraft) ? (
                          <Check className="me-valid" />
                        ) : null}
                      </div>
                      <button
                        type="submit"
                        className="me-silver"
                        disabled={savingNickname || nickStatus !== 'available'}
                      >
                        {savingNickname && <Loader2 className="animate-spin" />}
                        <UiText text="Save nickname" />
                      </button>
                    </form>
                    {nickStatus === 'taken' ? (
                      <p className="mt-1.5 text-xs font-medium text-error-600">
                        {' '}
                        <UiText text={'Already taken — try another.'} />{' '}
                      </p>
                    ) : null}
                    {nickStatus === 'invalid' ? (
                      <p className="mt-1.5 text-xs font-medium text-error-600">
                        {' '}
                        <UiText
                          text={'3–20 chars: letters, numbers or underscore, starting with a letter.'}
                        />{' '}
                      </p>
                    ) : null}
                    {nickStatus === 'error' ? (
                      <p className="mt-1.5 text-xs font-medium text-error-600">
                        <UiText text={'Could not check this nickname.'} />{' '}
                        <button
                          type="button"
                          onClick={() => setNicknameCheckAttempt((attempt) => attempt + 1)}
                          className="font-bold underline"
                        >
                          <UiText text={'Try again'} />
                        </button>
                      </p>
                    ) : null}
                  </article>
                  <form
                    className="me-panel me-personal"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void saveProfile()
                    }}
                  >
                    <h2>
                      <img src={card} alt="" />
                      {t('Personal details', 'Shaxsiy ma’lumotlar', 'Личные данные')}
                    </h2>
                    <div className="me-fields">
                      <label className="text-sm font-medium text-slate-700">
                        <Phone />
                        <UiText text={'Phone'} />{' '}
                        <input
                          value={form.phone ?? ''}
                          onChange={(e) => updateField('phone', e.target.value)}
                          className="input mt-1"
                          placeholder="+998 ..."
                        />
                      </label>
                      <div className="text-sm font-medium text-slate-700">
                        <span>
                          <Globe /> <UiText text={'Country'} />{' '}
                        </span>
                        <CountryPicker
                          value={form.country ?? ''}
                          onChange={(country) => updateField('country', country)}
                        />
                      </div>
                      <label className="text-sm font-medium text-slate-700">
                        <GraduationCap />
                        <UiText text={'Grade level'} />{' '}
                        <input
                          value={form.gradeLevel ?? ''}
                          onChange={(e) => updateField('gradeLevel', e.target.value)}
                          className="input mt-1"
                          placeholder={uiCopy('11th grade / Gap year')}
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UserRound />
                        <UiText text={'Profile style'} />{' '}
                        <select
                          value={form.gender ?? 'PREFER_NOT_TO_SAY'}
                          onChange={(e) => updateField('gender', e.target.value)}
                          className="input mt-1"
                        >
                          <option value="FEMALE">
                            {' '}
                            <UiText text={'Girl'} />{' '}
                          </option>
                          <option value="MALE">
                            {' '}
                            <UiText text={'Boy'} />{' '}
                          </option>
                          <option value="PREFER_NOT_TO_SAY">
                            {' '}
                            <UiText text={'Prefer not to say'} />{' '}
                          </option>
                        </select>
                      </label>
                    </div>
                    {saveButton}
                  </form>
                </section>
              )}
              {activeSection === 'targets' && (
                <>
                  <form
                    className="me-panel me-study"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void saveProfile()
                    }}
                  >
                    <h2>
                      <img src={goal} alt="" />
                      <UiText text="Study targets" />
                    </h2>
                    <div className="me-fields">
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Target exam'} />{' '}
                        <select
                          value={form.targetExam ?? 'BOTH'}
                          onChange={(e) => updateField('targetExam', e.target.value as ExamTargetKey)}
                          className="input mt-1"
                        >
                          <option value="BOTH">IELTS + SAT</option>
                          <option value="IELTS">IELTS</option>
                          <option value="SAT">SAT</option>
                        </select>
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Target score'} />{' '}
                        <input
                          value={form.targetScore ?? ''}
                          onChange={(e) => updateField('targetScore', e.target.value)}
                          className="input mt-1"
                          placeholder="IELTS 7.5 / SAT 1450"
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Exam date'} />{' '}
                        <input
                          type="date"
                          value={form.examDate ?? ''}
                          onChange={(e) => updateField('examDate', e.target.value)}
                          className="input mt-1"
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Daily study hours'} />{' '}
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={form.dailyStudyHours ?? ''}
                          onChange={(e) =>
                            updateField('dailyStudyHours', e.target.value ? Number(e.target.value) : null)
                          }
                          className="input mt-1"
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Current IELTS'} />{' '}
                        <input
                          type="number"
                          min={0}
                          max={9}
                          step={0.5}
                          value={form.currentIeltsScore ?? ''}
                          onChange={(e) =>
                            updateField('currentIeltsScore', e.target.value ? Number(e.target.value) : null)
                          }
                          className="input mt-1"
                          placeholder={uiCopy('N/A — not taken yet')}
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Target IELTS'} />{' '}
                        <input
                          type="number"
                          min={0}
                          max={9}
                          step={0.5}
                          value={form.targetIeltsScore ?? ''}
                          onChange={(e) =>
                            updateField('targetIeltsScore', e.target.value ? Number(e.target.value) : null)
                          }
                          className="input mt-1"
                          placeholder="7.5"
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Current SAT'} />{' '}
                        <input
                          type="number"
                          min={400}
                          max={1600}
                          step={10}
                          value={form.currentSatScore ?? ''}
                          onChange={(e) =>
                            updateField('currentSatScore', e.target.value ? Number(e.target.value) : null)
                          }
                          onBlur={() =>
                            form.currentSatScore !== null &&
                            updateField('currentSatScore', normalizeSatScore(form.currentSatScore))
                          }
                          className="input mt-1"
                          placeholder={uiCopy('N/A — not taken yet')}
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Target SAT'} />{' '}
                        <input
                          type="number"
                          min={SAT_TARGET_SCORE_MIN}
                          max={1600}
                          step={10}
                          value={form.targetSatScore ?? ''}
                          onChange={(e) =>
                            updateField('targetSatScore', e.target.value ? Number(e.target.value) : null)
                          }
                          onBlur={() =>
                            form.targetSatScore !== null &&
                            updateField('targetSatScore', normalizeSatScore(form.targetSatScore, true))
                          }
                          className="input mt-1"
                          placeholder="1450"
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                        <UiText text={'Target countries'} />{' '}
                        <input
                          value={targetCountriesDraft}
                          onChange={(e) => {
                            setTargetCountriesDraft(e.target.value)
                            updateField('targetCountries', parseTargetCountries(e.target.value))
                          }}
                          onBlur={() =>
                            setTargetCountriesDraft(parseTargetCountries(targetCountriesDraft).join(', '))
                          }
                          className="input mt-1"
                          placeholder={uiCopy('United States, United Kingdom, Canada')}
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Field of study'} />{' '}
                        <input
                          list="account-study-field-options"
                          value={form.fieldOfStudy ?? ''}
                          onChange={(e) => updateField('fieldOfStudy', e.target.value)}
                          className="input mt-1"
                          placeholder={uiCopy('Type or choose a field...')}
                          autoComplete="off"
                        />
                        <datalist id="account-study-field-options">
                          {POPULAR_STUDY_FIELDS.map((field) => (
                            <option key={field} value={field} />
                          ))}
                        </datalist>
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        GPA
                        <input
                          value={form.gpa ?? ''}
                          onChange={(e) => updateField('gpa', e.target.value)}
                          className="input mt-1"
                          placeholder="3.8 / 4.0"
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        <UiText text={'Degree level'} />{' '}
                        <select
                          value={form.degreeLevel ?? 'bachelor'}
                          onChange={(e) => updateField('degreeLevel', e.target.value)}
                          className="input mt-1"
                        >
                          <option value="bachelor">
                            {' '}
                            <UiText text={'Bachelor'} />{' '}
                          </option>
                          <option value="master">
                            {' '}
                            <UiText text={'Master'} />{' '}
                          </option>
                          <option value="phd">
                            {' '}
                            <UiText text={'PhD'} />{' '}
                          </option>
                        </select>
                      </label>
                    </div>
                    <label className="mt-3 block text-sm font-medium text-slate-700">
                      <UiText text={'Bio'} />{' '}
                      <textarea
                        value={form.bio ?? ''}
                        onChange={(e) => updateField('bio', e.target.value)}
                        className="input mt-1 min-h-[92px] resize-y"
                        placeholder={uiCopy('Short introduction, study goals, preferred pace...')}
                      />
                    </label>

                    {saveButton}
                  </form>
                  <article className="me-panel">
                    <h2 className="inline-flex items-center gap-2 text-xl font-semibold text-slate-900">
                      <GraduationCap className="h-5 w-5 text-blue-600" />
                      <UiText text={'Target university'} />{' '}
                    </h2>
                    {targetUniversity ? (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">{targetUniversity.name}</p>
                          <p className="text-xs text-slate-500">
                            {targetUniversity.city}, {targetUniversity.country}
                            {typeof targetUniversity.rank === 'number'
                              ? ` · QS ${formatUniversityRank(targetUniversity, '#')}`
                              : ''}
                          </p>
                        </div>
                        <button
                          onClick={() => navigate(`/admission/universities/${targetUniversity.slug}`)}
                          className="shrink-0 text-xs font-bold text-blue-600 hover:underline"
                        >
                          <UiText text={'View'} />{' '}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-slate-600">
                        {' '}
                        <UiText
                          text={'No target yet. Use the matcher to find a university that fits your scores.'}
                        />{' '}
                      </p>
                    )}
                    <button
                      onClick={() => navigate('/admission')}
                      className="arena-secondary-btn mt-3 w-full justify-center"
                    >
                      <Target className="mr-2 h-4 w-4" /> <UiText text={'Find my university'} />{' '}
                    </button>
                  </article>
                </>
              )}
              {activeSection === 'privacy' && (
                <section className="me-panel me-privacy">
                  <h2>
                    <img src={lock} alt="" />
                    <UiText text="Privacy & visibility" />
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {' '}
                    <UiText
                      text={
                        'Control exactly what other learners can see. Your email is never shown to anyone.'
                      }
                    />{' '}
                  </p>
                  <div className="mt-4 space-y-2.5">
                    {PRIVACY_TOGGLES.map((t) => (
                      <PrivacyToggle
                        disabled={privacyBusy}
                        key={t.key}
                        label={t.label}
                        detail={t.detail}
                        enabled={Boolean(form[t.key])}
                        onToggle={() => void toggleFlag(t.key)}
                      />
                    ))}
                  </div>
                </section>
              )}
              {activeSection === 'referral' && (
                <div className="me-grid me-invite">
                  <section className="me-panel">
                    <h2>{t('Invite friends', 'Do‘stlarni taklif qilish', 'Пригласить друзей')}</h2>
                    <img src={friends} alt="" />
                    <input
                      ref={inviteField}
                      className="input"
                      aria-label={uiCopy('Invitation link')}
                      value={signup}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                    <button className="me-primary" onClick={copyInvite}>
                      {copied ? <Check /> : <Copy />}
                      {copied
                        ? t('Copied', 'Nusxalandi', 'Скопировано')
                        : t('Copy link', 'Havolani nusxalash', 'Копировать ссылку')}
                    </button>
                  </section>
                  <TelegramAccountCard />
                </div>
              )}
              {activeSection === 'devices' && <AccountDevices />}
              {activeSection === 'achievements' && (
                <section className="me-panel">
                  <h2>
                    <img src={trophy} alt="" />
                    <UiText text="Achievement badges" />
                  </h2>
                  <div className="mt-4">
                    <BadgeShelf />
                  </div>
                </section>
              )}
              {activeSection === 'danger' && (
                <>
                  <div className="me-panel me-access">
                    <div className="me-security">
                      <Lock />
                      {user?.email} {premiumMember && <CrownBadge />}
                    </div>
                    {!loading && avatarUrl && avatarUrl !== googleAvatarUrl ? (
                      <button
                        disabled={uploadingAvatar}
                        onClick={() => void onRemoveAvatar()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-blue-600 disabled:opacity-60"
                      >
                        <Trash2 className="h-3 w-3" /> <UiText text={'Remove'} />{' '}
                      </button>
                    ) : null}
                    {hasOwnerAccess(user?.email, user?.nickname) && (
                      <Link to="/owner" className="arena-primary-btn justify-center">
                        <ShieldCheck className="mr-2 h-4 w-4" /> <UiText text="Owner dashboard" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void signOut()}
                      disabled={signingOut}
                      className="account-profile-logout inline-flex min-h-10 items-center gap-2 rounded-xl border border-blue-200 bg-white/80 px-4 text-xs font-black text-blue-700 shadow-sm backdrop-blur-xl transition hover:-translate-y-0.5 hover:bg-blue-50 disabled:opacity-60"
                    >
                      {signingOut ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <LogOut className="h-4 w-4" />
                      )}
                      <UiText text={'Log out'} />{' '}
                    </button>
                  </div>
                  <section className="account-profile-note mt-6 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/60 via-white to-emerald-50/50 px-4 py-3">
                    <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
                      <Mail className="h-4 w-4" />
                      <UiText
                        text={
                          'Your profile is saved to your account and stays on every device you sign in to.'
                        }
                      />{' '}
                    </p>
                  </section>

                  <div className="account-profile-summary mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="surface-card p-4 text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                        {' '}
                        <UiText text={'Profile complete'} />{' '}
                      </p>
                      <p className="mt-1 text-2xl font-black text-slate-900">
                        <CountUp value={completion} suffix="%" />
                      </p>
                    </div>
                    <div className="surface-card p-4 text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                        {' '}
                        <UiText text={'Account level'} />{' '}
                      </p>
                      <LearnerLevel xp={user?.xp ?? 0} />
                    </div>
                    <div className="surface-card p-4 text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                        {' '}
                        <UiText text={'Visibility'} />{' '}
                      </p>
                      <p className="mt-1 text-2xl font-black text-slate-900">
                        {form.isPublic ? <UiText text={'Public'} /> : <UiText text={'Private'} />}
                      </p>
                    </div>
                  </div>
                  <section
                    id="danger"
                    className="account-profile-danger relative mt-6 scroll-mt-24 overflow-hidden rounded-[1.75rem] border border-error-200/90 bg-[linear-gradient(135deg,rgba(255,255,255,.94),rgb(var(--ivy-primary-100-rgb)/0.9))] p-5 shadow-[0_20px_48px_rgb(var(--ivy-primary-800-rgb)/0.08)] sm:p-6"
                  >
                    <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-blue-200/45 blur-3xl" />
                    <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-4">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-orange-100 text-blue-700 ring-1 ring-blue-200">
                          <ShieldAlert className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-[0.17em] text-error-600">
                            {' '}
                            <UiText text={'Danger zone'} />{' '}
                          </p>
                          <h2 className="mt-1 text-lg font-black tracking-tight text-slate-950">
                            {' '}
                            <UiText text={'Permanently delete account'} />{' '}
                          </h2>
                          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600">
                            <UiText
                              text={
                                'Removes your profile, results, XP, saved vocabulary, AI history and every personal learning record. This action cannot be reversed.'
                              }
                            />{' '}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteDialogOpen(true)}
                        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border border-error-300 bg-white px-4 text-xs font-black text-error-700 shadow-sm hover:border-error-400 hover:bg-error-50"
                      >
                        <Trash2 className="h-4 w-4" /> <UiText text={'Delete account'} />{' '}
                      </button>
                    </div>
                  </section>
                </>
              )}
            </div>
          </>
        )}
      </main>
      <DeleteAccountDialog
        open={deleteDialogOpen}
        email={user?.email ?? ''}
        deleting={deletingAccount}
        onClose={() => !deletingAccount && setDeleteDialogOpen(false)}
        onConfirm={(payload) => void deleteAccount(payload)}
      />
    </div>
  )
}
