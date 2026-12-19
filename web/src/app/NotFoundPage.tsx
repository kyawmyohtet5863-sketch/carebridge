import { Link } from 'react-router'
import { useI18n } from '../i18n/I18nContext'

export function NotFoundPage() {
  const { t } = useI18n()

  return (
    <section className="py-16 text-center">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('notFound.title')}</h1>
      <Link to="/" className="mt-4 inline-block text-primary-700 underline">
        {t('notFound.backHome')}
      </Link>
    </section>
  )
}
