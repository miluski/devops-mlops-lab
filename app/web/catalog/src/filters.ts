// The URL is the only source of the applied filters. Values that break an API rule are dropped.
const PRICE_KEYS = ['min_price', 'max_price'] as const

const integerIn = (value: string, min: number, max: number) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max

export function parseFilters(search: string): URLSearchParams {
  const raw = new URLSearchParams(search)
  const valid = new URLSearchParams()
  const q = (raw.get('q') ?? '').trim()
  if (q && [...q].length <= 100) valid.set('q', q)
  const category = raw.get('category')
  if (category) valid.set('category', category)
  for (const key of PRICE_KEYS) {
    const value = raw.get(key)
    if (value !== null && integerIn(value, 0, 1_000_000)) valid.set(key, value)
  }
  const page = raw.get('page')
  if (page !== null && integerIn(page, 2, 1000)) valid.set('page', page)
  return valid
}

/** The filters with some changed ('' removes one). Any change but a page number returns to page 1. */
export function productsUrl(filters: URLSearchParams, changes: Record<string, string>) {
  const params = new URLSearchParams(filters)
  params.delete('page')
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value)
    else params.delete(key)
  }
  const query = params.toString()
  return query ? `/products?${query}` : '/products'
}

export const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`

/** A price typed in euros as cents: '' for a blank field, null for a wrong one. */
export function toCents(text: string): string | null {
  const value = text.trim()
  if (!value) return ''
  if (!/^(?=\.?\d)\d*(\.\d{0,2})?$/.test(value) || Number(value) > 10_000) return null
  return String(Math.round(Number(value) * 100))
}

export function countLine(total: number, filters: URLSearchParams) {
  const q = filters.get('q')
  const [min, max] = PRICE_KEYS.map((key) => {
    const cents = filters.get(key)
    return cents === null ? '' : euros(Number(cents))
  })
  const price = min && max ? `${min} to ${max}` : min ? `from ${min}` : max ? `up to ${max}` : ''
  const count = `${total} ${total === 1 ? 'product' : 'products'}${q ? ` for “${q}”` : ''}`
  if (!price) return count
  return `${count}${q || (min && max) ? ',' : ''} ${price}`
}
