import { ErrorBanner } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import type { Theme } from '../../types/user'
import { useAuth } from '../auth/AuthContext'

const choices: { theme: Theme | null; label: 'account.themeAuto' | 'account.themeLight' | 'account.themeDark' }[] = [
  { theme: null, label: 'account.themeAuto' },
  { theme: 'light', label: 'account.themeLight' },
  { theme: 'dark', label: 'account.themeDark' },
]

/** Light, dark, or the device's setting. Saved for this account only; changes nothing for the school. */
export function ThemeSettings() {
  const { user, updateUser } = useAuth()
  const { t } = useI18n()
  const action = useApiAction()
  const current = user?.theme ?? null

  async function choose(theme: Theme | null) {
    if (action.submitting || theme === current) return
    if (await action.run('PATCH', '/me', { theme })) updateUser({ theme })
  }

  return (
    <div className="space-y-3 rounded-lg border border-neutral-200 bg-white p-5">
      <h2 id="theme-heading" className="text-lg font-semibold text-neutral-900">
        {t('account.theme')}
      </h2>
      <p className="text-sm text-neutral-600">{t('account.themeIntro')}</p>
      <ErrorBanner message={action.error} />
      <div role="group" aria-labelledby="theme-heading" className="flex flex-wrap gap-2">
        {choices.map(({ theme, label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={current === theme}
            onClick={() => choose(theme)}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${
              current === theme
                ? 'border-primary-700 bg-primary-700 text-white'
                : 'border-neutral-300 text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            {t(label)}
          </button>
        ))}
      </div>
    </div>
  )
}
