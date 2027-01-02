// Product page and the links to it, spec 001 task 5. The app reads window.location and calls the API
// with fetch. The 10 second limit must run on setTimeout, as on the list.
// AC27 (390 px) has no test here: jsdom has no layout, so it is judged from look.sh screenshots.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'

type Reply = (url: URL, signal: AbortSignal | null | undefined) => Response | Promise<Response>

// 01 to 15 are prints, 16 to 30 are cards. Prices run from €4.00 in steps of €0.50.
const PRODUCTS = Array.from({ length: 30 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0')
  return {
    id: `product-${number}`,
    name: `Product ${number}`,
    price_cents: 400 + index * 50,
    category: index < 15 ? { id: 'prints', name: 'Prints' } : { id: 'cards', name: 'Cards' },
    image_url: `/api/catalog/images/product-${number}.svg`,
  }
})

const description = (id: string) => `A made-up description of ${id}.`

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const detailOf = (url: URL) => {
  const found = PRODUCTS.find((product) => url.pathname === `/api/catalog/products/${product.id}`)
  return found && { ...found, description: description(found.id) }
}

const detail: Reply = (url) => {
  const found = detailOf(url)
  return found ? json(found) : json({ detail: 'Not Found' }, 404)
}
const serverError: Reply = () => json({ detail: 'Internal Server Error' }, 500)

const list: Reply = (url) => {
  const category = url.searchParams.get('category')
  const min = Number(url.searchParams.get('min_price') ?? '0')
  const page = Number(url.searchParams.get('page') ?? '1')
  const found = PRODUCTS.filter(
    (product) =>
      (category === null || product.category.id === category) && product.price_cents >= min,
  )
  const items = found.slice((page - 1) * 12, page * 12)
  return json({ items, total: found.length, page, page_size: 12 })
}

/** Replaces fetch. `api.list` and `api.detail` may be changed at any time. */
function fakeApi(replies: { list?: Reply; detail?: Reply } = {}) {
  const api = { list, detail, ...replies, listRequests: [] as URL[], detailRequests: [] as URL[] }
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input, window.location.origin)
    if (url.pathname === '/api/catalog/categories') {
      return json({
        items: [
          { id: 'cards', name: 'Cards' },
          { id: 'prints', name: 'Prints' },
        ],
      })
    }
    if (url.pathname === '/api/catalog/products') {
      api.listRequests.push(url)
      return api.list(url, init?.signal)
    }
    api.detailRequests.push(url)
    return api.detail(url, init?.signal)
  })
  return api
}

/** A response held back until `release` is called. */
function held(reply: Reply) {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const delayed: Reply = async (url, signal) => {
    await gate
    return reply(url, signal)
  }
  return { reply: delayed, release: () => release() }
}

/** Like real fetch: rejects on abort, otherwise answers after `ms`, or never. */
function answersAfter(ms: number | null): Reply {
  return (url, signal) =>
    new Promise((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      if (ms !== null) setTimeout(() => resolve(json(detailOf(url))), ms)
    })
}

/** Headers arrive, the body never ends. */
const bodyNeverEnds: Reply = (_url, signal) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"id": '))
        signal?.addEventListener('abort', () =>
          controller.error(new DOMException('Aborted', 'AbortError')),
        )
      },
    }),
    { headers: { 'Content-Type': 'application/json' } },
  )

function open(path = '/products/product-01') {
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

const heading = () => screen.getByRole('heading', { level: 1 })
const pageNamed = (name: string) => screen.findByRole('heading', { level: 1, name })
const link = (name: string) => screen.getByRole('link', { name })
const queryLink = (name: string) => screen.queryByRole('link', { name })
const tryAgain = () => screen.getByRole('button', { name: 'Try again' })
/** The whole panel of a product in the list, which is one link. */
const productLink = (name: string) =>
  screen.findByRole('link', { name: new RegExp(`^${name}\\b`) })
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** The page heading shows `name`, has focus, and the title names the page. */
async function arrivedAt(name: string) {
  await waitFor(() => {
    expect(heading()).toHaveTextContent(name)
    expect(heading()).toHaveFocus()
  })
  expect(heading()).toHaveAttribute('tabindex', '-1')
  expect(document.title).toBe(`${name}, Gatefold`)
}

/** Opens the list and chooses a product. */
async function choose(name: string, path = '/products') {
  const view = open(path)
  await userEvent.click(await productLink(name))
  return view
}

describe('from the list to a product', () => {
  it('AC23 makes the whole panel one link to the product', async () => {
    fakeApi()
    open('/products')

    const panel = await productLink('Product 01')

    expect(panel).toHaveAttribute('href', '/products/product-01')
    expect(within(panel).getByText('Product 01')).toBeInTheDocument()
    expect(within(panel).getByText('€4.00')).toBeInTheDocument()
    expect(panel.querySelector('img')).toHaveAttribute('src', PRODUCTS[0]?.image_url)
  })

  it('AC23 shows picture, name, price, category and description of the chosen product', async () => {
    const api = fakeApi()
    await choose('Product 02')

    await screen.findByText(description('product-02'))
    expect(window.location.pathname).toBe('/products/product-02')
    expect(api.detailRequests.at(-1)?.pathname).toBe('/api/catalog/products/product-02')
    expect(heading()).toHaveTextContent('Product 02')
    expect(screen.getByRole('img', { name: 'Picture of Product 02' })).toHaveAttribute(
      'src',
      '/api/catalog/images/product-02.svg',
    )
    expect(screen.getByText('€4.50')).toBeInTheDocument()
    expect(link('All paper')).toHaveAttribute('href', '/products')
    expect(link('Prints')).toHaveAttribute('href', '/products?category=prints')
    expect(link('Gatefold')).toHaveAttribute('href', '/products')
    expect(screen.queryByText('Product 01')).not.toBeInTheDocument()
  })

  it('AC23 shows the product when its address is opened directly', async () => {
    fakeApi()
    open('/products/product-16')

    await screen.findByText(description('product-16'))
    expect(heading()).toHaveTextContent('Product 16')
    expect(screen.getByText('€11.50')).toBeInTheDocument()
    expect(link('Cards')).toHaveAttribute('href', '/products?category=cards')
  })

  it('AC23 Back returns to the list with the same filters and page', async () => {
    const api = fakeApi()
    await choose('Product 15', '/products?category=prints&min_price=500&page=2')
    await screen.findByText(description('product-15'))

    act(() => window.history.back())

    await productLink('Product 15')
    expect(window.location.pathname).toBe('/products')
    expect(window.location.search).toBe('?category=prints&min_price=500&page=2')
    expect(api.listRequests.at(-1)?.search).toBe('?category=prints&min_price=500&page=2')
    expect(screen.getByLabelText('From €')).toHaveValue('5.00')
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.queryByText(description('product-15'))).not.toBeInTheDocument()
  })

  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }])(
    'AC23 leaves a modified click on a product to the browser: %o',
    async (modifier) => {
      const api = fakeApi()
      open('/products')
      const panel = await productLink('Product 01')
      let prevented: boolean | undefined
      // Runs after the app's handler, then stops jsdom from trying to navigate.
      const record = (event: Event) => {
        prevented = event.defaultPrevented
        event.preventDefault()
      }
      window.addEventListener('click', record)

      fireEvent.click(panel, modifier)
      window.removeEventListener('click', record)

      expect(prevented).toBe(false)
      expect(window.location.pathname).toBe('/products')
      expect(api.detailRequests).toHaveLength(0)
    },
  )

  it.each([
    { name: 'All paper', url: '/products', shows: 'Product 01', title: 'All paper' },
    { name: 'Prints', url: '/products?category=prints', shows: 'Product 01', title: 'Prints' },
  ])('AC23 AC26 opens the list from the path link "$name"', async ({ name, url, shows, title }) => {
    fakeApi()
    open()
    await screen.findByText(description('product-01'))

    await userEvent.click(link(name))

    await productLink(shows)
    expect(window.location.pathname + window.location.search).toBe(url)
    await arrivedAt(title)
  })

  it('shows the loading state, without path or price, until the product arrives', async () => {
    const slow = held(detail)
    fakeApi({ detail: slow.reply })
    open()

    expect(heading()).toHaveTextContent('Loading product')
    expect(document.title).toBe('Loading product, Gatefold')
    expect(queryLink('All paper')).toBeNull()
    expect(screen.queryByText(/€/)).not.toBeInTheDocument()

    act(slow.release)

    await screen.findByText(description('product-01'))
    expect(document.title).toBe('Product 01, Gatefold')
  })
})

describe('unknown product', () => {
  it('AC24 says the product was not found and links to the list', async () => {
    fakeApi()
    open('/products/nothing')

    await pageNamed('Product not found')
    expect(screen.getByText('There is no product at this address.')).toBeInTheDocument()
    expect(link('See all products')).toHaveAttribute('href', '/products')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
    expect(document.title).toBe('Product not found, Gatefold')

    await userEvent.click(link('See all products'))

    await productLink('Product 01')
    expect(window.location.pathname).toBe('/products')
    await arrivedAt('All paper')
  })
})

const withFields =
  (change: object): Reply =>
  (url) =>
    json({ ...detailOf(url), ...change })

describe('errors', () => {
  it.each<[string, Reply]>([
    ['the API answers 500', serverError],
    ['the API answers 503 with a product', (url) => json(detailOf(url), 503)],
    ['the API cannot be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the body is not JSON', () => new Response('<!doctype html>', { status: 200 })],
    ['the body is null', () => json(null)],
    ['the name is missing', withFields({ name: undefined })],
    ['the price is text', withFields({ price_cents: '400' })],
    ['the description is missing', withFields({ description: undefined })],
    ['the category has no name', withFields({ category: { id: 'prints' } })],
    ['the picture address is missing', withFields({ image_url: undefined })],
  ])('AC25 shows an error with "Try again", not "not found", when %s', async (_case, reply) => {
    fakeApi({ detail: reply })
    open()

    await pageNamed('Product did not load')
    expect(screen.getByText('The shop did not answer.')).toBeInTheDocument()
    expect(tryAgain()).toBeInTheDocument()
    expect(screen.queryByText('There is no product at this address.')).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).toBeNull()
    expect(document.title).toBe('Product did not load, Gatefold')
  })

  it('AC25 AC29 "Try again" repeats the request, shows the product and focuses the heading', async () => {
    const api = fakeApi({ detail: serverError })
    open()
    await pageNamed('Product did not load')
    const failed = api.detailRequests.length

    api.detail = detail
    await userEvent.click(tryAgain())

    await screen.findByText(description('product-01'))
    expect(api.detailRequests.length).toBeGreaterThan(failed)
    expect(api.detailRequests.at(-1)?.pathname).toBe('/api/catalog/products/product-01')
    await arrivedAt('Product 01')
  })

  it.each<[string, Reply, string]>([
    ['fails again', serverError, 'Product did not load'],
    ['finds no product', () => json({ detail: 'Not Found' }, 404), 'Product not found'],
  ])('AC25 AC29 focuses the heading when "Try again" %s', async (_case, second, title) => {
    const api = fakeApi({ detail: serverError })
    open()
    await pageNamed('Product did not load')

    const slow = held(second)
    api.detail = slow.reply
    await userEvent.click(tryAgain())
    expect(heading()).toHaveTextContent('Loading product')
    act(slow.release)

    await arrivedAt(title)
  })

  it.each<[string, Reply]>([
    ['there is no response', answersAfter(null)],
    ['the response is not complete', bodyNeverEnds],
  ])('AC25 fails the request after 10 seconds when %s', async (_case, reply) => {
    vi.useFakeTimers()
    const api = fakeApi({ detail: reply })
    open()

    await advance(9_900)
    expect(heading()).toHaveTextContent('Loading product')

    await advance(200)
    expect(heading()).toHaveTextContent('Product did not load')

    vi.useRealTimers()
    api.detail = detail
    await userEvent.click(tryAgain())
    await screen.findByText(description('product-01'))
  })

  it('AC25 ignores a response that arrives after 10 seconds', async () => {
    vi.useFakeTimers()
    fakeApi({ detail: answersAfter(11_000) })
    open()

    await advance(12_000)

    expect(heading()).toHaveTextContent('Product did not load')
    expect(screen.queryByText(description('product-01'))).not.toBeInTheDocument()
  })

  it('AC25 accepts a response that arrives within 10 seconds', async () => {
    vi.useFakeTimers()
    fakeApi({ detail: answersAfter(9_000) })
    open()

    await advance(15_000)

    expect(heading()).toHaveTextContent('Product 01')
    expect(screen.getByText(description('product-01'))).toBeInTheDocument()
  })
})

describe('picture that fails', () => {
  it('AC16 replaces the failed picture and keeps name and price', async () => {
    fakeApi()
    const { container } = open()
    const picture = await screen.findByRole('img', { name: 'Picture of Product 01' })

    fireEvent.error(picture)

    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('No picture')).toBeInTheDocument()
    expect(heading()).toHaveTextContent('Product 01')
    expect(screen.getByText('€4.00')).toBeInTheDocument()
  })
})

describe('focus, title and keyboard', () => {
  it('AC29 leaves focus alone when a product page is opened directly', async () => {
    fakeApi()
    open()

    await screen.findByText(description('product-01'))

    expect(heading()).toHaveTextContent('Product 01')
    expect(heading()).not.toHaveFocus()
  })

  it('AC26 focuses the heading of each page between list and product, with Back and Forward', async () => {
    fakeApi()
    await choose('Product 01')
    await arrivedAt('Product 01')

    act(() => window.history.back())
    await productLink('Product 01')
    await arrivedAt('All paper')

    act(() => window.history.forward())
    await screen.findByText(description('product-01'))
    await arrivedAt('Product 01')
  })

  it('AC26 focuses the list heading after the wordmark on a product page', async () => {
    fakeApi()
    await choose('Product 01')
    await screen.findByText(description('product-01'))

    await userEvent.click(link('Gatefold'))

    await productLink('Product 01')
    await arrivedAt('All paper')
  })

  it('AC26 does not take focus back from where the visitor moved while a product loads', async () => {
    const slow = held(detail)
    fakeApi({ detail: slow.reply })
    await choose('Product 01')
    const wordmark = link('Gatefold')
    act(() => wordmark.focus())

    act(slow.release)
    await screen.findByText(description('product-01'))

    expect(link('Gatefold')).toHaveFocus()
  })

  it('AC26 does not take focus back from where the visitor moved while the list loads', async () => {
    const api = fakeApi()
    open()
    await screen.findByText(description('product-01'))
    const slow = held(list)
    api.list = slow.reply
    await userEvent.click(link('All paper'))
    const search = screen.getByLabelText('Search')
    act(() => search.focus())

    act(slow.release)
    await productLink('Product 01')

    expect(screen.getByLabelText('Search')).toHaveFocus()
  })

  it('AC29 does not take focus back from where the visitor moved while "Try again" waits', async () => {
    const api = fakeApi({ detail: serverError })
    open()
    await pageNamed('Product did not load')
    const slow = held(detail)
    api.detail = slow.reply
    await userEvent.click(tryAgain())
    const wordmark = link('Gatefold')
    act(() => wordmark.focus())

    act(slow.release)
    await screen.findByText(description('product-01'))

    expect(link('Gatefold')).toHaveFocus()
  })

  async function tabTo(
    user: ReturnType<typeof userEvent.setup>,
    target: () => HTMLElement | null,
  ) {
    for (let presses = 0; presses < 60; presses += 1) {
      await user.tab()
      if (document.activeElement === target()) return
    }
    throw new Error('The control cannot be reached with Tab')
  }

  it('AC26 opens a product and returns through the path with the keyboard alone', async () => {
    const user = userEvent.setup()
    fakeApi()
    open('/products')
    const panel = await productLink('Product 01')

    await tabTo(user, () => panel)
    await user.keyboard('{Enter}')
    await screen.findByText(description('product-01'))

    await tabTo(user, () => queryLink('Gatefold'))
    await tabTo(user, () => queryLink('All paper'))
    await tabTo(user, () => queryLink('Prints'))
    await user.keyboard('{Enter}')

    await productLink('Product 01')
    expect(window.location.search).toBe('?category=prints')
  })

  it('AC26 retries and leaves a missing product with the keyboard alone', async () => {
    const user = userEvent.setup()
    const api = fakeApi({ detail: serverError })
    open('/products/nothing')
    await pageNamed('Product did not load')

    api.detail = detail
    await tabTo(user, () => screen.queryByRole('button', { name: 'Try again' }))
    await user.keyboard('{Enter}')
    await pageNamed('Product not found')

    await tabTo(user, () => queryLink('See all products'))
    await user.keyboard('{Enter}')
    await productLink('Product 01')
  })
})
