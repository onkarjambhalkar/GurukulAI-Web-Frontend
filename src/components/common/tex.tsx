import { Fragment, useMemo } from 'react'
import katex from 'katex'
import { cn } from '@/lib/utils'

function render(src: string, display: boolean) {
  try {
    return katex.renderToString(src, { displayMode: display, throwOnError: false, output: 'htmlAndMathml', strict: 'ignore' })
  } catch {
    return src
  }
}

/** A single formula. `block` renders it centred on its own line. */
export function Tex({ children, block, className }: { children: string; block?: boolean; className?: string }) {
  const html = useMemo(() => render(children, !!block), [children, block])
  return block ? (
    <div className={cn('my-3 overflow-x-auto py-1 text-ink', className)} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span className={cn('text-ink', className)} dangerouslySetInnerHTML={{ __html: html }} />
  )
}

/**
 * Text with inline formulas: "Use $V = IR$ here" or block "$$E = mc^2$$".
 * Used for question stems, options, solutions and notes.
 */
export function RichText({ text, className, as: As = 'p' }: { text: string; className?: string; as?: 'p' | 'span' | 'div' }) {
  const parts = useMemo(() => {
    const out: { t: 'text' | 'inline' | 'block'; v: string }[] = []
    const re = /\$\$([^$]+)\$\$|\$([^$]+)\$/g
    let last = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      if (m.index > last) out.push({ t: 'text', v: text.slice(last, m.index) })
      if (m[1] !== undefined) out.push({ t: 'block', v: m[1] })
      else out.push({ t: 'inline', v: m[2] })
      last = m.index + m[0].length
    }
    if (last < text.length) out.push({ t: 'text', v: text.slice(last) })
    return out
  }, [text])
  const hasBlock = parts.some((p) => p.t === 'block')
  const Tag = hasBlock && As === 'p' ? 'div' : As
  return (
    <Tag className={className}>
      {parts.map((p, i) =>
        p.t === 'text' ? <Fragment key={i}>{p.v}</Fragment> : <Tex key={i} block={p.t === 'block'}>{p.v}</Tex>,
      )}
    </Tag>
  )
}
