// Product list screen, spec 001 task 3. The app reads window.location and calls the API with fetch.
// The 10 second limit must run on setTimeout: AbortSignal.timeout ignores the fake clock.
// AC27 (390 px) has no test here: jsdom has no layout, so it is judged from look.sh screenshots.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'

type Reply = (url: URL, signal: AbortSignal | null | undefined) => Response | Promise<Response>

const PRODUCTS = Array.from({ length: 30 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0')
  return {
    id: `product-${number}`,
    name: `Product ${number}`,
    price_cents: 400 + index * 50,
    category: { id: 'prints', name: 'Prints' },
    image_url: `/api/catalog/images/product-${number}.svg`,
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function pageOf(url: URL, products = PRODUCTS) {
  const page = Number(url.searchParams.get('page') ?? '1')
  const items = products.slice((page - 1) * 12, page * 12)
  return { items, total: products.length, page, page_size: 12 }
}

const ok: Reply = (url) => json(pageOf(url))
const serverError: Reply = () => json({ detail: 'Internal Server Error' }, 500)

/** Replaces fetch. `api.reply` may be changed at any time. */
function fakeApi(reply: Reply = ok) {
  const api = { reply, requests: [] as URL[] }
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input, window.location.origin)
    // Any other request, such as the categories of task 4, gets an empty list.
    if (url.pathname !== '/api/catalog/products') return json({ items: [] })
    api.requests.push(url)
    return api.reply(url, init?.signal)
  })
  return api
}

/** A response held back until `release` is called. */
function held() {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const reply: Reply = async (url) => {
    await gate
    return json(pageOf(url))
  }
  return { reply, release: () => release() }
}

/** Like real fetch: rejects on abort, otherwise answers after `ms`, or never. */
function answersAfter(ms: number | null): Reply {
  return (url, signal) =>
    new Promise((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      if (ms !== null) setTimeout(() => resolve(json(pageOf(url))), ms)
    })
}

/** Headers arrive, the body never ends. */
const bodyNeverEnds: Reply = (_url, signal) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"items": ['))
        signal?.addEventListener('abort', () =>
          controller.error(new DOMException('Aborted', 'AbortError')),
        )
      },
    }),
    { headers: { 'Content-Type': 'application/json' } },
  )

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

// Next, Previous and the other controls may be links or buttons (DESIGN.md).
function queryControl(name: string) {
  return screen.queryByRole('link', { name }) ?? screen.queryByRole('button', { name })
}

function control(name: string) {
  const found = queryControl(name)
  if (!found) throw new Error(`No link or button named "${name}"`)
  return found
}

/** Text on the page, leaving out the screen reader announcement. */
function shown(text: string) {
  return screen.queryAllByText(text).filter((element) => !element.closest('[role="status"]'))
}

const pageHeading = () => screen.getByRole('heading', { level: 1, name: 'All paper' })
const errorHeading = () => screen.queryByRole('heading', { level: 2, name: 'Products did not load' })
const urlPage = () => new URLSearchParams(window.location.search).get('page') ?? '1'

async function tabTo(user: ReturnType<typeof userEvent.setup>, name: string) {
  for (let presses = 0; presses < 60; presses += 1) {
    await user.tab()
    if (document.activeElement === queryControl(name)) return
  }
  throw new Error(`"${name}" cannot be reached with Tab`)
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('results', () => {
  it('AC12 shows the picture, name and price of each product on the page', async () => {
    const api = fakeApi()
    const { container } = open()

    await screen.findByText('Product 01')
    for (const product of PRODUCTS.slice(0, 12)) {
      expect(screen.getByText(product.name)).toBeInTheDocument()
    }
    expect(screen.queryByText('Product 13')).not.toBeInTheDocument()
    expect(screen.getByText('€4.00')).toBeInTheDocument()
    expect(screen.getByText('€4.50')).toBeInTheDocument()
    expect(screen.getByText('€9.50')).toBeInTheDocument()
    const pictures = [...container.querySelectorAll('img')]
    expect(pictures.map((img) => img.getAttribute('src'))).toEqual(
      PRODUCTS.slice(0, 12).map((product) => product.image_url),
    )
    // The name stands beside the picture, so the picture is decorative (DESIGN.md).
    for (const img of pictures) expect(img).toHaveAttribute('alt', '')
    expect(api.requests.at(-1)?.origin).toBe(window.location.origin)
  })

  it.each([
    [30, '30 products'],
    [1, '1 product'],
  ])('AC12 shows the total number of matches: %i', async (total, text) => {
    fakeApi((url) => json(pageOf(url, PRODUCTS.slice(0, total))))
    open()

    await screen.findByText('Product 01')
    expect(shown(text)).not.toHaveLength(0)
  })

  it('AC12 redirects / to /products', async () => {
    fakeApi()
    open('/')

    await screen.findByText('Product 01')
    expect(window.location.pathname).toBe('/products')
  })

  it('AC12 shows a loading state until the first response arrives', async () => {
    const slow = held()
    fakeApi(slow.reply)
    open()

    expect(shown('Loading products')).not.toHaveLength(0)
    act(slow.release)

    await screen.findByText('Product 01')
    expect(shown('Loading products')).toHaveLength(0)
  })

  it('AC12 replaces the results with the loading state on a later request', async () => {
    const api = fakeApi()
    open()
    await screen.findByText('Product 01')

    const slow = held()
    api.reply = slow.reply
    await userEvent.click(control('Next'))

    expect(shown('Loading products')).not.toHaveLength(0)
    expect(screen.queryByText('Product 01')).not.toBeInTheDocument()
    act(slow.release)
    await screen.findByText('Product 13')
    expect(shown('Loading products')).toHaveLength(0)
  })

  it('links the wordmark to the product list', async () => {
    fakeApi()
    open()

    await screen.findByText('Product 01')
    expect(screen.getByRole('link', { name: 'Gatefold' })).toHaveAttribute('href', '/products')
  })
})

describe('paging', () => {
  it('AC13 "Next" shows the next page and puts it in the URL', async () => {
    const api = fakeApi()
    open()
    await screen.findByText('Product 01')

    await userEvent.click(control('Next'))

    await screen.findByText('Product 13')
    expect(window.location.pathname).toBe('/products')
    expect(urlPage()).toBe('2')
    expect(api.requests.at(-1)?.searchParams.get('page')).toBe('2')
    expect(screen.queryByText('Product 01')).not.toBeInTheDocument()
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
  })

  it('AC13 "Previous" shows the earlier page, and Back returns', async () => {
    fakeApi()
    open('/products?page=2')
    await screen.findByText('Product 13')

    await userEvent.click(control('Previous'))

    await screen.findByText('Product 01')
    expect(urlPage()).toBe('1')
    act(() => window.history.back())
    await screen.findByText('Product 13')
    expect(urlPage()).toBe('2')
  })

  it('AC13 browser Back returns to the page before "Next"', async () => {
    fakeApi()
    open()
    await screen.findByText('Product 01')
    await userEvent.click(control('Next'))
    await screen.findByText('Product 13')

    act(() => window.history.back())

    await screen.findByText('Product 01')
    expect(urlPage()).toBe('1')
    expect(screen.queryByText('Product 13')).not.toBeInTheDocument()
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
  })

  it.each([
    { path: '/products', first: 'Product 01', previous: false, next: true },
    { path: '/products?page=2', first: 'Product 13', previous: true, next: true },
    { path: '/products?page=3', first: 'Product 25', previous: true, next: false },
  ])('AC13 offers only the pages that exist at $path', async ({ path, first, previous, next }) => {
    fakeApi()
    open(path)

    await screen.findByText(first)
    expect(queryControl('Previous') !== null).toBe(previous)
    expect(queryControl('Next') !== null).toBe(next)
  })

  it('AC13 offers neither "Next" nor "Previous" when there is one page', async () => {
    fakeApi((url) => json(pageOf(url, PRODUCTS.slice(0, 12))))
    open()

    await screen.findByText('Product 01')
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument()
    expect(queryControl('Previous')).toBeNull()
    expect(queryControl('Next')).toBeNull()
  })
})

const withItem = (change: object): Reply => (url) => {
  const body = pageOf(url)
  return json({ ...body, items: [{ ...body.items[0], ...change }] })
}

describe('errors', () => {
  it.each<[string, Reply]>([
    ['the API answers 500', serverError],
    ['the API answers 503 with a product list', (url) => json(pageOf(url), 503)],
    ['the API cannot be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the body is not JSON', () => new Response('<!doctype html>', { status: 200 })],
    ['the body is null', () => json(null)],
    ['items are missing', () => json({ total: 30, page: 1, page_size: 12 })],
    ['total is text', (url) => json({ ...pageOf(url), total: '30' })],
    ['page_size is missing', (url) => json({ ...pageOf(url), page_size: undefined })],
    ['a product has no name', withItem({ name: undefined })],
    ['a price is text', withItem({ price_cents: '400' })],
    ['a product has no picture address', withItem({ image_url: undefined })],
  ])('AC14 shows an error with "Try again" when %s', async (_case, reply) => {
    fakeApi(reply)
    open()

    await screen.findByRole('heading', { level: 2, name: 'Products did not load' })
    expect(
      screen.getByText('The shop did not answer. Your filters are kept.'),
    ).toBeInTheDocument()
    expect(control('Try again')).toBeInTheDocument()
    expect(shown('Loading products')).toHaveLength(0)
    expect(screen.queryByText('Product 01')).not.toBeInTheDocument()
    expect(queryControl('Next')).toBeNull()
  })

  it('AC14 "Try again" repeats the request and shows the products', async () => {
    const api = fakeApi(serverError)
    open('/products?page=2')
    await screen.findByRole('heading', { level: 2, name: 'Products did not load' })
    const failed = api.requests.length

    api.reply = ok
    await userEvent.click(control('Try again'))

    await screen.findByText('Product 13')
    expect(api.requests.length).toBeGreaterThan(failed)
    expect(api.requests.at(-1)?.search).toBe(api.requests[0]?.search)
    expect(errorHeading()).not.toBeInTheDocument()
  })

  it('AC14 shows the loading state while "Try again" waits, and the error if it fails again', async () => {
    const api = fakeApi(serverError)
    open()
    await screen.findByRole('heading', { level: 2, name: 'Products did not load' })

    let release: () => void = () => {}
    api.reply = () =>
      new Promise((resolve) => {
        release = () => resolve(json({ detail: 'Internal Server Error' }, 500))
      })
    await userEvent.click(control('Try again'))

    expect(shown('Loading products')).not.toHaveLength(0)
    expect(errorHeading()).not.toBeInTheDocument()
    act(() => release())
    await screen.findByRole('heading', { level: 2, name: 'Products did not load' })
  })

  it.each<[string, Reply]>([
    ['there is no response', answersAfter(null)],
    ['the response is not complete', bodyNeverEnds],
  ])('AC14 fails the request after 10 seconds when %s', async (_case, reply) => {
    vi.useFakeTimers()
    const api = fakeApi(reply)
    open()

    await advance(9_900)
    expect(errorHeading()).not.toBeInTheDocument()
    expect(shown('Loading products')).not.toHaveLength(0)

    await advance(200)
    expect(errorHeading()).toBeInTheDocument()

    vi.useRealTimers()
    api.reply = ok
    await userEvent.click(control('Try again'))
    await screen.findByText('Product 01')
  })

  it('AC14 ignores a response that arrives after 10 seconds', async () => {
    vi.useFakeTimers()
    fakeApi(answersAfter(11_000))
    open()

    await advance(12_000)

    expect(errorHeading()).toBeInTheDocument()
    expect(screen.queryByText('Product 01')).not.toBeInTheDocument()
  })

  it('AC14 accepts a response that arrives within 10 seconds', async () => {
    vi.useFakeTimers()
    fakeApi(answersAfter(9_000))
    open()

    await advance(15_000)

    expect(screen.getByText('Product 01')).toBeInTheDocument()
    expect(errorHeading()).not.toBeInTheDocument()
  })
})

describe('page past the end', () => {
  it('AC15 says the page has no products and offers the first page', async () => {
    fakeApi()
    open('/products?page=7')

    await screen.findByRole('heading', { level: 2, name: 'Page 7 has no products' })
    expect(shown('30 products')).not.toHaveLength(0)
    expect(queryControl('Next')).toBeNull()
    expect(queryControl('Previous')).toBeNull()

    await userEvent.click(control('Go to page 1'))

    await screen.findByText('Product 01')
    expect(window.location.pathname).toBe('/products')
    expect(urlPage()).toBe('1')
  })

  it('AC15 keeps the filters in the way to the first page', async () => {
    fakeApi()
    open('/products?q=pear&category=prints&min_price=400&max_price=3000&page=7')
    await screen.findByRole('heading', { level: 2, name: 'Page 7 has no products' })

    await userEvent.click(control('Go to page 1'))

    await screen.findByText('Product 01')
    const params = new URLSearchParams(window.location.search)
    params.delete('page')
    expect(Object.fromEntries(params)).toEqual({
      q: 'pear',
      category: 'prints',
      min_price: '400',
      max_price: '3000',
    })
  })
})

describe('pictures that fail', () => {
  it('AC16 replaces only the failed picture and keeps name and price', async () => {
    fakeApi()
    const { container } = open()
    await screen.findByText('Product 01')
    const broken = container.querySelector('img[src$="product-01.svg"]')
    expect(broken).not.toBeNull()

    fireEvent.error(broken as Element)

    expect(container.querySelector('img[src$="product-01.svg"]')).toBeNull()
    expect(screen.getAllByText('No picture')).toHaveLength(1)
    expect(screen.getByText('Product 01')).toBeInTheDocument()
    expect(screen.getByText('€4.00')).toBeInTheDocument()
    expect(container.querySelectorAll('img')).toHaveLength(11)
  })
})

describe('keyboard, heading and title', () => {
  it('AC26 names the page in the heading and document title in every state', async () => {
    const api = fakeApi(serverError)
    open()
    expect(pageHeading()).toBeInTheDocument()
    expect(document.title).toBe('All paper, Gatefold')
    await screen.findByRole('heading', { level: 2, name: 'Products did not load' })
    expect(pageHeading()).toBeInTheDocument()

    api.reply = ok
    await userEvent.click(control('Try again'))

    await screen.findByText('Product 01')
    expect(pageHeading()).toBeInTheDocument()
    expect(document.title).toBe('All paper, Gatefold')
  })

  it('AC26 pages with the keyboard alone', async () => {
    const user = userEvent.setup()
    fakeApi()
    open()
    await screen.findByText('Product 01')

    await tabTo(user, 'Gatefold')
    await tabTo(user, 'Next')
    await user.keyboard('{Enter}')
    await screen.findByText('Product 13')

    await tabTo(user, 'Previous')
    await user.keyboard('{Enter}')
    await screen.findByText('Product 01')
  })

  it('AC26 retries with the keyboard alone', async () => {
    const user = userEvent.setup()
    const api = fakeApi(serverError)
    open()
    await screen.findByRole('heading', { level: 2, name: 'Products did not load' })

    api.reply = ok
    await tabTo(user, 'Try again')
    await user.keyboard('{Enter}')

    await screen.findByText('Product 01')
  })

  it('AC26 returns to page 1 with the keyboard alone', async () => {
    const user = userEvent.setup()
    fakeApi()
    open('/products?page=7')
    await screen.findByRole('heading', { level: 2, name: 'Page 7 has no products' })

    await tabTo(user, 'Go to page 1')
    await user.keyboard('{Enter}')

    await screen.findByText('Product 01')
  })

  it('AC29 leaves focus alone when the list first opens', async () => {
    fakeApi()
    open()

    await screen.findByText('Product 01')
    expect(pageHeading()).not.toHaveFocus()
  })

  it.each([
    { name: 'Next', path: '/products', before: 'Product 01', after: 'Product 13' },
    { name: 'Next', path: '/products?page=2', before: 'Product 13', after: 'Product 25' },
    { name: 'Previous', path: '/products?page=3', before: 'Product 25', after: 'Product 13' },
    { name: 'Previous', path: '/products?page=2', before: 'Product 13', after: 'Product 01' },
  ])('AC29 focuses the heading after "$name" from $path', async ({ name, path, before, after }) => {
    fakeApi()
    open(path)
    await screen.findByText(before)

    await userEvent.click(control(name))

    await screen.findByText(after)
    await waitFor(() => expect(pageHeading()).toHaveFocus())
    expect(pageHeading()).toHaveAttribute('tabindex', '-1')
  })

  it.each<[string, Reply]>([
    ['succeeds', ok],
    ['fails again', serverError],
  ])('AC29 focuses the heading when "Try again" %s', async (_case, second) => {
    const api = fakeApi(serverError)
    open()
    await screen.findByRole('heading', { level: 2, name: 'Products did not load' })
    const failed = api.requests.length

    api.reply = second
    await userEvent.click(control('Try again'))

    await waitFor(() => {
      expect(api.requests.length).toBeGreaterThan(failed)
      expect(shown('Loading products')).toHaveLength(0)
      expect(pageHeading()).toHaveFocus()
    })
  })

  it('AC29 focuses the heading after "Go to page 1"', async () => {
    fakeApi()
    open('/products?page=7')
    await screen.findByRole('heading', { level: 2, name: 'Page 7 has no products' })

    await userEvent.click(control('Go to page 1'))

    await screen.findByText('Product 01')
    await waitFor(() => expect(pageHeading()).toHaveFocus())
  })
})
