import { Skeleton, SkeletonCard } from '@/components/ui/feedback'

/** Shown while a page's code loads (pages are split per route). */
export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading page">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-card" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <SkeletonCard className="lg:col-span-2" lines={5} />
        <SkeletonCard lines={4} />
      </div>
    </div>
  )
}
