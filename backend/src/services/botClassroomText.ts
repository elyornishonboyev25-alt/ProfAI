import type { Lang } from './telegramI18n.js'

export const botText = (lang: Lang, uz: string, ru: string, en: string) => lang === 'ru' ? ru : lang === 'en' ? en : uz
export const botLabels = (lang: Lang) => ({
  create: botText(lang, '➕ Class yaratish', '➕ Создать класс', '➕ Create class'),
  classes: botText(lang, '🏫 Classlarim', '🏫 Мои классы', '🏫 My classes'),
  spin: botText(lang, '🎡 Spinner aylantirish', '🎡 Крутить колесо', '🎡 Spin the wheel'),
  premium: botText(lang, '💎 Shaxsiy Premium', '💎 Личный Premium', '💎 Personal Premium'),
  cancel: botText(lang, '↩️ Bosh menyu', '↩️ Главное меню', '↩️ Main menu'),
})
