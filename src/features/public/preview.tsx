import { BookOpen, CalendarCheck2, Check, CheckCircle2, Clock, Flag, PlayCircle, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import { MilestoneStepper } from '@/components/common/learning'
import { cn } from '@/lib/utils'

/**
 * Product previews for the marketing pages, drawn with the app's own pieces so they always
 * match the real screens. The numbers are an example week, not live data.
 */

const SCORES = [12, 21, 26, 32, 41, 46]

function MiniTrend({ values, className }: { values: number[]; className?: string }) {
  const w = 260
  const h = 84
  const max = 60
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 16) + 8, h - 8 - (v / max) * (h - 16)] as const)
  const line = pts.map((p) => p.join(',')).join(' ')
  const area = `8,${h - 8} ${line} ${w - 8},${h - 8}`
  const target = h - 8 - (50 / max) * (h - 16)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn('h-auto w-full', className)} aria-hidden>
      <defs>
        <linearGradient id="pv-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#6D1DF9" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#6D1DF9" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="8" x2={w - 8} y1={target} y2={target} stroke="#F2A727" strokeWidth="1.5" strokeDasharray="4 4" />
      <polygon points={area} fill="url(#pv-fill)" />
      <polyline points={line} fill="none" stroke="#6D1DF9" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 4.5 : 3} fill={i === pts.length - 1 ? '#6D1DF9' : '#fff'} stroke="#6D1DF9" strokeWidth="2" />
      ))}
    </svg>
  )
}

/** Hero composition: milestone card, score trend, today's tasks and two floating chips. */
export function StudentPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[520px]" role="img" aria-label="Preview of the GurukulAI student home: a Physics milestone from 40 to 50 marks, a rising weekly score and today's study tasks">
      <div className="absolute -inset-6 rounded-[40px] bg-gradient-to-br from-primary-200/60 via-white/0 to-gold-100/70 blur-2xl" aria-hidden />
      <div className="relative rounded-[28px] border border-white/70 bg-white/80 p-3 shadow-modal backdrop-blur-xl sm:p-4">
        <div className="rounded-[22px] bg-brand-gradient p-5 text-white">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">Physics milestone</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-success-text">
              <ShieldCheck className="size-3" /> Mentor approved
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-bold">
            40 <span className="text-white/60">→</span> 50 <span className="text-base font-medium text-white/70">marks</span>
          </p>
          <MilestoneStepper steps={[30, 40, 50]} current={50} reached={[30, 40]} onDark className="mt-4" />
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-[1.1fr_1fr]">
          <div className="rounded-[20px] border border-line bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-ink">Weekly score</p>
              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-success-text">
                <TrendingUp className="size-3.5" /> +5
              </span>
            </div>
            <MiniTrend values={SCORES} className="mt-2" />
            <div className="mt-1 flex justify-between text-[10px] text-ink-3">
              <span>6 weeks ago</span>
              <span>This week</span>
            </div>
          </div>
          <div className="rounded-[20px] border border-line bg-card p-4">
            <p className="text-[13px] font-semibold text-ink">Today</p>
            <ul className="mt-3 space-y-2.5">
              {[
                { icon: BookOpen, t: 'Read: Kirchhoff’s laws', done: true },
                { icon: PlayCircle, t: 'Watch: Wheatstone bridge', done: true },
                { icon: Flag, t: 'Practise 10 questions', done: false },
              ].map((x) => (
                <li key={x.t} className="flex items-center gap-2">
                  <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border-2', x.done ? 'border-success bg-success text-white' : 'border-line-strong')}>
                    {x.done && <Check className="size-3" />}
                  </span>
                  <span className={cn('truncate text-[12px]', x.done ? 'text-ink-3 line-through' : 'font-semibold text-ink')}>{x.t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="absolute -left-4 top-[46%] hidden rounded-2xl border border-line bg-card px-3.5 py-2.5 shadow-dropdown sm:block lg:-left-10 motion-safe:animate-[pop-in_600ms_300ms_both]">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <span className="flex size-7 items-center justify-center rounded-full bg-success-subtle text-success-text">
            <CheckCircle2 className="size-4" />
          </span>
          Correct! +4 marks
        </p>
      </div>
      <div className="absolute -right-3 -top-4 hidden rounded-2xl border border-line bg-card px-3.5 py-2.5 shadow-dropdown sm:block lg:-right-8 motion-safe:animate-[pop-in_600ms_500ms_both]">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <span className="flex size-7 items-center justify-center rounded-full bg-gold-100 text-gold-700">
            <Sparkles className="size-4" />
          </span>
          New plan ready
        </p>
      </div>
    </div>
  )
}

/** Parent weekly report preview (PA-07 look). */
export function ParentPreview({ className }: { className?: string }) {
  const days = [55, 80, 40, 95, 70, 0, 110]
  return (
    <div className={cn('relative mx-auto w-full max-w-[440px]', className)} role="img" aria-label="Preview of a parent's weekly report: 9 hours studied, 6 of 7 days active, Physics score up 9 marks">
      <div className="rounded-[26px] bg-card p-5 text-ink shadow-modal sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-caption font-semibold uppercase tracking-wide text-ink-3">Weekly report</p>
            <p className="font-display text-lg font-semibold">Riya · Class 12 · JEE</p>
          </div>
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
            <CalendarCheck2 className="size-5" />
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { l: 'Studied', v: '9 h 20 m' },
            { l: 'Days active', v: '6 / 7' },
            { l: 'Plan done', v: '82%' },
          ].map((s) => (
            <div key={s.l} className="rounded-xl bg-gray-50 p-2.5">
              <p className="text-[11px] text-ink-3">{s.l}</p>
              <p className="tabular font-display text-base font-semibold">{s.v}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex h-20 items-end gap-2" aria-hidden>
          {days.map((m, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <div className={cn('w-full rounded-md', m ? 'bg-primary-500' : 'bg-gray-100')} style={{ height: `${Math.max(6, (m / 110) * 64)}px` }} />
              <span className="text-[10px] text-ink-3">{'MTWTFSS'[i]}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-line px-3 py-2.5">
          <span className="text-sm font-semibold">Physics weekly test</span>
          <span className="tabular text-sm font-semibold">
            41 / 100 <span className="text-success-text">▲ 9</span>
          </span>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-gold-50 px-3 py-2.5 text-[13px] text-ink-2">
          <Clock className="mt-0.5 size-4 shrink-0 text-gold-700" />
          Advice: 20 minutes on Kirchhoff’s laws each day before Sunday’s test.
        </p>
      </div>
    </div>
  )
}
