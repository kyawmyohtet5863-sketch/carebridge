import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { useI18n } from '../../i18n/I18nContext'
import { markPoints, type MarksMonth, subjectLines } from './marksLines'

const HEIGHT = 240
const TOP = 12
const BOTTOM = 28
const LEFT = 40
const RIGHT = 16

/** Eight colours in a fixed order (index.css); from the ninth subject on they repeat with a dashed line. */
const lineColor = (index: number) => `var(--chart-${(index % 8) + 1})`
const lineDash = (index: number) => (index >= 8 ? '6 4' : undefined)

/**
 * One child's published marks, one line per subject, month by month. Never
 * compared with other children. Every number is also in the table below it.
 */
export function MarksChart({ months, caption }: { months: MarksMonth[]; caption: string }) {
  const { t, formatDate } = useI18n()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [active, setActive] = useState<number | null>(null)
  const [only, setOnly] = useState<string | null>(null)

  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const { lines, top, inMarks } = subjectLines(months)
  const x = (i: number) => LEFT + (i * (width - LEFT - RIGHT)) / Math.max(1, months.length - 1)
  const y = (share: number) => TOP + (1 - share) * (HEIGHT - TOP - BOTTOM)
  const label = (mark: { mark: number | null; not_assessed: boolean; max_mark: number } | undefined) =>
    !mark || (mark.mark === null && !mark.not_assessed)
      ? '—'
      : mark.mark === null
        ? t('report.notAssessed')
        : t('marksChart.outOf', { mark: mark.mark, max: mark.max_mark })
  /** The read-out sits beside its month, on the side with more room, and never leaves the chart (it is at most 240 wide). */
  const beside = (i: number) => {
    const room = Math.max(0, width - 240)
    return x(i) > width / 2 ? { right: Math.min(width - x(i) + 12, room) } : { left: Math.min(x(i) + 12, room) }
  }
  const dim = (code: string) => (only !== null && only !== code ? 0.15 : 1)

  function point(event: PointerEvent<SVGSVGElement>) {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left
    const step = (width - LEFT - RIGHT) / Math.max(1, months.length - 1)
    setActive(Math.min(months.length - 1, Math.max(0, Math.round((at - LEFT) / step))))
  }

  function move(event: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (event.key === 'Escape') setActive(null)
    if (!by) return
    event.preventDefault()
    setActive((now) => (now === null ? (by > 0 ? 0 : months.length - 1) : Math.min(months.length - 1, Math.max(0, now + by))))
  }

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-2 gap-y-1" aria-label={t('marksChart.subjects')}>
        {lines.map((line, i) => (
          <li key={line.code}>
            <button
              type="button"
              aria-pressed={only === line.code}
              onClick={() => setOnly(only === line.code ? null : line.code)}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-neutral-100 ${only === line.code ? 'bg-neutral-100 font-medium text-neutral-900' : 'text-neutral-700'}`}
            >
              <svg width="20" height="8" aria-hidden="true">
                <line x1="0" x2="20" y1="4" y2="4" strokeWidth="2" stroke={lineColor(i)} strokeDasharray={lineDash(i)} />
              </svg>
              {line.name}
            </button>
          </li>
        ))}
      </ul>

      <div ref={box} className="relative">
        <svg
          width="100%"
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          role="img"
          tabIndex={0}
          aria-label={t('marksChart.aria', { caption })}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          onKeyDown={move}
          onBlur={() => setActive(null)}
          className="block touch-pan-y"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((share) => (
            <g key={share}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(share)} y2={y(share)} className="stroke-neutral-200" strokeWidth="1" />
              <text x={LEFT - 6} y={y(share) + 4} textAnchor="end" className="fill-neutral-600 text-xs">
                {inMarks ? Math.round(share * top * 10) / 10 : `${share * 100}%`}
              </text>
            </g>
          ))}
          {months.map((m, i) => (
            <text
              key={m.id}
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor={i === months.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}
              className="fill-neutral-600 text-xs"
            >
              {formatDate(`${m.starts_on}T00:00:00`, { month: 'short' })}
            </text>
          ))}
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={TOP} y2={HEIGHT - BOTTOM} className="stroke-neutral-400" strokeWidth="1" />
          )}
          {lines.map((line, i) => (
            <g key={line.code} opacity={dim(line.code)}>
              {/* A month without a mark is a gap, never a line drawn across it. */}
              {markPoints(line).map((run) => (
                <polyline
                  key={run[0].month}
                  points={run.map((p) => `${x(p.month)},${y(p.share)}`).join(' ')}
                  fill="none"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  stroke={lineColor(i)}
                  strokeDasharray={lineDash(i)}
                />
              ))}
              {markPoints(line)
                .flat()
                .map((p) => (
                  <circle key={p.month} cx={x(p.month)} cy={y(p.share)} r="4" fill={lineColor(i)} className="stroke-white" strokeWidth="2" />
                ))}
            </g>
          ))}
        </svg>
        {active !== null && (
          <div
            role="status"
            style={beside(active)}
            className="pointer-events-none absolute top-2 z-10 max-w-60 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm shadow-md"
          >
            <p className="font-medium text-neutral-900">{months[active].name}</p>
            <ul>
              {lines.map((line, i) => (
                <li key={line.code} className="flex items-center gap-2 text-neutral-700">
                  <svg width="12" height="8" aria-hidden="true">
                    <line x1="0" x2="12" y1="4" y2="4" strokeWidth="2" stroke={lineColor(i)} strokeDasharray={lineDash(i)} />
                  </svg>
                  <span className="font-medium text-neutral-900">{label(line.marks[active])}</span> {line.name}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <details className="text-sm">
        <summary className="w-fit cursor-pointer py-2 font-medium text-primary-700">{t('marksChart.table')}</summary>
        <div className="mt-2 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-left">
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('marksChart.month')}
                </th>
                {lines.map((line) => (
                  <th key={line.code} scope="col" className="px-3 py-2 font-medium">
                    {line.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {months.map((m, i) => (
                <tr key={m.id}>
                  <th scope="row" className="px-3 py-2 font-medium text-neutral-900">
                    {m.name}
                  </th>
                  {lines.map((line) => (
                    <td key={line.code} className="whitespace-nowrap px-3 py-2 text-neutral-900">
                      {label(line.marks[i])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
