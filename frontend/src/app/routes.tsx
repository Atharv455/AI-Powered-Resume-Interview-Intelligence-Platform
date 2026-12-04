import type { RouteObject } from 'react-router'
import { Layout } from '../components/Layout'
import { LandingPage } from '../pages/LandingPage'
import {
  AnalysisPage,
  DashboardPage,
  InterviewPage,
  JobsPage,
  LoginPage,
  NotFoundPage,
  RegisterPage,
  UploadPage,
} from '../pages/placeholders'

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: 'upload', element: <UploadPage /> },
      { path: 'analysis', element: <AnalysisPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'jobs', element: <JobsPage /> },
      { path: 'interview', element: <InterviewPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
