import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SubjectId } from '@/data/types'
import { cn } from '@/lib/utils'

/**
 * Shared charts (recharts). One look everywhere: thin grid, no chart borders,
 * a legend with text labels, tooltips on hover and focus, and a text summary for screen readers.
 */

/** One colour per subject, used in every chart and legend. */
export const SUBJECT_COLOR: Record<SubjectId | 'combined', string> = {
  physics: '#6D1DF9',
  chemistry: '#D97706',
  maths: '#2563EB',
  biology: '#15803D',
  combined: '#0B1437',
}

/** Neutral series colours for non-subject data. */
export const SERIES = ['#6D1DF9', '#F2A727', '#2563EB', '#15803D', '#C026D3', '#0B1437']

const AXIS = { fontSize: 12, fill: '#6B7280' }
const GRID = '#EEF0F5'

export interface SeriesDef {
  key: string
  label: string
  color: string
  /** Dashed line, e.g. for a target or a comparison. */
  dashed?: boolean
}

export function ChartLegend({ items, className }: { items: { label: ReactNode; color: string; dashed?: boolean }[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1.5 text-caption font-semibold text-ink-2', className)}>
      {items.map((i, n) => (
        <li key={n} className="flex items-center gap-1.5">
          <span className={cn('h-0.5 w-4 rounded-full', i.dashed && 'border-t-2 border-dashed bg-transparent')} style={i.dashed ? { borderColor: i.color } : { background: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  )
}

function TooltipBox({ active, payload, label, unit }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string }[]; label?: ReactNode; unit?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-card px-3 py-2 text-caption shadow-dropdown">
      {label != null && <p className="mb-1 font-semibold text-ink">{label}</p>}
      <ul className="space-y-0.5">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center gap-2 text-ink-2">
            <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
            {p.name}
            <span className="tabular ml-auto pl-3 font-semibold text-ink">
              {p.value ?? '—'}
              {p.value != null && unit}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface LineTrendProps<T> {
  data: T[]
  xKey: keyof T & string
  lines: SeriesDef[]
  /** Horizontal target line, e.g. the milestone. */
  target?: { value: number; label: string }
  yDomain?: [number, number | 'auto']
  height?: number
  unit?: string
  /** Text summary read by screen readers instead of the chart. */
  summary: string
  showLegend?: boolean
  className?: string
}

/** Trend over time: weekly scores (ST-21, PA-03), engagement (AD-01, AD-18). */
export function LineTrend<T extends Record<string, unknown>>({ data, xKey, lines, target, yDomain = [0, 'auto'], height = 240, unit, summary, showLegend = true, className }: LineTrendProps<T>) {
  return (
    <figure className={cn('w-full', className)}>
      {showLegend && <ChartLegend className="mb-3" items={[...lines.map((l) => ({ label: l.label, color: l.color, dashed: l.dashed })), ...(target ? [{ label: target.label, color: '#9CA3AF', dashed: true }] : [])]} />}
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data as Record<string, unknown>[]} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey={xKey as string} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} domain={yDomain} allowDecimals={false} width={44} />
            <Tooltip content={<TooltipBox unit={unit} />} cursor={{ stroke: '#CBCFDD', strokeDasharray: '3 3' }} />
            {target && <ReferenceLine y={target.value} stroke="#9CA3AF" strokeDasharray="6 4" ifOverflow="extendDomain" />}
            {lines.map((l) => (
              <Line
                key={l.key}
                type="monotone"
                dataKey={l.key}
                name={l.label}
                stroke={l.color}
                strokeWidth={2.5}
                strokeDasharray={l.dashed ? '6 4' : undefined}
                dot={{ r: 3.5, strokeWidth: 2, fill: '#fff' }}
                activeDot={{ r: 5 }}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  )
}

export interface BarsProps<T> {
  data: T[]
  xKey: keyof T & string
  bars: SeriesDef[]
  stacked?: boolean
  /** Horizontal bars: categories down the side (good for long topic names). */
  horizontal?: boolean
  height?: number
  unit?: string
  summary: string
  showLegend?: boolean
  className?: string
}

/** Comparisons: minutes per day (PA-02), score spread (AD-18), subject split (ST-17). */
export function Bars<T extends Record<string, unknown>>({ data, xKey, bars, stacked, horizontal, height = 240, unit, summary, showLegend = bars.length > 1, className }: BarsProps<T>) {
  return (
    <figure className={cn('w-full', className)}>
      {showLegend && <ChartLegend className="mb-3" items={bars.map((b) => ({ label: b.label, color: b.color }))} />}
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data as Record<string, unknown>[]} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, bottom: 0, left: horizontal ? 8 : -12 }} barCategoryGap="28%">
            <CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
            {horizontal ? (
              <>
                <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey={xKey as string} tick={AXIS} tickLine={false} axisLine={false} width={120} />
              </>
            ) : (
              <>
                <XAxis dataKey={xKey as string} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
              </>
            )}
            <Tooltip content={<TooltipBox unit={unit} />} cursor={{ fill: '#F4EEFF', opacity: 0.6 }} />
            {bars.map((b, i) => (
              <Bar
                key={b.key}
                dataKey={b.key}
                name={b.label}
                fill={b.color}
                stackId={stacked ? 's' : undefined}
                radius={stacked ? (i === bars.length - 1 ? (horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]) : 0) : horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]}
                maxBarSize={40}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  )
}

/** Tiny inline trend for tables and tiles. */
export function Sparkline({ values, color = '#6D1DF9', width = 96, height = 28, label }: { values: number[]; color?: string; width?: number; height?: number; label: string }) {
  if (values.length < 2) return <span className="text-caption text-ink-3">—</span>
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (width - 4) + 2},${height - 3 - ((v - min) / span) * (height - 6)}`).join(' ')
  const last = pts.split(' ').pop()!.split(',')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2.75} fill={color} />
    </svg>
  )
}
