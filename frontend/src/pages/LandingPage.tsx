import { Link } from 'react-router'

const features = [
  {
    title: 'Resume Quality Score',
    body: 'A transparent, rule-based score. Every point lost comes with the reason and a concrete fix.',
  },
  {
    title: 'Semantic job matching',
    body: 'Compares your resume with a job description using embeddings, not just exact keywords.',
  },
  {
    title: 'Explained skill gaps',
    body: 'Matched, partial and missing skills — each with evidence from your resume and a priority.',
  },
  {
    title: 'Grounded interview questions',
    body: 'Questions built from your real projects and the target role, citing where they came from.',
  },
  {
    title: 'Mock interviews',
    body: 'Answer in text and get rubric-based feedback on correctness, relevance, completeness and clarity.',
  },
  {
    title: 'Progress dashboard',
    body: 'Track resume versions, job-match scores and interview performance over time.',
  },
]

const steps = [
  'Upload a text-based PDF resume — no account needed for your first analysis.',
  'Your resume is parsed into sections, skills, projects and experience.',
  'Deterministic rules compute the score; AI writes explanations, never the score itself.',
  'Create a free account to add a job description, close gaps and practise interviews.',
]

const principles = [
  {
    title: 'Transparent scoring',
    body: 'Scores come from versioned, documented rules — not an opaque model.',
  },
  {
    title: 'Grounded AI',
    body: 'AI output is validated against your resume. It must not invent skills or experience.',
  },
  {
    title: 'Privacy first',
    body: 'Guest uploads are never stored. Registered data can be corrected and deleted.',
  },
]

export function LandingPage() {
  return (
    <>
      <section className="bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24">
          <p className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
            Early build — analysis features are under construction
          </p>
          <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            AI-Powered Resume &amp; Interview Intelligence Platform
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-slate-600">
            Understand how strong your resume is, how well it fits a role, which skills you are
            missing, and how ready you are for the interview — with explanations you can check.
          </p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/upload"
              className="rounded-lg bg-brand-700 px-6 py-3 text-center text-base font-semibold text-white shadow-sm hover:bg-brand-900"
            >
              Analyze My Resume — Free
            </Link>
            <Link
              to="/register"
              className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-center text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              Create Free Account
            </Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            For students and early-career engineers preparing for technical roles.
          </p>
        </div>
      </section>

      <section aria-labelledby="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="features" className="text-2xl font-bold text-slate-900">
          What it does
        </h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <article key={feature.title} className="rounded-xl border border-slate-200 p-6">
              <h3 className="font-semibold text-slate-900">{feature.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{feature.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="how" className="bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="how" className="text-2xl font-bold text-slate-900">
            How the analysis works
          </h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-4">
            {steps.map((step, index) => (
              <li key={step} className="rounded-xl bg-white p-6 shadow-sm">
                <span className="text-sm font-semibold text-brand-700">Step {index + 1}</span>
                <p className="mt-2 text-sm text-slate-700">{step}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="principles" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="principles" className="text-2xl font-bold text-slate-900">
          Principles
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {principles.map((principle) => (
            <article key={principle.title}>
              <h3 className="font-semibold text-slate-900">{principle.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{principle.body}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
