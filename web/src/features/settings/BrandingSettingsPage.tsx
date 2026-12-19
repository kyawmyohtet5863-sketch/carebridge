import { type ChangeEvent, type FormEvent, useId, useState } from 'react'
import { ApiError } from '../../api/client'
import { ErrorBanner, PrimaryButton, TextField } from '../../components/Form'
import { useApiAction } from '../../hooks/useApiAction'
import { useResource } from '../../hooks/useResource'
import { fieldErrorMessages } from '../../i18n/errors'
import { useI18n } from '../../i18n/I18nContext'
import type { BrandingSettings } from '../../types/branding'
import { useAccess } from '../auth/useAccess'
import { useBranding } from '../branding/BrandingContext'
import { SchoolName } from '../branding/BrandMark'
import { BrandPreview } from '../branding/BrandPreview'

const MAX_LOGO_BYTES = 200 * 1024

const secondaryButton =
  'rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-60'

type Edits = { name?: string; primary_color?: string; accent_color?: string }

/**
 * /admin/settings/branding: edit the draft, look at the preview, publish
 * (planning report v1.1, section 6). Editing and publishing are separate
 * capabilities. The preview shows the saved draft, which is exactly what
 * publishing will show everyone.
 */
export function BrandingSettingsPage() {
  const { t } = useI18n()
  const settings = useResource<BrandingSettings>('/branding')

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{t('branding.title')}</h1>
        <p className="mt-1 max-w-3xl text-neutral-600">{t('branding.intro')}</p>
      </div>
      <ErrorBanner message={settings.error} />
      {settings.loading ? (
        <p role="status" className="text-neutral-600">
          {t('common.loading')}
        </p>
      ) : (
        settings.data && <BrandingEditor settings={settings.data} reload={settings.reload} />
      )}
    </section>
  )
}

function BrandingEditor({ settings, reload }: { settings: BrandingSettings; reload: () => Promise<void> }) {
  const i18n = useI18n()
  const { t, formatDateTime } = i18n
  const access = useAccess()
  const { refresh } = useBranding()
  const action = useApiAction()
  const [edits, setEdits] = useState<Edits>({})
  const [done, setDone] = useState<'saved' | 'published' | null>(null)
  const [fileTooLarge, setFileTooLarge] = useState(false)
  const logoId = useId()

  const { draft } = settings
  const { revision } = draft
  const canEdit = access.can('branding.edit')
  const canPublish = access.can('branding.publish')
  const saved = {
    name: draft.name ?? '',
    primary_color: draft.preview.colors.primary['700'],
    accent_color: draft.preview.colors.accent['700'],
  }
  const values = { ...saved, ...edits }
  const unsaved =
    values.name !== saved.name ||
    values.primary_color !== saved.primary_color ||
    values.accent_color !== saved.accent_color

  // What stops the saved draft from being published, worded like the API's 422 errors.
  const problems = fieldErrorMessages(new ApiError(422, '', draft.errors, null, draft.error_codes), i18n)
  const errorsFor = (field: keyof Edits) =>
    action.fieldErrors[field] ?? (values[field] === saved[field] ? problems[field] : undefined)
  const hasProblems = Object.keys(problems).length > 0

  function edit(change: Edits) {
    setDone(null)
    setEdits((current) => ({ ...current, ...change }))
  }

  async function step(method: 'PUT' | 'POST' | 'DELETE', path: string, body: unknown) {
    setDone(null)
    setFileTooLarge(false)
    if (!(await action.run(method, path, body))) return false
    await reload()
    return true
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const body = { ...values, name: values.name || null, revision }
    if (await step('PUT', '/branding/draft', body)) {
      setEdits({})
      setDone('saved')
    }
  }

  async function handleLogo(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    if (file.size > MAX_LOGO_BYTES) {
      action.reset()
      setFileTooLarge(true)
    } else {
      const body = new FormData()
      body.append('revision', String(revision))
      body.append('logo', file)
      await step('POST', '/branding/draft/logo', body)
    }
    input.value = '' // So choosing the same file again counts as a change.
  }

  async function handleRestore(version: number) {
    if ((unsaved || draft.has_changes) && !window.confirm(t('branding.restoreConfirm'))) return
    if (await step('POST', '/branding/draft/restore', { revision, version })) setEdits({})
  }

  async function handlePublish() {
    if (!window.confirm(t('branding.publishConfirm'))) return
    if (await step('POST', '/branding/publish', { revision })) {
      setDone('published')
      await refresh()
    }
  }

  const logoErrors = fileTooLarge ? [t('validation.logo_too_large')] : action.fieldErrors.logo
  const publishHint = unsaved
    ? 'branding.saveFirst'
    : hasProblems
      ? 'branding.fixFirst'
      : draft.has_changes
        ? 'branding.ready'
        : 'branding.noChanges'

  return (
    <>
      <ErrorBanner message={action.error} />

      {canEdit && (
        <form onSubmit={handleSave} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-neutral-900">{t('branding.draft')}</h2>
          <TextField
            label={t('branding.name')}
            maxLength={60}
            placeholder={t('app.name')}
            value={values.name}
            errors={errorsFor('name')}
            onChange={(e) => edit({ name: e.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField
              label={t('branding.primary')}
              pickerLabel={t('branding.primaryPicker')}
              value={values.primary_color}
              fallback={saved.primary_color}
              errors={errorsFor('primary_color')}
              onChange={(primary_color) => edit({ primary_color })}
            />
            <ColorField
              label={t('branding.accent')}
              pickerLabel={t('branding.accentPicker')}
              value={values.accent_color}
              fallback={saved.accent_color}
              errors={errorsFor('accent_color')}
              onChange={(accent_color) => edit({ accent_color })}
            />
          </div>
          <p className="text-sm text-neutral-600">{t('branding.colorHint')}</p>
          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton type="submit" disabled={action.submitting || !unsaved}>
              {t('branding.save')}
            </PrimaryButton>
            {done === 'saved' && (
              <span role="status" className="text-sm text-primary-800">
                {t('common.saved')}
              </span>
            )}
          </div>

          <div className="border-t border-neutral-200 pt-4">
            <label htmlFor={logoId} className="text-sm font-medium text-neutral-700">
              {t('branding.logo')}
            </label>
            <p id={`${logoId}-hint`} className="text-sm text-neutral-600">
              {t('branding.logoHint')}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <input
                id={logoId}
                type="file"
                accept="image/png"
                disabled={action.submitting}
                aria-invalid={Boolean(logoErrors) || undefined}
                aria-describedby={`${logoId}-hint${logoErrors ? ` ${logoId}-error` : ''}`}
                onChange={handleLogo}
                className="max-w-full text-sm text-neutral-700 file:mr-3 file:rounded-md file:border file:border-solid file:border-neutral-300 file:bg-white file:px-3 file:py-1.5 file:font-medium file:text-neutral-700 hover:file:bg-neutral-100"
              />
              {draft.has_logo && (
                <button
                  type="button"
                  disabled={action.submitting}
                  onClick={() => step('DELETE', '/branding/draft/logo', { revision })}
                  className={secondaryButton}
                >
                  {t('branding.removeLogo')}
                </button>
              )}
            </div>
            {logoErrors && (
              <p id={`${logoId}-error`} role="alert" className="mt-1 text-sm text-danger-700">
                {logoErrors[0]}
              </p>
            )}
          </div>
        </form>
      )}

      <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">{t('branding.preview')}</h2>
          {draft.updated_by && draft.has_changes && (
            <p className="text-sm text-neutral-600">{t('branding.changedBy', { name: draft.updated_by })}</p>
          )}
        </div>
        <BrandPreview preview={draft.preview} />
        {!canEdit && hasProblems && (
          <ul className="list-disc pl-5 text-sm text-danger-700">
            {Object.entries(problems).map(([field, messages]) => (
              <li key={field}>{messages[0]}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {canPublish ? (
            <>
              <PrimaryButton
                type="button"
                onClick={handlePublish}
                disabled={action.submitting || unsaved || hasProblems || !draft.has_changes}
              >
                {t('branding.publish')}
              </PrimaryButton>
              <span role="status" className="text-sm text-neutral-700">
                {t(done === 'published' ? 'branding.published' : publishHint)}
              </span>
            </>
          ) : (
            <p className="text-sm text-neutral-700">{t('branding.cannotPublish')}</p>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-neutral-900">{t('branding.versions')}</h2>
        <p className="text-sm text-neutral-600">{t('branding.versionsIntro')}</p>
        <ul className="divide-y divide-neutral-200">
          {settings.versions.map((v) => (
            <li key={v.version} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="flex min-w-0 items-center gap-3">
                <Swatch color={v.primary_color} />
                <Swatch color={v.accent_color} />
                <div className="min-w-0">
                  <p className="font-medium text-neutral-900">
                    {t('branding.version', { version: v.version })} · <SchoolName name={v.name} />
                    {v.version === settings.published_version && ` · ${t('branding.current')}`}
                  </p>
                  <p className="text-neutral-600">
                    {t('branding.publishedBy', { name: v.published_by ?? '—', date: formatDateTime(v.published_at) })}
                  </p>
                </div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={action.submitting}
                  onClick={() => handleRestore(v.version)}
                  aria-label={t('branding.restoreAria', { version: v.version })}
                  className={secondaryButton}
                >
                  {t('branding.restore')}
                </button>
              )}
            </li>
          ))}
          <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <p className="font-medium text-neutral-900">
              {t('branding.default')}
              {settings.published_version === 0 && ` · ${t('branding.current')}`}
            </p>
            {canEdit && (
              <button type="button" disabled={action.submitting} onClick={() => handleRestore(0)} className={secondaryButton}>
                {t('branding.reset')}
              </button>
            )}
          </li>
        </ul>
      </div>
    </>
  )
}

interface ColorFieldProps {
  label: string
  pickerLabel: string
  value: string
  /** Shown by the picker while the typed colour is incomplete. */
  fallback: string
  errors?: string[]
  onChange: (value: string) => void
}

/** Type the school's colour code, or pick a colour. */
function ColorField({ label, pickerLabel, value, fallback, errors, onChange }: ColorFieldProps) {
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <TextField
          label={label}
          required
          maxLength={7}
          spellCheck={false}
          value={value}
          errors={errors}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <input
        type="color"
        aria-label={pickerLabel}
        value={/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback}
        onChange={(e) => onChange(e.target.value)}
        className="mt-7 h-10 w-12 shrink-0 rounded-md border border-neutral-300 bg-white p-1"
      />
    </div>
  )
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="h-6 w-6 shrink-0 rounded-sm border border-neutral-300"
      style={{ backgroundColor: color }}
    />
  )
}
