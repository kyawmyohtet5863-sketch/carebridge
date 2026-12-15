import { type FormEvent, useEffect, useRef, useState } from 'react'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useI18n } from '../../i18n/I18nContext'

interface PasswordResetProps {
  account: { id: string; name: string; email: string }
  /** Where to ask; another Main Admin's password has its own address. */
  path?: string
  /** For another Main Admin: the API also wants the own password. */
  askOwnPassword?: boolean
  onClose: () => void
}

const secondaryButton =
  'rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60'

/**
 * Main Admin: a temporary password for someone who cannot sign in. The server
 * makes it and sends it this once, so it lives only in this panel's memory.
 * Give it `key={account.id}`, so one person's password never shows for another.
 */
export function PasswordReset({ account, path = `/accounts/${account.id}/password-reset`, askOwnPassword = false, onClose }: PasswordResetProps) {
  const { t } = useI18n()
  const action = useApiAction()
  const heading = useRef<HTMLHeadingElement>(null)
  const [reason, setReason] = useState('')
  const [ownPassword, setOwnPassword] = useState('')
  const [password, setPassword] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // The panel opens away from the button that was pressed; the heading also changes when the password is ready.
  useEffect(() => heading.current?.focus(), [password])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const body = askOwnPassword ? { reason, current_password: ownPassword } : { reason }
    const done = await action.run<{ data: { password: string } }>('POST', path, body)
    setOwnPassword('')
    if (done) setPassword(done.data.data.password)
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false) // Not allowed here: it can still be read and written down.
    }
  }

  return (
    <section aria-labelledby="password-reset" className="max-w-2xl space-y-4 rounded-lg border border-primary-200 bg-white p-5">
      <div>
        <h2 id="password-reset" ref={heading} tabIndex={-1} className="text-lg font-semibold text-neutral-900 focus:outline-none">
          {t(password ? 'passwordReset.ready' : 'passwordReset.title', { name: account.name })}
        </h2>
        <p className="wrap-anywhere text-sm text-neutral-600">{account.email}</p>
      </div>

      {password === null ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-neutral-700">{t('passwordReset.intro', { name: account.name })}</p>
          <TextField
            label={t('passwordReset.reason')}
            required
            maxLength={500}
            placeholder={t('passwordReset.reasonHint')}
            value={reason}
            errors={action.fieldErrors.reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {askOwnPassword && (
            <TextField
              label={t('mainAdmins.ownPassword')}
              type="password"
              required
              autoComplete="current-password"
              value={ownPassword}
              errors={action.fieldErrors.current_password}
              onChange={(e) => setOwnPassword(e.target.value)}
            />
          )}
          <ErrorBanner message={action.error} />
          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton type="submit" disabled={action.submitting}>
              {t('passwordReset.create')}
            </PrimaryButton>
            <button type="button" onClick={onClose} className={secondaryButton}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="rounded-md bg-neutral-100 px-4 py-3 font-mono text-2xl tracking-wide text-neutral-900 select-all">{password}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-700">
            <li>{t('passwordReset.give', { name: account.name })}</li>
            <li>{t('passwordReset.once')}</li>
            <li>{t('passwordReset.next')}</li>
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton type="button" onClick={onClose}>
              {t('passwordReset.done')}
            </PrimaryButton>
            {'clipboard' in navigator && (
              <button type="button" onClick={() => copy(password)} className={secondaryButton}>
                {t('passwordReset.copy')}
              </button>
            )}
            {copied && (
              <span role="status" className="text-sm text-primary-800">
                {t('passwordReset.copied')}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  )
}
