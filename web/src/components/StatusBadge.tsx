import { useI18n } from '../i18n/I18nContext'

export function StatusBadge({ active }: { active: boolean }) {
  const { t } = useI18n()

  return active ? (
    <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-800">{t('common.active')}</span>
  ) : (
    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600">{t('common.inactive')}</span>
  )
}
