import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from 'react'

const controlClass =
  'mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 focus:border-primary-600 focus:outline-none aria-invalid:border-danger-600'

interface FieldProps {
  label: string
  /** Messages from the API's `errors.<field>`. */
  errors?: string[]
}

/**
 * Label, control, and error message. The error sits outside the <label> and is
 * linked with aria-describedby, so screen readers announce it without it
 * becoming part of the field's name.
 */
function useFieldIds(errors?: string[]) {
  const id = useId()
  const errorId = `${id}-error`
  const invalid = Boolean(errors?.length)
  return {
    id,
    errorId,
    controlProps: {
      id,
      'aria-invalid': invalid || undefined,
      'aria-describedby': invalid ? errorId : undefined,
    },
  }
}

export function TextField({ label, errors, ...input }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const { id, errorId, controlProps } = useFieldIds(errors)
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-neutral-700">
        {label}
      </label>
      <input {...input} {...controlProps} className={controlClass} />
      <FieldErrors id={errorId} errors={errors} />
    </div>
  )
}

export function TextAreaField({
  label,
  hint,
  errors,
  ...textarea
}: FieldProps & { hint?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { id, errorId, controlProps } = useFieldIds(errors)
  const hintId = `${id}-hint`
  const describedBy = [hint ? hintId : null, controlProps['aria-describedby']].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-neutral-700">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-xs text-neutral-600">
          {hint}
        </p>
      )}
      <textarea {...textarea} {...controlProps} aria-describedby={describedBy} className={controlClass} />
      <FieldErrors id={errorId} errors={errors} />
    </div>
  )
}

export function SelectField({
  label,
  errors,
  children,
  ...select
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  const { id, errorId, controlProps } = useFieldIds(errors)
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-neutral-700">
        {label}
      </label>
      <select {...select} {...controlProps} className={controlClass}>
        {children}
      </select>
      <FieldErrors id={errorId} errors={errors} />
    </div>
  )
}

function FieldErrors({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null
  return (
    <p id={id} className="mt-1 text-sm text-danger-700">
      {errors[0]}
    </p>
  )
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-md border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-800">
      {message}
    </p>
  )
}

export function PrimaryButton({ children, ...button }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...button}
      className="rounded-md bg-primary-700 px-4 py-2 font-medium text-white hover:bg-primary-800 disabled:opacity-60"
    >
      {children}
    </button>
  )
}

export function DangerButton({ children, ...button }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...button}
      className="rounded-md border border-danger-300 px-3 py-1.5 text-sm font-medium text-danger-700 hover:bg-danger-50 disabled:opacity-60"
    >
      {children}
    </button>
  )
}
