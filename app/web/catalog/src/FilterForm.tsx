import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { toCents } from './filters.ts'

const PRICES = [
  { key: 'min_price', label: 'From' },
  { key: 'max_price', label: 'To' },
] as const

type Props = {
  filters: URLSearchParams
  /** Changes on every navigation, which is when the fields go back to the URL values. */
  visit: number
  onApply: (changes: Record<string, string>) => void
}

function fromUrl(filters: URLSearchParams, visit: number) {
  const price = (key: string) => {
    const cents = filters.get(key)
    return cents === null ? '' : (Number(cents) / 100).toFixed(2)
  }
  return {
    visit,
    q: filters.get('q') ?? '',
    min_price: price('min_price'),
    max_price: price('max_price'),
    wrong: [] as string[],
  }
}

export function FilterForm({ filters, visit, onApply }: Props) {
  const [form, setForm] = useState(() => fromUrl(filters, visit))
  // Reset during render, not by remounting: the control in use must keep focus.
  if (form.visit !== visit) setForm(fromUrl(filters, visit))
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})

  function submit(event: FormEvent) {
    event.preventDefault()
    const changes: Record<string, string> = { q: form.q.trim() }
    const wrong: string[] = []
    for (const { key } of PRICES) {
      const cents = toCents(form[key])
      if (cents === null) wrong.push(key)
      else changes[key] = cents
    }
    setForm({ ...form, wrong })
    const first = wrong[0]
    if (first) inputs.current[first]?.focus()
    else onApply(changes)
  }

  return (
    <form className="filters" role="search" onSubmit={submit} noValidate>
      <label className="field search">
        Search
        <input
          type="search"
          maxLength={100}
          value={form.q}
          onChange={(event) => setForm({ ...form, q: event.target.value })}
        />
      </label>
      {PRICES.map(({ key, label }) => (
        <label className="field" key={key}>
          {label} €
          <input
            ref={(input) => {
              inputs.current[key] = input
            }}
            type="text"
            inputMode="decimal"
            value={form[key]}
            aria-invalid={form.wrong.includes(key) || undefined}
            aria-describedby={form.wrong.includes(key) ? `${key}-error` : undefined}
            onChange={(event) => setForm({ ...form, [key]: event.target.value })}
          />
        </label>
      ))}
      {PRICES.filter(({ key }) => form.wrong.includes(key)).map(({ key, label }) => (
        <p className="field-error" id={`${key}-error`} key={key}>
          {label}: use a number from 0 to 10000, such as 12 or 12.50.
        </p>
      ))}
      <button type="submit" className="button">
        Show results
      </button>
    </form>
  )
}
