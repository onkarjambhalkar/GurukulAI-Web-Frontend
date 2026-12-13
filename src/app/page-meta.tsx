import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * Pages tell the shell their title and back target:
 *   usePageMeta({ title: 'Progress' })
 *   usePageMeta({ title: 'Current Electricity', back: '/learn/physics' })
 * The shell shows it in the header (desktop) or the app bar (mobile) and sets document.title.
 */
export interface PageMeta {
  title: string
  back?: string
  /** Hide the header title on desktop when the page draws its own big header. */
  hideDesktopTitle?: boolean
}

const Ctx = createContext<{ meta: PageMeta; set: (m: PageMeta) => void }>({ meta: { title: '' }, set: () => {} })

export function PageMetaProvider({ children }: { children: ReactNode }) {
  const [meta, set] = useState<PageMeta>({ title: '' })
  return <Ctx.Provider value={{ meta, set }}>{children}</Ctx.Provider>
}

export function usePageMeta(m: PageMeta) {
  const { set } = useContext(Ctx)
  useEffect(() => {
    set(m)
    document.title = m.title ? `${m.title} · GurukulAI` : 'GurukulAI'
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.title, m.back, m.hideDesktopTitle])
}

export function useShellMeta() {
  return useContext(Ctx).meta
}
