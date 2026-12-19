import { useI18n } from '../../i18n/I18nContext'
import type { User } from '../../types/user'
import { useAuth } from '../auth/AuthContext'
import { PasswordForm } from './PasswordForm'

/**
 * Shown in place of every page after signing in with a temporary password.
 * Afterwards the page the person asked for opens. The API refuses everything
 * else meanwhile, so this is a convenience, not the protection.
 */
export function ChooseOwnPassword({ user }: { user: User }) {
  const { t } = useI18n()
  const { updateUser } = useAuth()
  return (
    <section className="mx-auto max-w-lg space-y-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('ownPassword.title')}</h1>
        <p className="mt-2 text-neutral-700">{t('ownPassword.intro')}</p>
      </div>
      <PasswordForm user={user} temporary onChanged={() => updateUser({ must_change_password: false })} />
    </section>
  )
}
