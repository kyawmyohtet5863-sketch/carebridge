/** A small "new" marker next to something the reader has not seen yet. */
export function NewBadge({ label }: { label: string }) {
  return (
    <span className="inline-block rounded-full bg-accent-50 px-2 py-0.5 align-middle text-xs font-medium text-accent-900">{label}</span>
  )
}
