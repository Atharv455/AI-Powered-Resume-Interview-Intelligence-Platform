import { useApiHealth } from '../hooks/useApiHealth'

export function ApiStatus() {
  const { data, isPending, isError } = useApiHealth()

  let label = 'Checking API…'
  let dot = 'bg-slate-400'
  if (data) {
    label = `API online · v${data.version}`
    dot = 'bg-emerald-500'
  } else if (isError && !isPending) {
    label = 'API unreachable'
    dot = 'bg-amber-500'
  }

  return (
    <p className="flex items-center gap-2" role="status" aria-live="polite">
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      {label}
    </p>
  )
}
