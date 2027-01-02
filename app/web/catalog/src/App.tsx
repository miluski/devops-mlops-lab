import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { fetchProducts } from './api.ts'
import type { Product, ProductPage } from './api.ts'

const TIMEOUT_MS = 10_000
const PAGE_SIZE = 12

const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`

// A new object for every request, so an older response can never pass for the current one.
type Request = { search: string }
type Result = { request: Request; data: ProductPage | null }

function currentRequest(): Request {
  if (window.location.pathname === '/') {
    window.history.replaceState(null, '', `/products${window.location.search}`)
  }
  return { search: window.location.search }
}

function pageUrl(search: string, page: number) {
  const params = new URLSearchParams(search)
  if (page > 1) params.set('page', String(page))
  else params.delete('page')
  const query = params.toString()
  return query ? `/products?${query}` : '/products'
}

export function App() {
  const [request, setRequest] = useState(currentRequest)
  const [result, setResult] = useState<Result | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Set when the control in use is about to disappear, so that focus is not lost with it.
  const focusHeading = useRef(false)

  useEffect(() => {
    document.title = 'All paper, Gatefold'
    const onPopState = () => {
      focusHeading.current = false
      setRequest(currentRequest())
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    let stale = false
    fetchProducts(request.search, controller.signal)
      .catch(() => null)
      .then((data) => {
        clearTimeout(timer)
        if (!stale) setResult({ request, data })
      })
    return () => {
      stale = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [request])

  const loading = result?.request !== request
  const data = loading ? null : result.data
  const failed = !loading && !data

  useEffect(() => {
    if (loading || !focusHeading.current) return
    focusHeading.current = false
    heading.current?.focus()
  }, [loading])

  function follow(event: MouseEvent<HTMLAnchorElement>, losesControl = true) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    window.history.pushState(null, '', event.currentTarget.href)
    focusHeading.current = losesControl
    document.documentElement.scrollTop = 0
    setRequest(currentRequest())
  }

  function retry() {
    focusHeading.current = true
    setRequest({ ...request })
  }

  const count = data ? `${data.total} ${data.total === 1 ? 'product' : 'products'}` : ''
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const noMatches = data?.total === 0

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
  } else if (noMatches) {
    const params = new URLSearchParams(request.search)
    const narrowed = ['q', 'min_price', 'max_price'].some((name) => params.get(name))
    results = (
      <Message title="No products match" text={narrowed ? 'Try fewer words or a wider price range.' : undefined}>
        <a className="button" href="/products" onClick={follow}>
          Show all products
        </a>
      </Message>
    )
  } else if (data.items.length === 0) {
    results = (
      <Message title={`Page ${data.page} has no products`}>
        <a className="button" href={pageUrl(request.search, 1)} onClick={follow}>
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
            <a className="button previous" href={pageUrl(request.search, data.page - 1)} onClick={follow}>
              Previous
            </a>
          )}
          <p>{`Page ${data.page} of ${pages}`}</p>
          {data.page < pages && (
            <a className="button next" href={pageUrl(request.search, data.page + 1)} onClick={follow}>
              Next
            </a>
          )}
        </nav>
      </>
    )
  }

  return (
    <div className="sheet">
      <header className="cover">
        <a className="wordmark" href="/products" onClick={(event) => follow(event, false)}>
          Gatefold
        </a>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            All paper
          </h1>
          <p className="count">{loading ? 'Loading products' : count}</p>
        </div>
      </header>
      <main className="results">
        {results}
        <p className="visually-hidden" role="status">
          {failed ? 'Products did not load' : noMatches ? 'No products match' : count}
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
        <li className="panel" key={index}>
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
