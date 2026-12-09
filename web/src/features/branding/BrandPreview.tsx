import { type Locale, translate, useI18n } from '../../i18n/I18nContext'
import type { MessageKey } from '../../i18n/en'
import type { BrandingSettings } from '../../types/branding'
import type { Theme } from '../../types/user'
import { colorVariables } from './BrandingContext'
import { BrandMark } from './BrandMark'

type Preview = BrandingSettings['draft']['preview']

/**
 * The saved draft on a computer and a phone, in both languages, light and
 * dark, whatever the reader's own choice. These are
 * pictures of screens: the same classes as the real ones, with the draft's
 * colours set on the frame only, and nothing in them to click.
 */
export function BrandPreview({ preview }: { preview: Preview }) {
  const { t } = useI18n()

  return (
    <div className="flex flex-wrap items-start gap-6">
      <figure className="min-w-0 flex-1 basis-80">
        <figcaption className="mb-2 text-sm text-neutral-600">{t('branding.previewComputer')}</figcaption>
        <Screen preview={preview} locale="en" theme="light" wide />
      </figure>
      <figure className="w-64">
        <figcaption className="mb-2 text-sm text-neutral-600">{t('branding.previewPhone')}</figcaption>
        <Screen preview={preview} locale="my" theme="dark" />
      </figure>
    </div>
  )
}

interface ScreenProps {
  preview: Preview
  locale: Locale
  theme: Theme
  wide?: boolean
}

function Screen({ preview, locale, theme, wide = false }: ScreenProps) {
  const text = (key: MessageKey) => translate(locale, key)

  return (
    <div
      aria-hidden="true"
      lang={locale}
      data-theme={theme}
      data-testid={`preview-${locale}`}
      style={colorVariables(preview.colors)}
      className={`overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50 text-sm ${locale === 'my' ? 'myanmar-page' : ''}`}
    >
      <div className="border-b border-neutral-200 bg-white px-4 py-3">
        <BrandMark name={preview.name} logo={preview.logo} />
      </div>
      <div className="flex gap-4 p-4">
        {wide && (
          <div className="w-28 shrink-0 space-y-1 font-medium">
            <p className="rounded-md bg-primary-50 px-3 py-2 text-primary-800">{text('nav.overview')}</p>
            <p className="px-3 py-2 text-neutral-700">{text('nav.students')}</p>
            <p className="px-3 py-2 text-neutral-700">{text('nav.reports')}</p>
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-lg font-semibold text-neutral-900">{text('parent.title')}</p>
          <p className="rounded-md border border-accent-200 bg-accent-50 px-3 py-2 text-accent-900">
            {text('parent.noReports')}
          </p>
          <p className="text-primary-700 underline">{text('parent.emptyLink')}</p>
          <p className="inline-block rounded-md bg-primary-700 px-4 py-2 font-medium text-white">
            {text('parent.addChild')}
          </p>
        </div>
      </div>
    </div>
  )
}
