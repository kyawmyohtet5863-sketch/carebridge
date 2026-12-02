import { DangerButton } from '../../components/Form'

interface Account {
  id: string
  name: string
  is_active: boolean
}

interface AccountActionsProps {
  account: Account
  busy: boolean
  onToggleActive: (account: Account) => void
  onDelete: (account: Account) => void
}

/** Activate/deactivate and delete buttons for a teacher or guardian row. */
export function AccountActions({ account, busy, onToggleActive, onDelete }: AccountActionsProps) {
  return (
    <div className="flex gap-1">
      <button
        type="button"
        onClick={() => onToggleActive(account)}
        disabled={busy}
        aria-label={`${account.is_active ? 'Deactivate' : 'Reactivate'} ${account.name}`}
        className="rounded-md px-2 py-1 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
      >
        {account.is_active ? 'Deactivate' : 'Reactivate'}
      </button>
      <DangerButton onClick={() => onDelete(account)} disabled={busy} aria-label={`Delete ${account.name}`}>
        Delete
      </DangerButton>
    </div>
  )
}
