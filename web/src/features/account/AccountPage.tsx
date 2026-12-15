import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { User } from '../../types/user'
import { useAuth } from '../auth/AuthContext'
import { homePathFor } from '../auth/roles'
import { ThemeSettings } from './ThemeSettings'

interface Session {
  id: number
  device: string
  is_current: boolean
  signed_in_at: string
  last_used_at: string
}

const secondaryButton =
  'rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60'

/** /account: every role's own light or dark choice, password and signed-in devices (planning report v1.1, section 6). */
export function AccountPage() {
  const { user } = useAuth()
  const { t } = useI18n()
  const sessions = useCollection<Session>('/me/sessions')

  if (!user) return null // RequireAuth already sends guests to the sign-in page.

  return (
    <section className="max-w-2xl space-y-6 py-8">
      <div>
        <Link to={homePathFor[user.role]} className="text-sm text-primary-700 hover:underline">
          ← {t('account.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">{t('account.title')}</h1>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-5">
        <p className="font-medium text-neutral-900">{user.name}</p>
        <p className="wrap-anywhere text-neutral-700">{user.email}</p>
        <p className="text-neutral-600">{t(`role.${user.role}`)}</p>
        <p className="mt-2 text-sm text-neutral-600">{t('account.detailsHint')}</p>
      </div>

      <ThemeSettings />

      <PasswordForm user={user} onChanged={sessions.reload} />

      <div className="space-y-3 rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-neutral-900">{t('account.devices')}</h2>
        <p className="text-sm text-neutral-600">{t('account.devicesIntro')}</p>
        <ErrorBanner message={sessions.error} />
        {sessions.loading ? (
          <p role="status" className="text-neutral-600">
            {t('common.loading')}
          </p>
        ) : (
          <SessionList sessions={sessions.items} reload={sessions.reload} />
        )}
      </div>
    </section>
  )
}

function PasswordForm({ user, onChanged }: { user: User; onChanged: () => Promise<void> }) {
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
      <h2 className="text-lg font-semibold text-neutral-900">{t('account.password')}</h2>
      <p className="text-sm text-neutral-600">{t('account.passwordIntro')}</p>
      {/* Tells password managers which account the new password is for. */}
      <input type="email" autoComplete="username" value={user.email} readOnly hidden />
      <TextField
        label={t('account.currentPassword')}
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
          {t('account.changePassword')}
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

function SessionList({ sessions, reload }: { sessions: Session[]; reload: () => Promise<void> }) {
  const { t, formatDate, formatDateTime } = useI18n()
  const action = useApiAction()
  const others = sessions.filter((s) => !s.is_current)
  const nameOf = (session: Session) => (session.device === 'web' ? t('account.unknownDevice') : session.device)

  async function signOut(path: string, question: string) {
    if (!window.confirm(question)) return
    await action.run('DELETE', path)
    // Also after a failure: the device may have signed out itself meanwhile.
    await reload()
  }

  return (
    <>
      <ErrorBanner message={action.error} />
      <ul className="divide-y divide-neutral-200">
        {sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div>
              <p className="font-medium text-neutral-900">
                {nameOf(session)}
                {session.is_current && ` · ${t('account.thisDevice')}`}
              </p>
              <p className="text-neutral-600">
                {t('account.sessionDates', {
                  signedIn: formatDate(session.signed_in_at),
                  used: formatDateTime(session.last_used_at),
                })}
              </p>
            </div>
            {!session.is_current && (
              <button
                type="button"
                disabled={action.submitting}
                onClick={() => signOut(`/me/sessions/${session.id}`, t('account.signOutConfirm', { device: nameOf(session) }))}
                aria-label={t('account.signOutAria', { device: nameOf(session) })}
                className={secondaryButton}
              >
                {t('header.signOut')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {others.length > 1 && (
        <button
          type="button"
          disabled={action.submitting}
          onClick={() => signOut('/me/sessions', t('account.signOutOthersConfirm'))}
          className={secondaryButton}
        >
          {t('account.signOutOthers')}
        </button>
      )}
    </>
  )
}
