import { Link } from 'react-router'
import { PlaceholderPage } from '../components/PlaceholderPage'

// Phase numbers refer to docs/DEVELOPMENT_ROADMAP.md.

export const UploadPage = () => (
  <PlaceholderPage
    title="Upload your resume"
    description="Upload a text-based PDF for one free basic analysis — no account required."
    plannedPhase="Phases 3–5"
  />
)

export const AnalysisPage = () => (
  <PlaceholderPage
    title="Resume analysis"
    description="Your Resume Quality Score, the reasoning behind every point, strengths and suggestions."
    plannedPhase="Phase 5"
  />
)

export const LoginPage = () => (
  <PlaceholderPage
    title="Log in"
    description="Sign in to access saved resumes, job matching and interview practice."
    plannedPhase="Phase 7"
  />
)

export const RegisterPage = () => (
  <PlaceholderPage
    title="Create a free account"
    description="Unlock job-description matching, skill-gap analysis, interview questions and mock interviews."
    plannedPhase="Phase 7"
  />
)

export const DashboardPage = () => (
  <PlaceholderPage
    title="Dashboard"
    description="Resume score, latest job match, interview readiness and your top skill gaps."
    plannedPhase="Phase 15"
  />
)

export const JobsPage = () => (
  <PlaceholderPage
    title="Job descriptions"
    description="Paste a job description to extract requirements and match it against your resume."
    plannedPhase="Phases 9–11"
  />
)

export const InterviewPage = () => (
  <PlaceholderPage
    title="Interview practice"
    description="Personalised questions grounded in your projects, with rubric-based feedback."
    plannedPhase="Phases 13–14"
  />
)

export const NotFoundPage = () => (
  <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
    <h1 className="text-3xl font-bold text-slate-900">Page not found</h1>
    <Link to="/" className="mt-6 inline-block text-sm font-medium text-brand-700 hover:underline">
      ← Back to home
    </Link>
  </section>
)
