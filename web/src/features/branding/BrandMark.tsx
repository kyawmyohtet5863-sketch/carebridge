import { useState } from 'react'

const PLACEHOLDER = '/logo-placeholder.svg'

/**
 * The school's logo and name. Without a logo, or when it cannot be loaded,
 * the CareBridge placeholder (planning report v1.1, section 6).
 */
export function BrandMark({ name, logo }: { name: string; logo: string | null }) {
  const [failed, setFailed] = useState<string | null>(null)
  const src = logo && logo !== failed ? logo : PLACEHOLDER

  return (
    <span className="flex min-w-0 items-center gap-2 text-lg font-semibold text-primary-800">
      {/* Decorative: the name is right next to it. */}
      <img
        src={src}
        alt=""
        // A school's logo is made for white paper: in dark mode it keeps a white background.
        className={`h-7 w-auto max-w-28 shrink-0 object-contain ${src === PLACEHOLDER ? '' : 'bg-(--logo-plate)'}`}
        onError={() => setFailed(logo)}
      />
      <SchoolName name={name} />
    </span>
  )
}

/** The name as the school typed it, in a Myanmar font when it needs one, whatever the page's language. */
export function SchoolName({ name }: { name: string }) {
  return (
    <span lang={/\p{Script=Myanmar}/u.test(name) ? 'my' : undefined} className="min-w-0 wrap-anywhere">
      {name}
    </span>
  )
}
