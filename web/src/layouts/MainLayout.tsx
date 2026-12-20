import { Link, Outlet, useNavigate } from 'react-router'
import { API_URL } from '../api/client'
import { useAuth } from '../features/auth/AuthContext'
import { homePathFor } from '../features/auth/roles'
import { useBranding } from '../features/branding/BrandingContext'
import { BrandMark } from '../features/branding/BrandMark'
import { useI18n } from '../i18n/I18nContext'
import { LanguageSwitch } from '../i18n/LanguageSwitch'

export function MainLayout() {
  const { user, signOut } = useAuth()
  const { t } = useI18n()
  const { branding } = useBranding()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-neutral-50 print:bg-white">
      <header className="border-b border-neutral-200 bg-white print:hidden">
        {/* Phone: the school and Sign out on the first line, language and account on the second.
            Wider: everything on one line. */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
          <Link to={user ? homePathFor[user.role] : '/'} className="mr-auto min-w-0">
            <BrandMark
              name={branding?.name ?? t('app.name')}
              logo={branding?.logo ? `${API_URL}${branding.logo}` : null}
            />
          </Link>
          <div className="order-last flex w-full flex-wrap items-center gap-x-4 gap-y-2 sm:order-none sm:w-auto">
            <LanguageSwitch />
            {user && (
              <Link
                to="/account"
                title={t('account.title')}
                className="min-w-0 py-1 text-sm text-neutral-600 underline-offset-2 hover:underline"
              >
                {user.name} <span className="text-neutral-500">· {t(`role.${user.role}`)}</span>
              </Link>
            )}
          </div>
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            >
              {t('header.signOut')}
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4">
        <Outlet />
      </main>
    </div>
  )
}
