import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Archive, ArchiveRestore, Eye, Flag, Gauge, PencilLine, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { usePageMeta } from '@/app/page-meta'
import { db, useDb } from '@/data/db'
import type { Difficulty, ExamId, Question, QuestionSource, SubjectId, Verification } from '@/data/types'
import { EXAM_META, SUBJECT_NAME } from '@/data/types'
import { audit } from '@/data/services/reports'
import { RichText } from '@/components/common/tex'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClasses } from '@/components/ui/button'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/field'
import { ChipGroup } from '@/components/ui/misc'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay'
import { formatRelative } from '@/lib/format'
import { AdminHeader, ConfirmDialog, DIFFICULTY, DifficultyBadge, ExportButton, FilterSelect, RowMenu, SOURCE_LABEL, VERIFICATION, VerificationBadge, exportCsv, useAdmin } from '../parts'
import { QuestionPreviewModal } from './QuestionPreview'

type View = 'active' | 'retired' | 'all'
type Any<T> = 'all' | T

interface Row {
  q: Question
  chapter: string
  topic: string
  flags: number
}

/** AD-06 Question bank. */
export default function QuestionBankPage() {
  usePageMeta({ title: 'Question bank', hideDesktopTitle: true })
  const navigate = useNavigate()
  const { user } = useAdmin()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) ?? 'active'
  const verification = (params.get('verification') as Any<Verification>) ?? 'all'
  const flagged = params.get('flagged') === '1'
  const [q, setQ] = useState('')
  const [exam, setExam] = useState<Any<ExamId>>('all')
  const [subject, setSubject] = useState<Any<SubjectId>>('all')
  const [chapter, setChapter] = useState('all')
  const [topic, setTopic] = useState('all')
  const [difficulty, setDifficulty] = useState<Any<Difficulty>>('all')
  const [type, setType] = useState<Any<'mcq' | 'numerical'>>('all')
  const [source, setSource] = useState<Any<QuestionSource>>('all')
  const [selected, setSelected] = useState<string[]>([])
  const [preview, setPreview] = useState<Question | null>(null)
  const [retire, setRetire] = useState<string[] | null>(null)

  const questions = useDb((d) => d.questions)
  const chapters = useDb((d) => d.chapters.filter((c) => c.board === 'NCERT'))
  const flags = useDb((d) => d.flags)
  const openFlags = useMemo(() => {
    const m = new Map<string, number>()
    for (const f of flags) if (f.kind === 'question' && f.status === 'open') m.set(f.itemId, (m.get(f.itemId) ?? 0) + f.reportedBy.length)
    return m
  }, [flags])
  const names = useMemo(() => {
    const c = new Map<string, string>()
    const t = new Map<string, string>()
    for (const ch of chapters) {
      c.set(ch.id, ch.name)
      for (const tp of ch.topics) t.set(tp.id, tp.name)
    }
    return { c, t }
  }, [chapters])

  // Maharashtra Board copies (ids starting with "m") are kept in step with their NCERT question; list each once.
  const bank = useMemo(() => questions.filter((x) => !x.chapterId.startsWith('msb-')), [questions])
  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params)
    if (v === null || v === 'all' || v === '') next.delete(k)
    else next.set(k, v)
    setParams(next, { replace: true })
    setSelected([])
  }

  const rows: Row[] = useMemo(() => {
    const s = q.trim().toLowerCase()
    return bank
      .filter((x) => view === 'all' || x.status === view)
      .filter((x) => exam === 'all' || x.exams.includes(exam))
      .filter((x) => subject === 'all' || x.subject === subject)
      .filter((x) => chapter === 'all' || x.chapterId === chapter)
      .filter((x) => topic === 'all' || x.topicId === topic)
      .filter((x) => difficulty === 'all' || x.difficulty === difficulty)
      .filter((x) => type === 'all' || x.type === type)
      .filter((x) => source === 'all' || x.source === source)
      .filter((x) => verification === 'all' || x.verification === verification)
      .filter((x) => !flagged || openFlags.has(x.id))
      .filter((x) => !s || x.stem.toLowerCase().includes(s) || x.id.toLowerCase() === s)
      .map((x) => ({ q: x, chapter: names.c.get(x.chapterId) ?? x.chapterId, topic: names.t.get(x.topicId) ?? '', flags: openFlags.get(x.id) ?? 0 }))
      .sort((a, b) => b.flags - a.flags || b.q.updatedAt.localeCompare(a.q.updatedAt))
  }, [bank, view, exam, subject, chapter, topic, difficulty, type, source, verification, flagged, openFlags, q, names])

  const needCheck = bank.filter((x) => x.status === 'active' && (x.verification === 'unverified' || x.verification === 'failed')).length
  const subjectChapters = chapters.filter((c) => subject === 'all' || c.subject === subject).sort((a, b) => a.subject.localeCompare(b.subject) || a.classLevel - b.classLevel || a.order - b.order)
  const chapterTopics = chapter === 'all' ? [] : (chapters.find((c) => c.id === chapter)?.topics ?? [])

  /** Change a question and its Maharashtra Board copy together. */
  const change = (ids: string[], fn: (x: Question) => void, action: string) => {
    db.update((d) => {
      const now = new Date().toISOString()
      for (const id of ids) {
        for (const x of d.questions.filter((y) => y.id === id || y.id === `m${id}`)) {
          fn(x)
          x.updatedAt = now
          x.updatedBy = user.name
        }
      }
      audit(d, user.id, 'questions', action, ids.length === 1 ? ids[0] : `${ids.length} questions`, ids.length === 1 ? `/admin/questions/${ids[0]}` : '/admin/questions')
    })
    setSelected([])
  }
  const setLevel = (ids: string[], lvl: Difficulty) => {
    change(ids, (x) => (x.difficulty = lvl), `Set difficulty to ${DIFFICULTY[lvl].label.toLowerCase()}`)
    toast.success(ids.length === 1 ? `Difficulty set to ${DIFFICULTY[lvl].label.toLowerCase()}` : `${ids.length} questions set to ${DIFFICULTY[lvl].label.toLowerCase()}`)
  }
  const restore = (ids: string[]) => {
    change(ids, (x) => (x.status = 'active'), 'Restored question')
    toast.success(ids.length === 1 ? 'Question restored' : `${ids.length} questions restored`, { description: 'It can appear in tests and practice again.' })
  }
  const doExport = (list: Question[]) =>
    exportCsv(
      'question-bank',
      list.map((x) => ({ id: x.id, subject: SUBJECT_NAME[x.subject], chapter: names.c.get(x.chapterId) ?? x.chapterId, topic: names.t.get(x.topicId) ?? '', type: x.type, difficulty: x.difficulty, source: SOURCE_LABEL[x.source], verification: x.verification, exams: x.exams.join(' '), status: x.status, usage: x.usage, stem: x.stem, answer: x.type === 'mcq' ? 'ABCD'[x.answer] : `${x.answer}${x.unit ? ` ${x.unit}` : ''}` })),
    )

  const columns: Column<Row>[] = [
    {
      key: 'question',
      header: 'Question',
      className: 'min-w-[320px] max-w-[460px]',
      cell: (r) => (
        <div className="min-w-0">
          <RichText as="div" text={r.q.stem} className="line-clamp-2 text-sm text-ink" />
          <p className="mt-1 truncate text-caption text-ink-3">
            {SUBJECT_NAME[r.q.subject]} · {r.chapter}
            {r.topic && ` · ${r.topic}`}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortValue: (r) => r.q.type,
      cell: (r) => <span className="whitespace-nowrap text-sm text-ink-2">{r.q.type === 'mcq' ? 'MCQ' : 'Numerical'}</span>,
    },
    { key: 'difficulty', header: 'Difficulty', sortValue: (r) => ['easy', 'medium', 'hard'].indexOf(r.q.difficulty), cell: (r) => <DifficultyBadge value={r.q.difficulty} /> },
    { key: 'source', header: 'Source', optional: true, sortValue: (r) => r.q.source, cell: (r) => <span className="text-sm text-ink-2">{SOURCE_LABEL[r.q.source]}</span> },
    {
      key: 'verification',
      header: 'Checked',
      sortValue: (r) => ['failed', 'unverified', 'agreement', 'sympy'].indexOf(r.q.verification),
      cell: (r) => (
        <div className="flex flex-col items-start gap-1">
          <VerificationBadge value={r.q.verification} short />
          {r.flags > 0 && (
            <Badge tone="danger" icon={<Flag aria-hidden />}>
              {r.flags} {r.flags === 1 ? 'report' : 'reports'}
            </Badge>
          )}
          {r.q.status === 'retired' && <Badge tone="neutral">Retired</Badge>}
        </div>
      ),
    },
    { key: 'exams', header: 'Exams', optional: true, cell: (r) => <span className="text-sm text-ink-2">{r.q.exams.map((e) => EXAM_META[e].name).join(', ')}</span> },
    { key: 'usage', header: 'Used', align: 'right', sortValue: (r) => r.q.usage, cell: (r) => <span className="tabular text-sm">{r.q.usage.toLocaleString('en-IN')}</span> },
    {
      key: 'edited',
      header: 'Last edited',
      sortValue: (r) => r.q.updatedAt,
      cell: (r) => (
        <div className="whitespace-nowrap text-sm">
          <p className="text-ink-2">{formatRelative(r.q.updatedAt)}</p>
          <p className="max-w-36 truncate text-caption text-ink-3">{r.q.updatedBy}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => (
        <RowMenu
          actions={[
            { label: 'Edit', icon: <PencilLine />, onSelect: () => navigate(`/admin/questions/${r.q.id}`) },
            { label: 'Preview as student', icon: <Eye />, onSelect: () => setPreview(r.q) },
            ...(['easy', 'medium', 'hard'] as Difficulty[]).filter((l) => l !== r.q.difficulty).map((l, i) => ({ label: `Mark as ${DIFFICULTY[l].label.toLowerCase()}`, icon: <Gauge />, onSelect: () => setLevel([r.q.id], l), separatorBefore: i === 0 })),
            r.q.status === 'active' ? { label: 'Retire', icon: <Archive />, onSelect: () => setRetire([r.q.id]), danger: true, separatorBefore: true } : { label: 'Restore', icon: <ArchiveRestore />, onSelect: () => restore([r.q.id]), separatorBefore: true },
          ]}
        />
      ),
    },
  ]

  const activeFilters = [exam, subject, chapter, topic, difficulty, type, source, verification].filter((x) => x !== 'all').length + (flagged ? 1 : 0) + (q ? 1 : 0)

  return (
    <div>
      <AdminHeader
        title="Question bank"
        subtitle={`${bank.filter((x) => x.status === 'active').length.toLocaleString('en-IN')} active questions. Tests and practice only use active questions whose answer has been checked.`}
        actions={
          <>
            <ExportButton label="Export" onClick={() => doExport(rows.map((r) => r.q))} disabled={!rows.length} />
            <Link to="/admin/ai" className={buttonClasses('secondary', 'sm')}>
              <Sparkles className="size-4" aria-hidden /> Generate with AI
            </Link>
            <Button size="sm" leftIcon={<Plus />} onClick={() => navigate('/admin/questions/new')}>
              Add question
            </Button>
          </>
        }
      />

      {needCheck > 0 && verification === 'all' && (
        <Banner
          tone="warning"
          title={`${needCheck} active questions need checking`}
          className="mb-4"
          action={
            <Button size="sm" variant="secondary" onClick={() => setParam('verification', 'unverified')}>
              Show them
            </Button>
          }
        >
          Their answer could not be confirmed, so they are kept out of tests and practice until someone checks them.
        </Banner>
      )}

      <ChipGroup
        label="Status"
        className="mb-4"
        value={view}
        onChange={(v) => setParam('view', v === 'active' ? null : v)}
        options={[
          { value: 'active', label: 'Active', count: bank.filter((x) => x.status === 'active').length },
          { value: 'retired', label: 'Retired', count: bank.filter((x) => x.status === 'retired').length },
          { value: 'all', label: 'All', count: bank.length },
        ]}
      />

      <DataTable
        caption="Questions"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.q.id}
        onRowClick={(r) => navigate(`/admin/questions/${r.q.id}`)}
        selectable
        selected={selected}
        onSelectedChange={setSelected}
        bulkActions={(ids) => (
          <div className="flex flex-wrap items-center gap-2">
            <Menu>
              <MenuTrigger asChild>
                <Button size="sm" variant="secondary" leftIcon={<Gauge />}>
                  Set difficulty
                </Button>
              </MenuTrigger>
              <MenuContent align="start">
                {(['easy', 'medium', 'hard'] as Difficulty[]).map((l) => (
                  <MenuItem key={l} onSelect={() => setLevel(ids, l)}>
                    {DIFFICULTY[l].label}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
            <ExportButton label="Export selected" onClick={() => doExport(bank.filter((x) => ids.includes(x.id)))} />
            {view !== 'retired' ? (
              <Button size="sm" variant="danger" leftIcon={<Archive />} onClick={() => setRetire(ids)}>
                Retire
              </Button>
            ) : (
              <Button size="sm" variant="secondary" leftIcon={<ArchiveRestore />} onClick={() => restore(ids)}>
                Restore
              </Button>
            )}
          </div>
        )}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput size="sm" className="w-60" placeholder="Search question text or id" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search questions" />
            <FilterSelect label="Exam" value={exam} onChange={setExam} options={[{ value: 'all', label: 'All exams' }, ...(['JEE', 'NEET', 'CET'] as ExamId[]).map((e) => ({ value: e, label: EXAM_META[e].name }))]} />
            <FilterSelect
              label="Subject"
              value={subject}
              onChange={(v) => (setSubject(v), setChapter('all'), setTopic('all'))}
              options={[{ value: 'all', label: 'All subjects' }, ...(Object.keys(SUBJECT_NAME) as SubjectId[]).map((s) => ({ value: s, label: SUBJECT_NAME[s] }))]}
            />
            <FilterSelect label="Chapter" value={chapter} onChange={(v) => (setChapter(v), setTopic('all'))} options={[{ value: 'all', label: 'All chapters' }, ...subjectChapters.map((c) => ({ value: c.id, label: `${c.classLevel} · ${c.name}` }))]} />
            {chapter !== 'all' && <FilterSelect label="Topic" value={topic} onChange={setTopic} options={[{ value: 'all', label: 'All topics' }, ...chapterTopics.map((t) => ({ value: t.id, label: t.name }))]} />}
            <FilterSelect label="Difficulty" value={difficulty} onChange={setDifficulty} options={[{ value: 'all', label: 'Any difficulty' }, { value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }]} />
            <FilterSelect label="Type" value={type} onChange={setType} options={[{ value: 'all', label: 'MCQ and numerical' }, { value: 'mcq', label: 'MCQ' }, { value: 'numerical', label: 'Numerical' }]} />
            <FilterSelect label="Source" value={source} onChange={setSource} options={[{ value: 'all', label: 'Any source' }, { value: 'template', label: 'Template' }, { value: 'llm', label: 'LLM' }, { value: 'manual', label: 'Manual' }]} />
            <FilterSelect
              label="Checked"
              value={verification}
              onChange={(v) => setParam('verification', v)}
              options={[
                { value: 'all', label: 'Any check' },
                ...(Object.keys(VERIFICATION) as Verification[]).map((v) => ({ value: v, label: VERIFICATION[v].label })),
              ]}
            />
            <FilterSelect label="Reports" value={flagged ? 'flagged' : 'all'} onChange={(v) => setParam('flagged', v === 'flagged' ? '1' : null)} options={[{ value: 'all', label: 'Any reports' }, { value: 'flagged', label: 'Reported by students' }]} />
            {activeFilters > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setQ('')
                  setExam('all')
                  setSubject('all')
                  setChapter('all')
                  setTopic('all')
                  setDifficulty('all')
                  setType('all')
                  setSource('all')
                  const next = new URLSearchParams(params)
                  next.delete('verification')
                  next.delete('flagged')
                  setParams(next, { replace: true })
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        }
        empty={
          <EmptyState
            icon={<Archive />}
            title="No questions match"
            body="Try fewer filters, or add a question for this topic."
            compact
            action={
              <Button size="sm" leftIcon={<Plus />} onClick={() => navigate('/admin/questions/new')}>
                Add question
              </Button>
            }
          />
        }
      />
      <p className="mt-3 text-caption text-ink-3">Maharashtra Board copies of each question are updated with it, so they are not listed twice.</p>

      {preview && <QuestionPreviewModal q={preview} onClose={() => setPreview(null)} />}
      <ConfirmDialog
        open={!!retire}
        onOpenChange={(o) => !o && setRetire(null)}
        title={retire && retire.length > 1 ? `Retire ${retire.length} questions?` : 'Retire this question?'}
        body="Retired questions are no longer used in new tests or practice. Past results stay as they are. You can restore them later."
        confirmLabel="Retire"
        danger
        onConfirm={() => {
          if (!retire) return
          change(retire, (x) => (x.status = 'retired'), retire.length === 1 ? 'Retired question' : 'Retired questions')
          toast.success(retire.length === 1 ? 'Question retired' : `${retire.length} questions retired`)
          setRetire(null)
        }}
      />
    </div>
  )
}
