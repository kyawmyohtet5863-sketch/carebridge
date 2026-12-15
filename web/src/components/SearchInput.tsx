import { useEffect, useRef, useState } from 'react'

interface SearchInputProps {
  label: string
  onSearch: (term: string) => void
  /** Wait this long after the last keystroke before searching. */
  delayMs?: number
}

/**
 * A search box that reports its value after the user pauses typing.
 * `onSearch` is only called when the trimmed term actually changes, so callers
 * can safely reset to page 1 inside it.
 */
export function SearchInput({ label, onSearch, delayMs = 300 }: SearchInputProps) {
  const [value, setValue] = useState('')
  const lastReported = useRef('')
  const onSearchRef = useRef(onSearch)

  useEffect(() => {
    onSearchRef.current = onSearch
  }, [onSearch])

  useEffect(() => {
    const term = value.trim()
    if (term === lastReported.current) return
    const timer = setTimeout(() => {
      lastReported.current = term
      onSearchRef.current(term)
    }, delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      className="w-full max-w-sm rounded-md border border-neutral-300 bg-white px-3 py-2 focus:border-primary-600 focus:outline-none"
    />
  )
}
