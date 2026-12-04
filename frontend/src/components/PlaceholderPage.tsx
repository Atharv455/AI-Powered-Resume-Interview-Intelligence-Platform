import { Link } from 'react-router'

interface PlaceholderPageProps {
  title: string
  description: string
  plannedPhase: string
}

/** Honest placeholder: states what the page will do and when, without pretending it works. */
export function PlaceholderPage({ title, description, plannedPhase }: PlaceholderPageProps) {
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">Coming soon</p>
      <h1 className="mt-2 text-3xl font-bold text-slate-900">{title}</h1>
      <p className="mt-4 text-lg text-slate-600">{description}</p>
      <p className="mt-6 inline-block rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
        Not implemented yet — planned for {plannedPhase}.
      </p>
      <div className="mt-8">
        <Link to="/" className="text-sm font-medium text-brand-700 hover:underline">
          ← Back to home
        </Link>
      </div>
    </section>
  )
}
