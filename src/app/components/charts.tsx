import type { TrendPoint } from '../lib/api'
import { dateShort, money } from '../lib/format'

export function RevenueBars({ points }: { points: TrendPoint[] }) {
  const max = Math.max(...points.map((point) => point.revenue), 1)
  const peak = points.reduce((best, point) => (point.revenue > best.revenue ? point : best), points[0])

  return (
    <div>
      <div className="flex h-[172px] items-end gap-[5px]">
        {points.map((point) => {
          const height = point.revenue === 0 ? 3 : Math.max(6, (point.revenue / max) * 100)
          const isPeak = point.date === peak?.date && point.revenue > 0
          return (
            <div key={point.date} className="group relative flex h-full flex-1 items-end" title={`${dateShort(point.date)} · ${money(point.revenue)}`}>
              <div
                className={`w-full rounded-t-[4px] transition-colors duration-200 ${isPeak ? 'bg-accent' : 'bg-[#e0d5c6] group-hover:bg-[#c9b9a5]'}`}
                style={{ height: `${height}%` }}
              />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-[7px] bg-fg px-2 py-1 text-[10.5px] text-bg group-hover:block">
                {dateShort(point.date)} · {money(point.revenue)}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex items-center justify-between text-[11px] text-faint">
        <span>{points[0] ? dateShort(points[0].date) : ''}</span>
        <span>Today</span>
      </div>
    </div>
  )
}

export function RankBars({ rows }: { rows: { label: string; value: number; caption: string }[] }) {
  const max = Math.max(...rows.map((row) => row.value), 1)
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate">{row.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{row.caption}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent/70" style={{ width: `${Math.max(4, (row.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function StockMeter({ stock, reorder }: { stock: number; reorder: number }) {
  const ceiling = Math.max(reorder * 3, stock, 1)
  const width = Math.min(100, (stock / ceiling) * 100)
  const tone = stock === 0 ? 'bg-[#b4503a]' : stock <= reorder ? 'bg-[#c08a2c]' : 'bg-[#4c7a55]'
  return (
    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(stock === 0 ? 0 : 3, width)}%` }} />
    </div>
  )
}
