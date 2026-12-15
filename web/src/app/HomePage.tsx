import { Link, Navigate } from 'react-router'
import { useAuth } from '../features/auth/AuthContext'
import { homePathFor } from '../features/auth/roles'
import { useBranding } from '../features/branding/BrandingContext'
import { SchoolName } from '../features/branding/BrandMark'
import { useI18n } from '../i18n/I18nContext'

export function HomePage() {
  const { status, user } = useAuth()
  const { t } = useI18n()
  const { branding } = useBranding()

  if (status === 'authenticated' && user) {
    return <Navigate to={homePathFor[user.role]} replace />
  }

  return (
    <section className="mx-auto max-w-2xl py-16 text-center">
      <h1 className="text-3xl font-bold text-neutral-900">
        <SchoolName name={branding?.name ?? t('app.name')} />
      </h1>
      <p className="mt-4 text-neutral-600">{t('app.tagline')}</p>
      <Link
        to="/login"
        className="mt-8 inline-block rounded-md bg-primary-700 px-5 py-2.5 font-medium text-white hover:bg-primary-800"
      >
        {t('home.signIn')}
      </Link>
    </section>
  )
}
