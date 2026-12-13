import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const SubjectsPage = lazy(() => import('./SubjectsPage'))
const ChaptersPage = lazy(() => import('./ChaptersPage'))
const ChapterHubPage = lazy(() => import('./ChapterHubPage'))
const TextbookPage = lazy(() => import('./TextbookPage'))
const NotesPage = lazy(() => import('./NotesPage'))
const VideoPage = lazy(() => import('./VideoPage'))
const PracticePage = lazy(() => import('./PracticePage'))
const PracticeSummaryPage = lazy(() => import('./PracticeSummaryPage'))

export const learnRoutes: RouteObject[] = [
  { path: '/learn', element: <SubjectsPage /> },
  { path: '/learn/:subject', element: <ChaptersPage /> },
  { path: '/learn/:subject/:chapter', element: <ChapterHubPage /> },
  { path: '/learn/:subject/:chapter/textbook', element: <TextbookPage /> },
  { path: '/learn/:subject/:chapter/notes', element: <NotesPage /> },
  { path: '/learn/:subject/:chapter/video', element: <VideoPage /> },
  { path: '/practice/:topic', element: <PracticePage /> },
  { path: '/practice/:topic/summary/:sessionId', element: <PracticeSummaryPage /> },
]
