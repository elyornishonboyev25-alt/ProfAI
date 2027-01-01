import { TOOL_PREVIEWS } from '@/components/landing/productPreviews'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import ProductObject from '@/components/brand/ProductObject'
import '@/styles/product-showcase.css'
import { FREE_TOOLS } from '@/components/tools/FreeToolsGrid'
import {
  LaunchHeader,
  LaunchFooter,
} from '@/components/landing/LaunchNavigation'
import { useAuthStore } from '@/store/authStore'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/launch.css'

function ToolScene({
  tool,
  index,
}: {
  tool: (typeof FREE_TOOLS)[number]
  index: number
}) {
  const ref = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  })
  const y = useTransform(scrollYProgress, [0, 1], [55, -55])
  const scale = useTransform(scrollYProgress, [0, 0.4, 1], [0.94, 1, 0.98])
  const user = useAuthStore((s) => s.user)
  const t = useBillingText()
  const preview = TOOL_PREVIEWS[tool.path]
  return (
    <motion.article
      ref={ref}
      className="tool-chapter"
      id={'tool-' + index}
      initial={reduced ? false : { opacity: 0, y: 44 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.65 }}
    >
      <div className="tool-chapter-copy">
        <span>
          {String(index + 1).padStart(2, '0')} / 10 · {tool.group}
        </span>
        <h2>{tool.title}</h2>
        <p>
          {t(tool.description[0], tool.description[1], tool.description[2])}
        </p>
        <Link
          to={user ? tool.path : '/register'}
          state={user ? undefined : { from: { pathname: tool.path } }}
          className="launch-primary"
        >
          {t('Use this tool', 'Foydalanish', 'Использовать')}
          <ArrowUpRight size={18} />
        </Link>
        <small>
          {t(
            'Free with your IvyGoo account.',
            'IvyGoo akkauntingiz bilan bepul.',
            'Бесплатно с аккаунтом IvyGoo.',
          )}
        </small>
      </div>
      <motion.div
        className="tool-chapter-art"
        style={reduced ? {} : { y, scale }}
      >
        <img
          src={'/assets/product/' + preview.screen + '.webp'}
          alt={
            tool.title + ' — actual IvyGoo interface with an example account'
          }
          loading="lazy"
          width="1440"
          height="1000"
        />
        <ProductObject kind={preview.object} />
        <small className="tool-capture-caption">
          {t(
            'Actual interface · Example account',
            'Haqiqiy interfeys · Namuna akkaunt',
            'Реальный интерфейс · Пример аккаунта',
          )}
        </small>
      </motion.div>
    </motion.article>
  )
}
export default function FreeToolsPage() {
  const signedIn = useAuthStore((s) => Boolean(s.user))
  const t = useBillingText()
  return (
    <div className="launch-page ivy-landing tools-cinema">
      {!signedIn && <LaunchHeader />}
      <main>
        <section className="tools-cinema-intro">
          <ProductObject kind="target" />
          <span>THE IVYGOO STUDY COLLECTION</span>
          <h1>
            {t(
              'A little practice. A whole new world.',
              'Kichik mashqlar. Yangi imkoniyatlar.',
              'Немного практики. Мир возможностей.',
            )}
          </h1>
          <p>
            {t(
              'Find your rhythm with tools for real, everyday progress.',
              'Har kuni o‘sish uchun o‘zingizga mos vositani toping.',
              'Найдите свой ритм ежедневной практики.',
            )}
          </p>
          <nav className="tools-cinema-index" aria-label="Study tools">
            {FREE_TOOLS.map((tool, index) => (
              <a key={tool.path} href={'#tool-' + index}>
                {tool.title}
              </a>
            ))}
          </nav>
        </section>
        <div className="tool-chapters">
          {FREE_TOOLS.map((tool, index) => (
            <ToolScene key={tool.path} tool={tool} index={index} />
          ))}
        </div>
      </main>
      <LaunchFooter />
    </div>
  )
}
