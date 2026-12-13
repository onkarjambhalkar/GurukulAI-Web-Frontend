import { lazy } from 'react'
import type { RouteObject } from 'react-router'

const SyllabusPage = lazy(() => import('./SyllabusPage'))
const ContentLibraryPage = lazy(() => import('./ContentLibraryPage'))
const ContentEditorPage = lazy(() => import('./ContentEditorPage'))
const QuestionBankPage = lazy(() => import('./QuestionBankPage'))
const QuestionEditorPage = lazy(() => import('./QuestionEditorPage'))
const AiStudioPage = lazy(() => import('./AiStudioPage'))

export const adminContentRoutes: RouteObject[] = [
  { path: '/admin/syllabus', element: <SyllabusPage /> },
  { path: '/admin/content', element: <ContentLibraryPage /> },
  { path: '/admin/content/:id', element: <ContentEditorPage /> },
  { path: '/admin/questions', element: <QuestionBankPage /> },
  { path: '/admin/questions/:id', element: <QuestionEditorPage /> },
  { path: '/admin/ai', element: <AiStudioPage /> },
]
