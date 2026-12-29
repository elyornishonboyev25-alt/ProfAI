import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Maximize2, X } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/product-showcase.css'

const tabs = [
  { name: 'Dashboard', key: 'dashboard' },
  { name: 'IELTS', key: 'ielts' },
  { name: 'Digital SAT', key: 'sat' },
  { name: 'Writing', key: 'writing' },
  { name: 'Nova AI', key: 'ai' },
] as const
export default function LaunchPreview({
  initialTab = 'writing',
}: {
  initialTab?: (typeof tabs)[number]['key']
}) {
  const [tab, setTab] = useState(initialTab)
  const dialog = useRef<HTMLDialogElement>(null)
  const t = useBillingText()
  const title = tabs.find((item) => item.key === tab)!.name
  return (
    <section id="platform" className="launch-section product-showcase">
      <div className="launch-section-head">
        <span className="product-eyebrow">THE REAL IVYGOO</span>
        <h2>
          {t(
            'Everything in one place.',
            'Hammasi bitta joyda.',
            'Всё в одном месте.',
          )}
        </h2>
        <p>
          {t(
            'Your practice, your feedback and your next step.',
            'Mashqlaringiz, tahlillaringiz va keyingi qadamingiz.',
            'Ваша практика, обратная связь и следующий шаг.',
          )}
        </p>
      </div>
      <div className="product-tabs" role="tablist" aria-label="Product preview">
        {tabs.map(({ name, key }, index) => (
          <button
            key={key}
            id={'product-tab-' + key}
            role="tab"
            aria-selected={tab === key}
            aria-controls="product-screen"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            onKeyDown={(event) => {
              const next =
                event.key === 'ArrowRight'
                  ? (index + 1) % tabs.length
                  : event.key === 'ArrowLeft'
                    ? (index + tabs.length - 1) % tabs.length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? tabs.length - 1
                        : -1
              if (next < 0) return
              event.preventDefault()
              setTab(tabs[next].key)
              document.getElementById('product-tab-' + tabs[next].key)?.focus()
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        className="product-browser"
        id="product-screen"
        role="tabpanel"
        aria-labelledby={'product-tab-' + tab}
      >
        <div className="product-browser-bar">
          <span className="product-window-dots" aria-hidden="true">
            ● ● ●
          </span>
          <span>ivygoo.com · {title}</span>
          <button
            type="button"
            onClick={() => dialog.current?.showModal()}
            aria-label={t(
              'Enlarge product screenshot',
              'Tasvirni kattalashtirish',
              'Увеличить снимок',
            )}
          >
            <Maximize2 size={17} />
          </button>
        </div>
        <img
          key={tab}
          src={'/assets/product/' + tab + '.webp'}
          alt={title + ' — IvyGoo product interface with an example account'}
          loading="lazy"
          width="1440"
          height="1000"
        />
      </div>
      <div className="product-preview-note">
        <span>
          {t(
            'Actual product interface · Example account',
            'Haqiqiy interfeys · Namuna akkaunt',
            'Реальный интерфейс · Пример аккаунта',
          )}
        </span>
        <Link to="/register">
          {t('Make it yours', 'Boshlash', 'Начать')}
          <ArrowRight size={16} />
        </Link>
      </div>
      <dialog
        ref={dialog}
        className="product-lightbox"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close()
        }}
      >
        <button
          className="product-lightbox-close"
          onClick={() => dialog.current?.close()}
          aria-label={t('Close preview', 'Tasvirni yopish', 'Закрыть')}
        >
          <X size={22} />
        </button>
        <img
          src={'/assets/product/' + tab + '.webp'}
          alt={title + ' — example account'}
          width="1440"
          height="1000"
        />
      </dialog>
    </section>
  )
}
