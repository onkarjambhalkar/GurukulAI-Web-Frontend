import { useEffect, useRef, useState, type RefObject } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import Hls from 'hls.js'
import { BookOpen, Clock, Flag, Gauge, Loader2, PenLine, PlayCircle, RotateCcw, TriangleAlert, WifiLow } from 'lucide-react'
import { usePageMeta } from '@/app/page-meta'
import { useUser } from '@/data/session'
import { useDb, type DB } from '@/data/db'
import { SUBJECT_NAME, type Chapter } from '@/data/types'
import { isLocked, masteryMap } from '@/data/services/students'
import { videoFor } from '@/data/seed/content'
import { Card } from '@/components/ui/card'
import { AiBadge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { Switch } from '@/components/ui/overlay'
import { RichText } from '@/components/common/tex'
import { Locked } from '@/components/common/status'
import { formatClock } from '@/lib/format'
import { cn } from '@/lib/utils'
import { paths } from '../paths'
import { chapterNo, notesFor, prefsOf, progressOf, questionCountByTopic, saveVideo, sectionsFor, setPrefs, studentChapter } from './data'
import { LearnNotFound, ReportButton, useVisit } from './parts'

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]

function videoData(d: DB, id: string, chapter: Chapter) {
  const p = progressOf(d, id, chapter.id)
  const map = masteryMap(d, id)
  const counts = questionCountByTopic(d, id, chapter)
  const practise = [...chapter.topics].filter((t) => counts.get(t.id)).sort((a, b) => (map.get(a.id)?.value ?? -1) - (map.get(b.id)?.value ?? -1))[0] ?? chapter.topics[0]
  return {
    video: videoFor(chapter.id, chapter.name),
    position: p?.videoPosition ?? 0,
    watched: p?.videoWatched ?? 0,
    note: notesFor(d, chapter.id),
    hasBook: sectionsFor(d, chapter.id).length > 0,
    practise,
    prefs: prefsOf(d, id),
    locked: isLocked(d, id),
  }
}

/** ST-11 Video lecture: HLS player with timestamps, speed, Low data, resume, and a practise prompt at the end. */
export default function VideoPage() {
  const user = useUser()
  const { subject, chapter: chapterId } = useParams()
  const chapter = useDb((d) => studentChapter(d, user.id, chapterId), [user.id, chapterId])
  usePageMeta({ title: chapter ? `${chapter.name}: video` : 'Video lecture', back: chapter ? paths.chapter(chapter) : paths.learn, hideDesktopTitle: !!chapter })

  if (!chapter) return <LearnNotFound />
  if (chapter.subject !== subject) return <Navigate to={paths.video(chapter)} replace />
  return <Lecture key={chapter.id} chapter={chapter} />
}

type V = ReturnType<typeof videoData>

function Lecture({ chapter }: { chapter: Chapter }) {
  const user = useUser()
  // Read once for the player; progress writes during playback must not restart it.
  const v = useDb((d) => videoData(d, user.id, chapter), [user.id, chapter])
  const [time, setTime] = useState(0)
  const seekRef = useRef<(t: number) => void>(() => {})
  const segments = v.video.timestamps
  const curSeg = segments.reduce((acc, s, i) => (time >= s.t ? i : acc), 0)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        <Locked locked={v.locked}>
          <Player chapter={chapter} v={v} onTime={setTime} seekRef={seekRef} />
        </Locked>

        <div>
          <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-ink-3">
            <PlayCircle className="size-4 text-primary-600" aria-hidden /> Video lecture
            <span aria-hidden>·</span> {SUBJECT_NAME[chapter.subject]} · Class {chapter.classLevel} · {chapterNo(chapter)}
          </p>
          <h1 className="t-h2 mt-1 text-ink">{v.video.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4" aria-hidden /> {Math.round(v.video.durationSec / 60)} min
            </span>
            <span>{segments.length} parts</span>
            <span className="tabular">{v.watched >= 100 ? 'Watched' : v.watched ? `${v.watched}% watched` : 'Not watched yet'}</span>
          </p>
        </div>
      </div>

      <aside className="min-w-0 space-y-4" aria-label="About this lecture">
        <Card padded={false}>
          <h2 className="t-h3 px-5 pt-5 text-ink">In this lecture</h2>
          <ol className="mt-2 pb-2">
            {segments.map((s, i) => {
              const active = i === curSeg && time > 0
              return (
                <li key={s.t}>
                  <button
                    type="button"
                    disabled={v.locked}
                    onClick={() => seekRef.current(s.t)}
                    aria-current={active ? 'true' : undefined}
                    className={cn('flex min-h-11 w-full items-center gap-3 px-5 py-2 text-left transition-colors disabled:cursor-not-allowed', active ? 'bg-primary-50' : 'hover:bg-gray-50')}
                  >
                    <span className={cn('tabular w-12 shrink-0 rounded-md px-1.5 py-0.5 text-center text-caption font-bold', active ? 'bg-primary-600 text-white' : 'bg-gray-100 text-ink-2')}>{formatClock(s.t)}</span>
                    <span className={cn('min-w-0 flex-1 text-sm', active ? 'font-semibold text-primary-800' : 'font-medium text-ink')}>{s.label}</span>
                    {active && <span className="text-caption font-semibold text-primary-700">Playing</span>}
                  </button>
                </li>
              )
            })}
          </ol>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="t-h3 text-ink">Related notes</h2>
            {v.note?.ai && <AiBadge />}
          </div>
          {v.note ? (
            <>
              <ul className="mt-3 space-y-2.5">
                {v.note.keyIdeas.slice(0, 3).map((k, i) => (
                  <li key={i} className="flex gap-2.5 text-sm text-ink-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary-400" aria-hidden />
                    <RichText as="span" text={k} className="line-clamp-3" />
                  </li>
                ))}
              </ul>
              <Link to={paths.notes(chapter)} className={cn(buttonClasses('subtle', 'sm'), 'mt-4 w-full')}>
                <PenLine aria-hidden /> Open the short notes
              </Link>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-3">Short notes for this chapter are being written.</p>
          )}
          {v.hasBook && (
            <Link to={paths.textbook(chapter)} className="mt-3 flex items-center justify-center gap-2 text-sm font-semibold text-primary-700 hover:underline">
              <BookOpen className="size-4" aria-hidden /> Read it in the book
            </Link>
          )}
        </Card>

        {!v.locked && (
          <div className="flex justify-center">
            <ReportButton target={{ studentId: user.id, kind: 'video', itemId: chapter.id, chapterId: chapter.id, preview: `Video: ${v.video.title}` }} />
          </div>
        )}
      </aside>
    </div>
  )
}

/* ------------------------------------------------------------------ player */

function applyLowData(hls: Hls, on: boolean) {
  if (!hls.levels.length) return
  if (on) {
    const lowest = hls.levels.reduce((best, l, i) => (l.height < hls.levels[best].height ? i : best), 0)
    hls.autoLevelCapping = lowest
    hls.nextLevel = lowest
  } else {
    hls.autoLevelCapping = -1
    hls.nextLevel = -1
  }
}

type PlayerState = 'loading' | 'ready' | 'error' | 'unavailable'

function Player({ chapter, v, onTime, seekRef }: { chapter: Chapter; v: V; onTime: (t: number) => void; seekRef: RefObject<(t: number) => void> }) {
  const user = useUser()
  const visit = useVisit()
  const videoRef = useRef<HTMLVideoElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  const [state, setState] = useState<PlayerState>(v.video.status === 'ready' ? 'loading' : 'unavailable')
  const [buffering, setBuffering] = useState(false)
  const [ended, setEnded] = useState(false)
  const [height, setHeight] = useState<number | null>(null)
  const [resumedAt, setResumedAt] = useState<number | null>(null)
  const [retry, setRetry] = useState(0)
  const [nativeHls, setNativeHls] = useState(false)
  const start = useRef(v.position)
  const track = useRef({ started: false, maxReached: v.position, watched: 0, lastT: 0, lastSave: 0 })
  const lowData = v.prefs.lowData
  const lowRef = useRef(lowData)
  lowRef.current = lowData

  const persist = useRef(() => {})
  persist.current = () => {
    const el = videoRef.current
    if (!el || !track.current.started) return
    saveVideo(user.id, chapter, { position: el.currentTime, duration: el.duration || v.video.durationSec, maxReached: track.current.maxReached, visitId: visit.id, watchedSec: track.current.watched })
    track.current.lastSave = Date.now()
  }

  seekRef.current = (t: number) => {
    const el = videoRef.current
    if (!el || state === 'error') return
    el.currentTime = t
    setEnded(false)
    setResumedAt(null)
    el.play().catch(() => {})
  }

  // Attach the stream: hls.js where Media Source works, the browser's own HLS on Safari.
  useEffect(() => {
    if (v.locked || v.video.status !== 'ready') return
    const el = videoRef.current
    if (!el) return
    setState('loading')
    setEnded(false)
    const keep = persist
    if (Hls.isSupported()) {
      let recovered = false
      const hls = new Hls({ capLevelToPlayerSize: true })
      hlsRef.current = hls
      hls.on(Hls.Events.MANIFEST_PARSED, () => applyLowData(hls, lowRef.current))
      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => setHeight(hls.levels[data.level]?.height ?? null))
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true
          hls.recoverMediaError()
          return
        }
        setState('error')
        setBuffering(false)
      })
      hls.loadSource(v.video.src)
      hls.attachMedia(el)
      return () => {
        keep.current()
        hls.destroy()
        hlsRef.current = null
      }
    }
    if (el.canPlayType('application/vnd.apple.mpegurl')) {
      setNativeHls(true)
      el.src = v.video.src
      return () => {
        keep.current()
        el.removeAttribute('src')
        el.load()
      }
    }
    setState('error')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry, v.locked])

  // Low data switch caps the stream at its lowest quality.
  useEffect(() => {
    if (hlsRef.current) applyLowData(hlsRef.current, lowData)
  }, [lowData])

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = v.prefs.speed
  }, [v.prefs.speed])

  // Hide the "Resumed" chip after a few seconds.
  useEffect(() => {
    if (resumedAt == null) return
    const t = setTimeout(() => setResumedAt(null), 8000)
    return () => clearTimeout(t)
  }, [resumedAt])

  // Save when the tab is hidden (phone locked, app switched).
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && persist.current()
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  const quality = lowData ? `Low data${height ? ` · ${height}p` : ''}` : `Auto${height ? ` · ${height}p` : ''}`

  return (
    <div className="space-y-3">
      <div className="relative aspect-video overflow-hidden rounded-3xl bg-navy-950 shadow-raised">
        {state === 'unavailable' ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-white">
            <Loader2 className="size-8 animate-spin text-white/70" aria-hidden />
            <p className="font-display text-lg font-semibold">This lecture is being processed</p>
            <p className="text-sm text-white/70">It will be ready to watch soon. Read the notes meanwhile.</p>
          </div>
        ) : (
          <video
            ref={videoRef}
            className="size-full bg-navy-950"
            controls
            playsInline
            preload="metadata"
            aria-label={v.video.title}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget
              el.playbackRate = v.prefs.speed
              const at = start.current
              if (at > 5 && at < el.duration - 10) {
                el.currentTime = at
                setResumedAt(at)
                track.current.started = true
              }
              setState('ready')
            }}
            onWaiting={() => setBuffering(true)}
            onCanPlay={() => setBuffering(false)}
            onPlaying={() => {
              setBuffering(false)
              setEnded(false)
              track.current.started = true
            }}
            onTimeUpdate={(e) => {
              const el = e.currentTarget
              const t = el.currentTime
              const delta = t - track.current.lastT
              if (!el.paused && delta > 0 && delta < 2) track.current.watched += delta / el.playbackRate
              track.current.lastT = t
              track.current.maxReached = Math.max(track.current.maxReached, t)
              onTime(Math.floor(t))
              if (track.current.started && Date.now() - track.current.lastSave > 5000) persist.current()
            }}
            onPause={() => persist.current()}
            onEnded={() => {
              setEnded(true)
              persist.current()
            }}
            onError={() => {
              if (nativeHls) setState('error')
            }}
          />
        )}

        {state === 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex items-center gap-2 rounded-full bg-black/55 px-4 py-2 text-sm font-semibold text-white backdrop-blur" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Loading lecture…
            </span>
          </div>
        )}

        {buffering && state === 'ready' && !ended && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex items-center gap-2 rounded-full bg-black/55 px-4 py-2 text-sm font-semibold text-white backdrop-blur" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Buffering…{!lowData && ' Try Low data if this keeps happening.'}
            </span>
          </div>
        )}

        {resumedAt != null && state === 'ready' && !ended && (
          <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-black/60 py-1 pl-3 pr-1 text-sm text-white backdrop-blur">
            <span>
              Resumed at <span className="tabular font-semibold">{formatClock(resumedAt)}</span>
            </span>
            <button type="button" onClick={() => seekRef.current(0)} className="ml-1 rounded-full px-2.5 py-1 font-semibold text-gold-300 hover:bg-white/10">
              Start over
            </button>
          </div>
        )}

        {ended && (
          <div className="absolute inset-0 flex items-center justify-center bg-navy-950/85 p-4 backdrop-blur-sm">
            <div className="max-w-sm text-center text-white">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-gold-500 text-navy-950">
                <Flag className="size-6" aria-hidden />
              </span>
              <p className="mt-3 font-display text-xl font-semibold">Lecture finished. Nice work.</p>
              <p className="mt-1 text-sm text-white/75">Practise now while it is fresh; it is the fastest way to raise your mastery.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {v.practise && (
                  <Link to={paths.practice(v.practise.id)} className={cn(buttonClasses('primary', 'md'), 'bg-gold-500 text-navy-950 hover:bg-gold-300')}>
                    <Flag aria-hidden /> Practise this chapter
                  </Link>
                )}
                <Button variant="inverse" leftIcon={<RotateCcw />} onClick={() => seekRef.current(0)}>
                  Watch again
                </Button>
              </div>
            </div>
          </div>
        )}

        {state === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-navy-950 p-4">
            <div className="max-w-sm text-center text-white">
              <TriangleAlert className="mx-auto size-9 text-gold-500" aria-hidden />
              <p className="mt-3 font-display text-lg font-semibold">This video could not play</p>
              <p className="mt-1 text-sm text-white/75">Check your internet connection and try again. Switching on Low data can help on a slow network.</p>
              <Button variant="inverse" className="mt-4" leftIcon={<RotateCcw />} onClick={() => setRetry((n) => n + 1)}>
                Try again
              </Button>
            </div>
          </div>
        )}
      </div>

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between" padded={false}>
        <div className="flex items-center gap-3 px-4 pt-4 sm:py-3 sm:pr-0">
          <Gauge className="size-5 shrink-0 text-ink-3" aria-hidden />
          <div role="group" aria-label="Playback speed" className="flex flex-wrap gap-1">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={v.prefs.speed === s}
                aria-label={`Speed ${s} times`}
                onClick={() => setPrefs(user.id, { speed: s })}
                className={cn(
                  'tabular h-9 min-w-11 rounded-[10px] px-2 text-sm font-semibold transition-colors',
                  v.prefs.speed === s ? 'bg-primary-600 text-white' : 'bg-gray-100 text-ink-2 hover:bg-gray-200 hover:text-ink',
                )}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4 border-t border-line px-4 py-3 sm:border-l sm:border-t-0">
          <WifiLow className="size-5 shrink-0 text-ink-3" aria-hidden />
          <div className="min-w-0 flex-1 sm:w-52 sm:flex-none">
            <Switch
              checked={lowData}
              onCheckedChange={(on) => setPrefs(user.id, { lowData: on })}
              label="Low data"
              description={nativeHls ? 'Your browser picks the quality' : `Quality: ${quality}`}
            />
          </div>
        </div>
      </Card>
    </div>
  )
}
