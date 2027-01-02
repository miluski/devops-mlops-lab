export type Category = { id: string; name: string }

export type Product = {
  id: string
  name: string
  price_cents: number
  category: Category
  image_url: string
}

export type ProductDetail = Product & { description: string }

export type ProductPage = { items: Product[]; total: number; page: number; page_size: number }

type Fields = Record<string, unknown>

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null

const isCategory = (value: unknown): value is Category =>
  isObject(value) && typeof value.id === 'string' && typeof value.name === 'string'

const isProduct = (value: unknown): value is Product =>
  isObject(value) &&
  typeof value.id === 'string' &&
  typeof value.name === 'string' &&
  Number.isInteger(value.price_cents) &&
  isCategory(value.category) &&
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

async function getJson(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`/api/catalog/${path}`, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

export async function fetchProducts(search: string, signal: AbortSignal): Promise<ProductPage> {
  const body = await getJson(`products${search}`, signal)
  if (!isProductPage(body)) throw new Error('Unexpected response')
  return body
}

export async function fetchProduct(
  id: string,
  signal: AbortSignal,
): Promise<ProductDetail | 'missing'> {
  const response = await fetch(`/api/catalog/products/${id}`, { signal })
  if (response.status === 404) return 'missing'
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body: unknown = await response.json()
  if (!isProduct(body) || !('description' in body) || typeof body.description !== 'string') {
    throw new Error('Unexpected response')
  }
  return { ...body, description: body.description }
}

export async function fetchCategories(signal: AbortSignal): Promise<Category[]> {
  const body = await getJson('categories', signal)
  if (!isObject(body) || !Array.isArray(body.items) || !body.items.every(isCategory)) {
    throw new Error('Unexpected response')
  }
  return body.items
}
