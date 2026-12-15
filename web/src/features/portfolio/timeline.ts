import type { PortfolioEntry, PortfolioKind } from '../../types/portfolio'

const kinds: PortfolioKind[] = ['activity', 'interest', 'achievement']

/** Entries by month, in the order given (newest first). */
export function byMonth(entries: PortfolioEntry[]): { month: string; entries: PortfolioEntry[] }[] {
  const months = new Map<string, PortfolioEntry[]>()
  for (const entry of entries) {
    const month = entry.occurred_on.slice(0, 7)
    months.set(month, [...(months.get(month) ?? []), entry])
  }
  return [...months].map(([month, list]) => ({ month, entries: list }))
}

/** How many shared entries there are of each kind; the reader's own drafts and withdrawn entries do not count. */
export function countKinds(entries: PortfolioEntry[]): { kind: PortfolioKind; count: number }[] {
  const shared = entries.filter((e) => !e.status || e.status === 'shared')
  return kinds.map((kind) => ({ kind, count: shared.filter((e) => e.kind === kind).length })).filter((k) => k.count > 0)
}
