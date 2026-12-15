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

/** Only shared entries count: not the reader's own drafts or withdrawn entries. */
export const isCounted = (entry: PortfolioEntry) => !entry.status || entry.status === 'shared'

/** How many shared entries there are of each kind. */
export function countKinds(entries: PortfolioEntry[]): { kind: PortfolioKind; count: number }[] {
  const shared = entries.filter(isCounted)
  return kinds.map((kind) => ({ kind, count: shared.filter((e) => e.kind === kind).length })).filter((k) => k.count > 0)
}
