import { Link, Outlet, useNavigate } from 'react-router'
import { useAuth } from '../features/auth/AuthContext'
import { homePathFor } from '../features/auth/roles'
import { useI18n } from '../i18n/I18nContext'
import { LanguageSwitch } from '../i18n/LanguageSwitch'

export function MainLayout() {
  const { user, signOut } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to={user ? homePathFor[user.role] : '/'} className="text-lg font-semibold text-teal-800">
            {t('app.name')}
          </Link>
          <div className="flex flex-wrap items-center gap-4">
            <LanguageSwitch />
            {user && (
              <>
                <span className="text-sm text-slate-600">
                  {user.name} <span className="text-slate-400">· {t(`role.${user.role}`)}</span>
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  {t('header.signOut')}
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4">
        <Outlet />
      </main>
    </div>
  )
}
