import type { ReportMark } from '../../types/parent'

/** One published report, as a point in time. */
export interface MarksMonth {
  id: string
  name: string
  starts_on: string
  subjects: ReportMark[]
}

interface SubjectLine {
  code: string
  name: string
  /** One per month; undefined when the report did not have the subject. */
  marks: (ReportMark | undefined)[]
}

/**
 * The months (oldest first) turned into one line per subject, by code, in a
 * fixed order so a subject keeps its colour. The scale is in marks when every
 * mark is out of the same number, and otherwise in percent of full marks.
 */
export function subjectLines(months: MarksMonth[]): { lines: SubjectLine[]; top: number; inMarks: boolean } {
  const names = new Map<string, string>()
  for (const month of months) for (const s of month.subjects) names.set(s.code, s.name)
  const lines = [...names]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, name]) => ({ code, name, marks: months.map((m) => m.subjects.find((s) => s.code === code)) }))
  const tops = new Set(months.flatMap((m) => m.subjects.map((s) => Number(s.max_mark))))
  return { lines, top: [...tops][0] ?? 100, inMarks: tops.size === 1 }
}

/** The line in unbroken runs of months with a mark; `share` is the part of full marks. */
export function markPoints(line: SubjectLine): { month: number; share: number }[][] {
  const runs: { month: number; share: number }[][] = []
  let open = false
  line.marks.forEach((m, month) => {
    if (!m || m.mark === null) {
      open = false
      return
    }
    if (!open) runs.push([])
    open = true
    runs[runs.length - 1].push({ month, share: Number(m.mark) / Number(m.max_mark) })
  })
  return runs
}
