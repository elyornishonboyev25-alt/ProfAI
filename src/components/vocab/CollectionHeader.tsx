import { ArrowLeft, ArrowRight, Bookmark } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useBillingText } from '@/features/billing/copy'
import UiText from '@/components/common/UiText'
import { VocabularyLanguageToggle } from './VocabularyLanguage'
import { getVocabularyTranslation } from '@/utils/vocabularyTranslation'
import type { VocabularyEntry } from '@/data/vocabularyCollections'
import '@/styles/my-vocabulary.css'
import '@/styles/ielts-words.css'
import '@/styles/collection.css'

export function searchableWord(entry: VocabularyEntry) {
  return [
    entry.term,
    entry.synonym,
    entry.definition,
    getVocabularyTranslation(entry, 'uz'),
    getVocabularyTranslation(entry, 'ru'),
  ]
    .join(' ')
    .toLowerCase()
}

export default function CollectionHeader({
  article,
  fromSatArena,
  selected,
}: {
  article?: boolean
  fromSatArena?: boolean
  selected?: boolean
}) {
  const t = useBillingText()
  const navigate = useNavigate()
  return (
    <>
      <div className="iv-row iv-top">
        <button className="mw-back" onClick={() => navigate(fromSatArena ? '/sat' : '/vocabulary')}>
          <ArrowLeft />
          {fromSatArena ? (
            <UiText text="Back to SAT Arena" />
          ) : (
            t('Back to Vocabulary Arena', 'Vocabulary Arena’ga qaytish', 'К словарной арене')
          )}
        </button>
        {!selected && <VocabularyLanguageToggle accent="blue" />}
      </div>
      <header className="iv-row iv-hero">
        <i className="iv-cover" aria-hidden="true" />
        <div>
          <h1>{article ? 'Articles Vocabulary' : 'SAT Vocabulary'}</h1>
          <p>
            {article
              ? t(
                  'Choose an article and study its key words.',
                  'Maqola tanlang va asosiy so‘zlarni o‘rganing.',
                  'Выберите статью и изучите её ключевые слова.',
                )
              : t(
                  'Choose a mock and practise by module.',
                  'Test tanlang va modullar bo‘yicha mashq qiling.',
                  'Выберите тест и практикуйтесь по модулям.',
                )}
          </p>
        </div>
        <Link className="iv-row iv-my" to="/vocabulary/my-words">
          <Bookmark fill="currentColor" />
          <UiText text="My Words" />
          <ArrowRight />
        </Link>
      </header>
    </>
  )
}
