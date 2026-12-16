import { type FormEvent, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useI18n } from '../../i18n/I18nContext'
import { errorMessage, fieldErrorMessages } from '../../i18n/errors'
import { useAuth } from './AuthContext'
import { homePathFor } from './roles'

export function LoginPage() {
  const { status, user, sessionEnded, signIn } = useAuth()
  const i18n = useI18n()
  const { t } = i18n
  const navigate = useNavigate()
  const location = useLocation()
  const asked = location.state as { from?: string; userId?: string | null } | null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  // The failure itself, so its message follows a language switch.
  const [failure, setFailure] = useState<unknown>(null)
  const [submitting, setSubmitting] = useState(false)

  // Already signed in (e.g. opened /login in a new tab).
  if (status === 'authenticated' && user && !submitting) {
    return <Navigate to={homePathFor[user.role]} replace />
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFailure(null)
    setSubmitting(true)
    try {
      const signedIn = await signIn(email, password, remember)
      // Return to the page the user originally asked for, otherwise their home
      // page. A page someone else had open is theirs, not this user's.
      const from = !asked?.userId || asked.userId === signedIn.id ? asked?.from : undefined
      navigate(from ?? homePathFor[signedIn.role], { replace: true })
    } catch (err) {
      setFailure(err)
      setSubmitting(false)
    }
  }

  // A wrong email or password comes back as a field error with its own code.
  const error = failure === null ? null : (fieldErrorMessages(failure, i18n).email?.[0] ?? errorMessage(failure, i18n))

  return (
    <section className="mx-auto max-w-sm py-16">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('login.title')}</h1>
      {sessionEnded && (
        <p role="status" className="mt-3 rounded-md bg-primary-50 px-3 py-2 text-sm text-neutral-800">
          {t('login.sessionEnded')}
        </p>
      )}
      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-neutral-700">{t('login.email')}</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 focus:border-primary-600 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-neutral-700">{t('login.password')}</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 focus:border-primary-600 focus:outline-none"
          />
        </label>
        <div className="flex items-start gap-2">
          <input
            id="remember"
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            aria-describedby="remember-hint"
            className="mt-1"
          />
          <div className="text-sm">
            <label htmlFor="remember" className="font-medium text-neutral-700">
              {t('login.remember')}
            </label>
            <p id="remember-hint" className="text-neutral-600">
              {t('login.rememberHint')}
            </p>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-primary-700 px-4 py-2.5 font-medium text-white hover:bg-primary-800 disabled:opacity-60"
        >
          {submitting ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
      <p className="mt-6 text-sm text-neutral-600">{t('login.forgotten')}</p>
    </section>
  )
}
