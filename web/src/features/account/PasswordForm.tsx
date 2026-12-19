import { type FormEvent, useState } from 'react'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'
import type { User } from '../../types/user'

interface PasswordFormProps {
  user: User
  /** Signed in with a temporary password: choosing one's own is all this page is for. */
  temporary?: boolean
  onChanged: () => Promise<void> | void
}

/** Replace one's own password, with the current (or temporary) one. */
export function PasswordForm({ user, temporary = false, onChanged }: PasswordFormProps) {
  const { t } = useI18n()
  const action = useApiAction()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [changed, setChanged] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setChanged(false)
    const body = { current_password: current, password, password_confirmation: confirmation }
    if (await action.run('PUT', '/me/password', body)) {
      setCurrent('')
      setPassword('')
      setConfirmation('')
      setChanged(true)
      await onChanged()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
      {!temporary && <h2 className="text-lg font-semibold text-neutral-900">{t('account.password')}</h2>}
      <p className="text-sm text-neutral-600">{t(temporary ? 'ownPassword.advice' : 'account.passwordIntro')}</p>
      {/* Tells password managers which account the new password is for. */}
      <input type="email" autoComplete="username" value={user.email} readOnly hidden />
      <TextField
        label={t(temporary ? 'ownPassword.temporary' : 'account.currentPassword')}
        type="password"
        required
        autoComplete="current-password"
        value={current}
        errors={action.fieldErrors.current_password}
        onChange={(e) => setCurrent(e.target.value)}
      />
      <TextField
        label={t('account.newPassword')}
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
        value={password}
        errors={action.fieldErrors.password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <TextField
        label={t('account.repeatPassword')}
        type="password"
        required
        autoComplete="new-password"
        value={confirmation}
        onChange={(e) => setConfirmation(e.target.value)}
      />
      <ErrorBanner message={action.error} />
      <div className="flex flex-wrap items-center gap-3">
        <PrimaryButton type="submit" disabled={action.submitting}>
          {t(temporary ? 'ownPassword.save' : 'account.changePassword')}
        </PrimaryButton>
        {changed && (
          <span role="status" className="text-sm text-primary-800">
            {t('account.passwordChanged')}
          </span>
        )}
      </div>
    </form>
  )
}
