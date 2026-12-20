import { DangerButton } from '../../components/Form'
import { useI18n } from '../../i18n/I18nContext'

interface Account {
  id: string
  name: string
  is_active: boolean
}

interface AccountActionsProps {
  account: Account
  busy: boolean
  onToggleActive: (account: Account) => void
  /** For someone who cannot sign in. */
  onSetPassword: () => void
  onDelete: (account: Account) => void
}

/** Set a new password, activate/deactivate and delete buttons for a teacher or guardian row. */
export function AccountActions({ account, busy, onToggleActive, onSetPassword, onDelete }: AccountActionsProps) {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap gap-2">
      {account.is_active && (
        <button
          type="button"
          onClick={onSetPassword}
          disabled={busy}
          aria-label={t('passwordReset.openAria', { name: account.name })}
          className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
        >
          {t('passwordReset.open')}
        </button>
      )}
      <button
        type="button"
        onClick={() => onToggleActive(account)}
        disabled={busy}
        aria-label={t(account.is_active ? 'common.deactivateAria' : 'common.reactivateAria', { name: account.name })}
        className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60"
      >
        {t(account.is_active ? 'common.deactivate' : 'common.reactivate')}
      </button>
      <DangerButton onClick={() => onDelete(account)} disabled={busy} aria-label={t('common.deleteAria', { name: account.name })}>
        {t('common.delete')}
      </DangerButton>
    </div>
  )
}
