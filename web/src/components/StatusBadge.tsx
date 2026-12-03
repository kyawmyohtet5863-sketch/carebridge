import { useI18n } from '../i18n/I18nContext'

export function StatusBadge({ active }: { active: boolean }) {
  const { t } = useI18n()

  return active ? (
    <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">{t('common.active')}</span>
  ) : (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{t('common.inactive')}</span>
  )
}
