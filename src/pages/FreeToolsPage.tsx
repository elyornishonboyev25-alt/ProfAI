import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import { FREE_TOOLS } from '@/components/tools/FreeToolsGrid'
import { LaunchHeader, LaunchFooter } from '@/components/landing/LaunchNavigation'
import { useAuthStore } from '@/store/authStore'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/launch.css'

function ToolScene({ tool, index }: { tool: typeof FREE_TOOLS[number]; index: number }) {
  const ref = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [55, -55])
  const rotate = useTransform(scrollYProgress, [0, 1], [-7, 7])
  const user = useAuthStore(s => s.user)
  const t = useBillingText()
  const images = ['shadowing','reading','podcast','vocab','sat-arena','sat-arena','writing','listening','reading','sat-arena']
  return <motion.article ref={ref} className="tool-chapter" initial={reduced ? false : { opacity: 0, y: 44 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .15 }} transition={{ duration: .65 }}>
    <div className="tool-chapter-copy"><span>{tool.group}</span><h2>{tool.title}</h2><p>{t(tool.description[0], tool.description[1], tool.description[2])}</p><Link to={user ? tool.path : '/register'} state={user ? undefined : { from: { pathname: tool.path } }} className="launch-primary">{t('Use this tool', 'Foydalanish', 'Использовать')}<ArrowUpRight size={18}/></Link><small>{t('Free with your IvyGoo account.', 'IvyGoo akkauntingiz bilan bepul.', 'Бесплатно с аккаунтом IvyGoo.')}</small></div>
    <motion.div className="tool-chapter-art" style={reduced ? {} : { y, rotate }}><img src={'/assets/landing/'+images[index]+'.webp'} alt={tool.title} loading="lazy" width="700" height="460"/><span className="tool-floating-icon"><tool.icon size={32}/></span></motion.div>
  </motion.article>
}
export default function FreeToolsPage() {
  const t = useBillingText()
  return <div className="launch-page ivy-landing tools-cinema"><LaunchHeader/><main><section className="tools-cinema-intro"><span>THE IVYGOO STUDY COLLECTION</span><h1>{t('A little practice. A whole new world.', 'Kichik mashqlar. Yangi imkoniyatlar.', 'Немного практики. Мир возможностей.')}</h1><p>{t('Find your rhythm with tools for real, everyday progress.', 'Har kuni o‘sish uchun o‘zingizga mos vositani toping.', 'Найдите свой ритм ежедневной практики.')}</p><img src="/assets/landing/studio-welcome-bird.webp" alt="IvyGoo study bird" width="320" height="320"/></section><div className="tool-chapters">{FREE_TOOLS.map((tool,index)=><ToolScene key={tool.path} tool={tool} index={index}/>)}</div></main><LaunchFooter/></div>
}
