// Search, price and category filters, spec 001 task 4. The fake API applies the filters and
// rejects what the real one rejects. Category requests and 10 second limits run on setTimeout.
// AC27 (390 px) has no test here: jsdom has no layout, so it is judged from look.sh screenshots.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'

type Reply = (url: URL) => Response | Promise<Response>

const CATEGORIES = [
  { id: 'cards', name: 'Cards' },
  { id: 'notebooks', name: 'Notebooks' },
  { id: 'prints', name: 'Prints' },
]

// 01 to 15 are prints, 16 to 30 are cards, none is a notebook. Prices run from €4.00 in steps of €0.50.
const PRODUCTS = Array.from({ length: 30 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0')
  return {
    id: `product-${number}`,
    name: `${[3, 20, 27].includes(index + 1) ? 'Pear' : 'Product'} ${number}`,
    price_cents: 400 + index * 50,
    category: index < 15 ? { id: 'prints', name: 'Prints' } : { id: 'cards', name: 'Cards' },
    image_url: `/api/catalog/images/product-${number}.svg`,
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const integer = (value: string, min: number, max: number) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max

const products: Reply = (url) => {
  const params = url.searchParams
  const q = (params.get('q') ?? '').trim()
  const min = params.get('min_price')
  const max = params.get('max_price')
  const page = params.get('page') ?? '1'
  const invalid =
    q.length > 100 ||
    (min !== null && !integer(min, 0, 1_000_000)) ||
    (max !== null && !integer(max, 0, 1_000_000)) ||
    !integer(page, 1, 1000)
  if (invalid) return json({ detail: 'Invalid query' }, 422)
  const category = params.get('category')
  const words = q.toLowerCase().split(/\s+/)
  const found = PRODUCTS.filter(
    (product) =>
      words.every((word) => product.name.toLowerCase().includes(word)) &&
      (category === null || product.category.id === category) &&
      (min === null || product.price_cents >= Number(min)) &&
      (max === null || product.price_cents <= Number(max)),
  )
  const items = found.slice((Number(page) - 1) * 12, Number(page) * 12)
  return json({ items, total: found.length, page: Number(page), page_size: 12 })
}

const categories: Reply = () => json({ items: CATEGORIES })
const serverError: Reply = () => json({ detail: 'Internal Server Error' }, 500)
const never: Reply = () => new Promise<Response>(() => {})

/** Replaces fetch. `api.products` may be changed at any time. */
function fakeApi(replies: { products?: Reply; categories?: Reply } = {}) {
  const api = { products, categories, ...replies, requests: [] as URL[] }
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input, window.location.origin)
    if (url.pathname === '/api/catalog/categories') return api.categories(url)
    if (url.pathname !== '/api/catalog/products') return json({ detail: 'Not Found' }, 404)
    api.requests.push(url)
    return api.products(url)
  })
  return api
}

/** A response held back until `release` is called. */
function held(reply: Reply = products) {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const delayed: Reply = async (url) => {
    await gate
    return reply(url)
  }
  return { reply: delayed, release: () => release() }
}

function open(path = '/products') {
  window.history.replaceState(null, '', path)
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const field = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(label, { selector: 'input' })
const search = () => field('Search')
const from = () => field('From €')
const to = () => field('To €')
const submitButton = () => screen.getByRole('button', { name: 'Show results' })

function queryControl(name: string) {
  return screen.queryByRole('link', { name }) ?? screen.queryByRole('button', { name })
}

function control(name: string) {
  const found = queryControl(name)
  if (!found) throw new Error(`No link or button named "${name}"`)
  return found
}

const categoryLink = (name: string) => screen.findByRole('link', { name })

/** Text on the page, leaving out the screen reader announcement. */
function shown(text: string | RegExp) {
  return screen.queryAllByText(text).filter((element) => !element.closest('[role="status"]'))
}

const loaded = () => waitFor(() => expect(shown('Loading products')).toHaveLength(0))
const heading = () => screen.getByRole('heading', { level: 1 })
const noMatches = () => screen.queryByRole('heading', { level: 2, name: 'No products match' })
const HINT = 'Try fewer words or a wider price range.'

/** Query parameters, with the default page left out. */
function filters(params = new URLSearchParams(window.location.search)) {
  const found = Object.fromEntries(params)
  if (found.page === '1') delete found.page
  return found
}

const requested = (api: { requests: URL[] }) => {
  const last = api.requests.at(-1)
  if (!last) throw new Error('No product request')
  return filters(last.searchParams)
}

/** Replaces the text of a field. */
async function enter(input: HTMLInputElement, text: string) {
  await userEvent.clear(input)
  if (text) await userEvent.type(input, text)
}

async function submit() {
  await userEvent.click(submitButton())
  await loaded()
}

const values = () => [search().value, from().value, to().value]

describe('applying filters', () => {
  it('AC17 applies search text and both prices together on submit', async () => {
    const api = fakeApi()
    open()
    await loaded()
    const before = api.requests.length

    await enter(search(), 'pear')
    await enter(from(), '12.50')
    await enter(to(), '17')
    expect(api.requests).toHaveLength(before)
    expect(window.location.search).toBe('')
    await submit()

    const expected = { q: 'pear', min_price: '1250', max_price: '1700' }
    expect(window.location.pathname).toBe('/products')
    expect(filters()).toEqual(expected)
    expect(requested(api)).toEqual(expected)
    expect(screen.getByText('Pear 20')).toBeInTheDocument()
    expect(screen.getByText('Pear 27')).toBeInTheDocument()
    expect(screen.queryByText('Pear 03')).not.toBeInTheDocument()
  })

  it.each([
    ['0', '0'],
    ['12', '1200'],
    ['0.29', '29'],
    ['19.99', '1999'],
    ['10000', '1000000'],
  ])('AC17 sends a price of %s euros as %s cents', async (euros, cents) => {
    const api = fakeApi()
    open()
    await loaded()

    await enter(to(), euros)
    await submit()

    expect(filters()).toEqual({ max_price: cents })
    expect(requested(api)).toEqual({ max_price: cents })
  })

  it('AC17 returns to page 1 and keeps the applied category on submit', async () => {
    const api = fakeApi()
    open('/products?category=cards&page=2')
    await loaded()

    await enter(search(), 'product')
    await submit()

    expect(filters()).toEqual({ q: 'product', category: 'cards' })
    expect(requested(api)).toEqual({ q: 'product', category: 'cards' })
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
  })

  it('AC17 applies a category at once, keeps the other filters and returns to page 1', async () => {
    const api = fakeApi()
    open('/products?q=product&min_price=500&page=2')
    await loaded()

    await userEvent.click(await categoryLink('Cards'))
    await loaded()

    const expected = { q: 'product', min_price: '500', category: 'cards' }
    expect(filters()).toEqual(expected)
    expect(requested(api)).toEqual(expected)
    expect(screen.getByText('Product 16')).toBeInTheDocument()
    expect(screen.queryByText('Product 04')).not.toBeInTheDocument()
  })

  it('AC17 "All" removes only the category filter', async () => {
    const api = fakeApi()
    open('/products?q=pear&category=cards&max_price=3000')
    await loaded()

    await userEvent.click(await categoryLink('All'))
    await loaded()

    expect(filters()).toEqual({ q: 'pear', max_price: '3000' })
    expect(requested(api)).toEqual({ q: 'pear', max_price: '3000' })
    expect(screen.getByText('Pear 03')).toBeInTheDocument()
  })

  it('AC17 keeps the filters when paging', async () => {
    const api = fakeApi()
    open()
    await loaded()
    await enter(search(), 'product')
    await submit()

    await userEvent.click(control('Next'))
    await loaded()

    expect(filters()).toEqual({ q: 'product', page: '2' })
    expect(requested(api)).toEqual({ q: 'product', page: '2' })
  })

  it('AC17 lists "All" first and then the categories, as links in the API order', async () => {
    fakeApi()
    open()
    await categoryLink('Prints')

    const names = screen.getAllByRole('link').map((link) => link.textContent)
    const first = names.indexOf('All')
    expect(names.slice(first, first + 4)).toEqual(['All', 'Cards', 'Notebooks', 'Prints'])
  })

  it('AC17 limits the search field to 100 characters', async () => {
    fakeApi()
    open()
    await loaded()

    expect(search()).toHaveAttribute('maxlength', '100')
  })

  it.each<[string, string | RegExp]>([
    ['q=pear&min_price=500&max_price=2000', '3 products for “pear”, €5.00 to €20.00'],
    ['q=pear&min_price=1000', '2 products for “pear”, from €10.00'],
    ['q=pear&max_price=1000', '1 product for “pear”, up to €10.00'],
    // DESIGN.md gives no punctuation for a price without search text.
    ['min_price=1800', /^2 products,? from €18\.00$/],
  ])('AC17 states the applied filters in the count line: %s', async (query, line) => {
    fakeApi()
    open(`/products?${query}`)
    await loaded()

    expect(shown(line)).toHaveLength(1)
  })
})

describe('emptied fields', () => {
  it.each([
    ['empty', ''],
    ['only spaces', '   '],
  ])('AC30 removes the search and price filters when the fields are %s', async (_case, text) => {
    const api = fakeApi()
    open('/products?q=pear&category=cards&min_price=500&max_price=3000')
    await loaded()

    await enter(search(), text)
    await enter(from(), text)
    await enter(to(), text)
    await submit()

    expect(filters()).toEqual({ category: 'cards' })
    expect(requested(api)).toEqual({ category: 'cards' })
    expect(screen.getByText('Product 16')).toBeInTheDocument()
    expect(from()).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('AC30 removes one price filter and keeps the other', async () => {
    fakeApi()
    open('/products?min_price=500&max_price=3000')
    await loaded()

    await enter(from(), '')
    await submit()

    expect(filters()).toEqual({ max_price: '3000' })
  })
})

describe('the URL and the form', () => {
  it('AC18 fills the form, marks the category and shows the results of the URL', async () => {
    const api = fakeApi()
    open('/products?q=pear&category=cards&min_price=500&max_price=1350')
    await loaded()

    expect(values()).toEqual(['pear', '5.00', '13.50'])
    expect(await categoryLink('Cards')).toHaveAttribute('aria-current', 'true')
    for (const name of ['All', 'Notebooks', 'Prints']) {
      expect(screen.getByRole('link', { name })).not.toHaveAttribute('aria-current')
    }
    expect(screen.getByText('Pear 20')).toBeInTheDocument()
    expect(screen.queryByText('Pear 27')).not.toBeInTheDocument()
    expect(requested(api)).toEqual({
      q: 'pear',
      category: 'cards',
      min_price: '500',
      max_price: '1350',
    })
  })

  it('AC18 marks "All" when the URL has no category', async () => {
    fakeApi()
    open()

    expect(await categoryLink('All')).toHaveAttribute('aria-current', 'true')
    expect(values()).toEqual(['', '', ''])
  })

  it.each([
    { query: '', name: 'All paper' },
    { query: '?category=cards', name: 'Cards' },
    { query: '?category=notebooks', name: 'Notebooks' },
    { query: '?category=nothing', name: 'Products' },
  ])('AC18 AC26 names "$name" in the heading and title', async ({ query, name }) => {
    fakeApi()
    open(`/products${query}`)
    await loaded()

    await waitFor(() => expect(heading()).toHaveTextContent(name))
    expect(document.title).toBe(`${name}, Gatefold`)
  })

  it.each([
    'page=0',
    'page=abc',
    'page=1001',
    'page=1.5',
    'min_price=-1',
    'min_price=12.5',
    'min_price=1000001',
    'max_price=abc',
    'max_price=',
    `q=${'a'.repeat(101)}`,
    'q=%20%20',
  ])('AC18 ignores %s and keeps the valid filters', async (bad) => {
    const api = fakeApi()
    open(`/products?category=cards&${bad}`)
    await loaded()

    expect(screen.getByText('Product 16')).toBeInTheDocument()
    expect(values()).toEqual(['', '', ''])
    // A blank search means no search, so sending it is harmless.
    const sent = requested(api)
    if (sent.q?.trim() === '') delete sent.q
    expect(sent).toEqual({ category: 'cards' })
    expect(shown('15 products')).toHaveLength(1)
  })

  it.each(['0', '1000000'])('AC18 keeps a price limit of %s cents', async (cents) => {
    const api = fakeApi()
    open(`/products?max_price=${cents}`)
    await loaded()

    expect(requested(api)).toEqual({ max_price: cents })
    expect(to().value).toBe(cents === '0' ? '0.00' : '10000.00')
  })

  it('AC18 accepts a search of 100 characters with spaces around it', async () => {
    const api = fakeApi()
    const q = 'a'.repeat(100)
    open(`/products?q=%20${q}%20`)
    await loaded()

    expect(requested(api).q?.trim()).toBe(q)
  })

  it('AC31 drops typed text when a category is chosen', async () => {
    fakeApi()
    open('/products?q=pear')
    await loaded()
    await enter(search(), 'moss')
    await enter(from(), '3')
    await enter(to(), 'abc')

    await userEvent.click(await categoryLink('Cards'))
    await loaded()

    expect(values()).toEqual(['pear', '', ''])
  })

  it('AC31 drops typed text on paging', async () => {
    fakeApi()
    open('/products?q=product')
    await loaded()
    await enter(search(), 'moss')
    await enter(from(), '3')

    await userEvent.click(control('Next'))
    await loaded()

    expect(values()).toEqual(['product', '', ''])
  })

  it('AC31 shows the URL values after Back and Forward', async () => {
    const api = fakeApi()
    open()
    await loaded()
    await enter(search(), 'pear')
    await enter(from(), '10')
    await submit()
    await enter(search(), 'moss')

    act(() => window.history.back())
    await screen.findByText('Product 01')
    expect(values()).toEqual(['', '', ''])
    expect(requested(api)).toEqual({})

    await enter(to(), '7')
    act(() => window.history.forward())
    await screen.findByText('Pear 20')
    expect(values()).toEqual(['pear', '10.00', ''])
    expect(requested(api)).toEqual({ q: 'pear', min_price: '1000' })
  })

  it('the wordmark clears every filter and the form', async () => {
    const api = fakeApi()
    open('/products?q=product&category=cards&page=2')
    await loaded()

    await userEvent.click(screen.getByRole('link', { name: 'Gatefold' }))
    await screen.findByText('Product 01')

    expect(window.location.pathname).toBe('/products')
    expect(window.location.search).toBe('')
    expect(requested(api)).toEqual({})
    expect(values()).toEqual(['', '', ''])
  })
})

describe('modified clicks', () => {
  it.each([
    { name: 'Next', modifier: { ctrlKey: true } },
    { name: 'Next', modifier: { metaKey: true } },
    { name: 'Previous', modifier: { ctrlKey: true } },
    { name: 'Gatefold', modifier: { metaKey: true } },
    { name: 'Cards', modifier: { ctrlKey: true } },
    { name: 'Cards', modifier: { metaKey: true } },
  ])('AC13 AC17 leaves a modified click on "$name" to the browser: %o', async (click) => {
    const api = fakeApi()
    open('/products?page=2')
    await loaded()
    const link = await screen.findByRole('link', { name: click.name })
    const before = api.requests.length
    let prevented: boolean | undefined
    // Runs after the app's handler, then stops jsdom from trying to navigate.
    const record = (event: Event) => {
      prevented = event.defaultPrevented
      event.preventDefault()
    }
    window.addEventListener('click', record)

    fireEvent.click(link, click.modifier)
    window.removeEventListener('click', record)

    expect(prevented).toBe(false)
    expect(window.location.search).toBe('?page=2')
    expect(api.requests).toHaveLength(before)
  })
})

describe('no matches', () => {
  it.each(['q=zzz', 'q=zzz&page=3', 'min_price=2000&max_price=1000'])(
    'AC19 says nothing matches, not that the page is past the end: %s',
    async (query) => {
      fakeApi()
      open(`/products?${query}`)
      await loaded()

      expect(noMatches()).toBeInTheDocument()
      expect(screen.getByText(HINT)).toBeInTheDocument()
      expect(control('Show all products')).toBeInTheDocument()
      expect(screen.queryByText(/has no products/)).not.toBeInTheDocument()
      expect(queryControl('Go to page 1')).toBeNull()
      expect(queryControl('Next')).toBeNull()
      expect(queryControl('Previous')).toBeNull()
      expect(shown(/^0 products/)).toHaveLength(1)
    },
  )

  it('AC19 leaves out the hint when only a category is applied', async () => {
    fakeApi()
    open('/products?category=notebooks')
    await loaded()

    expect(noMatches()).toBeInTheDocument()
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()
  })

  it('AC19 AC29 "Show all products" clears every filter and focuses the heading', async () => {
    const api = fakeApi()
    open('/products?q=zzz&category=cards&min_price=500&max_price=3000&page=2')
    await loaded()

    await userEvent.click(control('Show all products'))
    await screen.findByText('Product 01')

    expect(window.location.pathname).toBe('/products')
    expect(filters()).toEqual({})
    expect(requested(api)).toEqual({})
    expect(values()).toEqual(['', '', ''])
    await waitFor(() => expect(heading()).toHaveFocus())
  })
})

describe('wrong prices', () => {
  const message = (label: string) =>
    `${label}: use a number from 0 to 10000, such as 12 or 12.50.`

  it.each(['abc', '-1', '10000.01', '12.345', '12€'])(
    'AC20 explains "%s" beside each field and sends no request',
    async (text) => {
      const api = fakeApi()
      open()
      await loaded()
      const before = api.requests.length

      for (const [input, label] of [
        [from, 'From'],
        [to, 'To'],
      ] as const) {
        await enter(from(), '')
        await enter(to(), '')
        await enter(input(), text)
        await userEvent.click(submitButton())

        expect(screen.getByText(message(label))).toBeInTheDocument()
        expect(input()).toHaveAttribute('aria-invalid', 'true')
        expect(input()).toHaveAccessibleDescription(message(label))
        expect(input()).toHaveFocus()
        expect(input().value).toBe(text)
      }
      expect(api.requests).toHaveLength(before)
      expect(window.location.search).toBe('')
    },
  )

  it('AC20 shows two messages and focuses the first wrong field', async () => {
    const api = fakeApi()
    open()
    await loaded()
    const before = api.requests.length

    await enter(search(), 'pear')
    await enter(from(), 'low')
    await enter(to(), 'high')
    await userEvent.click(submitButton())

    expect(screen.getByText(message('From'))).toBeInTheDocument()
    expect(screen.getByText(message('To'))).toBeInTheDocument()
    expect(from()).toHaveFocus()
    expect(search().value).toBe('pear')
    expect(api.requests).toHaveLength(before)
    expect(window.location.search).toBe('')
  })

  it('AC20 removes the message once the price is corrected and submitted', async () => {
    fakeApi()
    open()
    await loaded()
    await enter(from(), 'abc')
    await userEvent.click(submitButton())
    expect(screen.getByText(message('From'))).toBeInTheDocument()

    await enter(from(), '12')
    await submit()

    expect(screen.queryByText(message('From'))).not.toBeInTheDocument()
    expect(from()).not.toHaveAttribute('aria-invalid', 'true')
    expect(filters()).toEqual({ min_price: '1200' })
  })
})

describe('slow responses', () => {
  it('AC21 keeps the later results when an earlier response arrives after them', async () => {
    const api = fakeApi()
    open()
    await loaded()

    const slow = held()
    api.products = slow.reply
    await enter(search(), 'pear')
    await userEvent.click(submitButton())
    expect(shown('Loading products')).not.toHaveLength(0)

    api.products = products
    await enter(search(), 'product 1')
    await submit()
    await act(async () => {
      slow.release()
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

    expect(screen.getByText('Product 10')).toBeInTheDocument()
    expect(screen.queryByText('Pear 03')).not.toBeInTheDocument()
    expect(filters()).toEqual({ q: 'product 1' })
  })

  it('AC21 applies a category while a request is loading', async () => {
    const slow = held()
    const api = fakeApi({ products: slow.reply })
    open()
    const cards = await categoryLink('Cards')
    expect(shown('Loading products')).not.toHaveLength(0)

    api.products = products
    await userEvent.click(cards)
    await screen.findByText('Product 16')
    await act(async () => {
      slow.release()
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

    expect(screen.getByText('Product 16')).toBeInTheDocument()
    expect(screen.queryByText('Product 01')).not.toBeInTheDocument()
  })
})

describe('categories that cannot be loaded', () => {
  // Only the category navigation: products are links too.
  const categoryLinks = () =>
    within(screen.getByRole('navigation', { name: 'Categories' }))
      .getAllByRole('link')
      .map((link) => link.textContent)

  it.each<[string, Reply]>([
    ['answers 500', serverError],
    ['cannot be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['returns an unexpected shape', () => json({ items: [{ id: 'cards' }] })],
  ])('AC22 keeps products and filters when the category request %s', async (_case, reply) => {
    const api = fakeApi({ categories: reply })
    open()
    await loaded()

    expect(screen.getByText('Product 01')).toBeInTheDocument()
    expect(categoryLinks()).toEqual(['All'])

    await enter(search(), 'pear')
    await enter(from(), '10')
    await submit()

    expect(requested(api)).toEqual({ q: 'pear', min_price: '1000' })
    expect(screen.getByText('Pear 20')).toBeInTheDocument()
  })

  it.each<[string, Reply]>([
    ['never answers', never],
    [
      'answers after 11 seconds',
      () => new Promise((resolve) => setTimeout(() => resolve(json({ items: CATEGORIES })), 11_000)),
    ],
  ])('AC22 shows only "All" when the category request %s', async (_case, reply) => {
    vi.useFakeTimers()
    fakeApi({ categories: reply })
    open()

    await act(() => vi.advanceTimersByTimeAsync(12_000))

    expect(screen.getByText('Product 01')).toBeInTheDocument()
    expect(categoryLinks()).toEqual(['All'])
  })

  it('AC22 applies a category in the URL, and "All" removes it', async () => {
    const api = fakeApi({ categories: serverError })
    open('/products?category=cards')
    await loaded()

    expect(screen.getByText('Product 16')).toBeInTheDocument()
    expect(requested(api)).toEqual({ category: 'cards' })
    expect(categoryLinks()).toEqual(['All'])
    // The name comes from the first product (DESIGN.md).
    expect(heading()).toHaveTextContent('Cards')

    await userEvent.click(await categoryLink('All'))
    await screen.findByText('Product 01')

    expect(filters()).toEqual({})
  })
})

describe('focus and announcements', () => {
  const outcomes: { outcome: string; text: string; reply: Reply; q: string }[] = [
    { outcome: 'the total', text: '3 products for “pear”', reply: products, q: 'pear' },
    { outcome: 'no matches', text: 'No products match', reply: products, q: 'zzz' },
    { outcome: 'the error', text: 'Products did not load', reply: serverError, q: 'pear' },
  ]

  it.each(outcomes)(
    'AC32 announces $outcome and leaves focus on "Show results"',
    async ({ text, reply, q }) => {
      const api = fakeApi()
      open()
      await loaded()
      await enter(search(), q)

      api.products = reply
      await submit()

      expect(screen.getByRole('status').textContent).toBe(text)
      expect(submitButton()).toHaveFocus()
    },
  )

  it.each(['Search', 'From €', 'To €'])(
    'AC32 leaves focus in "%s" after submitting with Enter',
    async (label) => {
      fakeApi()
      open()
      await loaded()

      await userEvent.type(field(label), '7{Enter}')
      await loaded()

      expect(window.location.search).not.toBe('')
      expect(field(label)).toHaveFocus()
    },
  )

  it.each([
    { category: 'Cards', text: '15 products', reply: products },
    { category: 'Notebooks', text: 'No products match', reply: products },
    { category: 'Prints', text: 'Products did not load', reply: serverError },
  ])(
    'AC32 announces "$text" and leaves focus on the "$category" link',
    async ({ category, text, reply }) => {
      const api = fakeApi()
      open()
      await loaded()
      const link = await categoryLink(category)

      api.products = reply
      await userEvent.click(link)
      await loaded()

      expect(screen.getByRole('status').textContent).toBe(text)
      expect(screen.getByRole('link', { name: category })).toHaveFocus()
    },
  )

  it('AC32 leaves focus on a category chosen while "Next" is still loading', async () => {
    const api = fakeApi()
    open()
    await loaded()
    const slow = held()
    api.products = slow.reply
    await userEvent.click(control('Next'))

    api.products = products
    await userEvent.click(await categoryLink('Cards'))
    await screen.findByText('Product 16')

    expect(screen.getByRole('link', { name: 'Cards' })).toHaveFocus()
  })
})

describe('keyboard', () => {
  async function tabTo(user: ReturnType<typeof userEvent.setup>, target: () => HTMLElement | null) {
    for (let presses = 0; presses < 60; presses += 1) {
      await user.tab()
      if (document.activeElement === target()) return
    }
    throw new Error('The control cannot be reached with Tab')
  }

  it('AC26 tabs through wordmark, categories and form in that order', async () => {
    const user = userEvent.setup()
    fakeApi()
    open()
    await categoryLink('Prints')

    const order = [
      ...['Gatefold', 'All', 'Cards', 'Notebooks', 'Prints'].map((name) =>
        screen.getByRole('link', { name }),
      ),
      search(),
      from(),
      to(),
      submitButton(),
    ]
    for (const element of order) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it('AC26 filters and clears with the keyboard alone', async () => {
    const user = userEvent.setup()
    const api = fakeApi()
    open()
    await categoryLink('Cards')
    await loaded()

    await tabTo(user, () => screen.queryByRole('link', { name: 'Cards' }))
    await user.keyboard('{Enter}')
    await screen.findByText('Product 16')

    await tabTo(user, search)
    await user.keyboard('zzz')
    await tabTo(user, submitButton)
    await user.keyboard('{Enter}')
    await screen.findByRole('heading', { level: 2, name: 'No products match' })
    expect(requested(api)).toEqual({ category: 'cards', q: 'zzz' })

    await tabTo(user, () => queryControl('Show all products'))
    await user.keyboard('{Enter}')
    await screen.findByText('Product 01')
    expect(filters()).toEqual({})
  })
})

describe('focus after the visitor moved on during a load', () => {
  /** Chooses "Next" and holds the response back. */
  async function startNextPage() {
    const api = fakeApi()
    open()
    await loaded()
    const next = held()
    api.products = next.reply
    await userEvent.click(control('Next'))
    return next
  }

  async function arrive(response: { release: () => void }) {
    response.release()
    await screen.findByText('Page 2 of 3')
  }

  it('AC21 AC29 keeps focus and keystrokes in the search field', async () => {
    const next = await startNextPage()

    await userEvent.type(search(), 'mo')
    await arrive(next)
    await userEvent.keyboard('ss')

    expect(search()).toHaveFocus()
    expect(search().value).toBe('moss')
  })

  it('AC20 AC21 AC29 keeps focus on a wrong price field', async () => {
    const next = await startNextPage()

    await enter(from(), 'abc')
    await userEvent.click(submitButton())
    expect(from()).toHaveFocus()
    await arrive(next)

    expect(from()).toHaveFocus()
  })
})

describe('history', () => {
  it('AC17 adds no history entry when a submit changes nothing', async () => {
    const api = fakeApi()
    open()
    await loaded()
    // A real change first, which also leaves no forward entries for a push to replace.
    await enter(search(), 'pear')
    await submit()
    const entries = window.history.length
    const before = api.requests.length

    await submit()

    expect(api.requests.length).toBeGreaterThan(before)
    expect(window.history.length).toBe(entries)
  })
})
