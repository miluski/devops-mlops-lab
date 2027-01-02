import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { fetchCategories, fetchProducts } from './api.ts'
import type { Category, Product, ProductPage } from './api.ts'
import { FilterForm } from './FilterForm.tsx'
import { countLine, euros, parseFilters, productsUrl } from './filters.ts'

const TIMEOUT_MS = 10_000
const PAGE_SIZE = 12

// A new object for every request, so an older response can never pass for the current one.
// `visit` counts navigations: "Try again" repeats a request without one.
type Request = { search: string; visit: number }
type Result = { request: Request; data: ProductPage | null }

function currentRequest(visit = 0): Request {
  if (window.location.pathname === '/') {
    window.history.replaceState(null, '', `/products${window.location.search}`)
  }
  return { search: window.location.search, visit }
}

/** Runs a request that fails after 10 seconds. Returns the effect cleanup, which drops the answer. */
function load<T>(run: (signal: AbortSignal) => Promise<T>, done: (value: T | null) => void) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let stale = false
  run(controller.signal)
    .catch(() => null)
    .then((value) => {
      clearTimeout(timer)
      if (!stale) done(controller.signal.aborted ? null : value)
    })
  return () => {
    stale = true
    clearTimeout(timer)
    controller.abort()
  }
}

export function App() {
  const [request, setRequest] = useState(() => currentRequest())
  const [result, setResult] = useState<Result | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const heading = useRef<HTMLHeadingElement>(null)
  // Set when the control in use is about to disappear, so that focus is not lost with it.
  const focusHeading = useRef(false)

  useEffect(() => {
    const onPopState = () => {
      focusHeading.current = false
      setRequest((previous) => currentRequest(previous.visit + 1))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => load(fetchCategories, (items) => setCategories(items ?? [])), [])

  useEffect(() => {
    const query = parseFilters(request.search).toString()
    return load(
      (signal) => fetchProducts(query && `?${query}`, signal),
      (data) => setResult({ request, data }),
    )
  }, [request])

  const loading = result?.request !== request
  const data = loading ? null : result.data
  const failed = !loading && !data

  const filters = parseFilters(request.search)
  const category = filters.get('category')
  const first = data?.items[0]?.category
  const title = category
    ? (categories.find((item) => item.id === category)?.name ??
      (first?.id === category ? first.name : 'Products'))
    : 'All paper'

  useEffect(() => {
    document.title = `${title}, Gatefold`
  }, [title])

  useEffect(() => {
    if (loading || !focusHeading.current) return
    focusHeading.current = false
    // Only focus that was lost with its control: the visitor may have moved on during the load.
    if (document.activeElement === document.body) heading.current?.focus()
  }, [loading])

  function go(url: string, losesControl: boolean) {
    // The same address again adds no history entry, or Back would seem to do nothing.
    const same = new URL(url, window.location.href).href === window.location.href
    window.history[same ? 'replaceState' : 'pushState'](null, '', url)
    focusHeading.current = losesControl
    setRequest(currentRequest(request.visit + 1))
  }

  function follow(event: MouseEvent<HTMLAnchorElement>, losesControl = true) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    document.documentElement.scrollTop = 0
    go(event.currentTarget.href, losesControl)
  }

  function retry() {
    focusHeading.current = true
    setRequest({ ...request })
  }

  const count = data ? countLine(data.total, filters) : ''
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const pageUrl = (page: number) => productsUrl(filters, { page: page > 1 ? String(page) : '' })

  let results: ReactNode
  if (loading) {
    results = <LoadingPanels />
  } else if (!data) {
    results = (
      <Message title="Products did not load" text="The shop did not answer. Your filters are kept.">
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </Message>
    )
  } else if (data.total === 0) {
    const narrowed = ['q', 'min_price', 'max_price'].some((key) => filters.has(key))
    results = (
      <Message
        title="No products match"
        text={narrowed ? 'Try fewer words or a wider price range.' : undefined}
      >
        <a className="button" href="/products" onClick={follow}>
          Show all products
        </a>
      </Message>
    )
  } else if (data.items.length === 0) {
    results = (
      <Message title={`Page ${data.page} has no products`}>
        <a className="button" href={pageUrl(1)} onClick={follow}>
          Go to page 1
        </a>
      </Message>
    )
  } else {
    results = (
      <>
        <ul className="panels">
          {data.items.map((product) => (
            <Panel key={product.id} product={product} />
          ))}
        </ul>
        <nav className="pager" aria-label="Pages">
          {data.page > 1 && (
            <a className="button previous" href={pageUrl(data.page - 1)} onClick={follow}>
              Previous
            </a>
          )}
          <p>{`Page ${data.page} of ${pages}`}</p>
          {data.page < pages && (
            <a className="button next" href={pageUrl(data.page + 1)} onClick={follow}>
              Next
            </a>
          )}
        </nav>
      </>
    )
  }

  return (
    <div className="sheet" data-category={category ?? undefined}>
      <header className="cover">
        <a className="wordmark" href="/products" onClick={(event) => follow(event, false)}>
          Gatefold
        </a>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <p className="count">{loading ? 'Loading products' : count}</p>
        </div>
        <nav className="categories" aria-label="Categories">
          {[{ id: '', name: 'All' }, ...categories].map((item) => (
            <a
              key={item.id}
              data-category={item.id}
              href={productsUrl(filters, { category: item.id })}
              aria-current={item.id === (category ?? '') || undefined}
              onClick={(event) => follow(event, false)}
            >
              {item.name}
            </a>
          ))}
        </nav>
        <FilterForm
          filters={filters}
          visit={request.visit}
          onApply={(changes) => go(productsUrl(filters, changes), false)}
        />
      </header>
      <main className="results">
        {results}
        <p className="visually-hidden" role="status">
          {failed ? 'Products did not load' : data?.total === 0 ? 'No products match' : count}
        </p>
      </main>
    </div>
  )
}

function Panel({ product }: { product: Product }) {
  const [broken, setBroken] = useState(false)
  return (
    <li className="panel" data-category={product.category.id}>
      {broken ? (
        <span className="picture">No picture</span>
      ) : (
        <img className="picture" src={product.image_url} alt="" onError={() => setBroken(true)} />
      )}
      <h2>{product.name}</h2>
      <p className="price">{euros(product.price_cents)}</p>
    </li>
  )
}

function LoadingPanels() {
  return (
    <ul className="panels" aria-hidden="true">
      {Array.from({ length: PAGE_SIZE }, (_, index) => (
        <li className="panel placeholder" key={index}>
          <span className="picture">{index === 0 && 'Loading products'}</span>
          <h2>&nbsp;</h2>
          <p className="price">&nbsp;</p>
        </li>
      ))}
    </ul>
  )
}

function Message({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <div className="message">
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {children}
    </div>
  )
}
