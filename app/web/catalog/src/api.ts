export type Product = {
  id: string
  name: string
  price_cents: number
  category: { id: string; name: string }
  image_url: string
}

export type ProductPage = { items: Product[]; total: number; page: number; page_size: number }

type Fields = Record<string, unknown>

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null

const isProduct = (value: unknown) =>
  isObject(value) &&
  typeof value.id === 'string' &&
  typeof value.name === 'string' &&
  Number.isInteger(value.price_cents) &&
  isObject(value.category) &&
  typeof value.category.id === 'string' &&
  typeof value.category.name === 'string' &&
  typeof value.image_url === 'string'

function isProductPage(value: unknown): value is ProductPage {
  return (
    isObject(value) &&
    Array.isArray(value.items) &&
    value.items.every(isProduct) &&
    Number.isInteger(value.total) &&
    Number.isInteger(value.page) &&
    Number.isInteger(value.page_size) &&
    (value.page_size as number) > 0
  )
}

export async function fetchProducts(search: string, signal: AbortSignal): Promise<ProductPage> {
  const response = await fetch(`/api/catalog/products${search}`, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body: unknown = await response.json()
  if (!isProductPage(body)) throw new Error('Unexpected response')
  return body
}
