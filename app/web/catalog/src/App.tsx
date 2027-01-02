import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { fetchCategories, fetchProducts } from './api.ts'
import type { Category, Product, ProductPage } from './api.ts'
import { FilterForm } from './FilterForm.tsx'
import { countLine, euros, parseFilters, productsUrl } from './filters.ts'
import { ProductPage as ProductScreen } from './ProductPage.tsx'
import { load, Picture, useHeading, Wordmark } from './shared.tsx'
import type { Follow, Request } from './shared.tsx'

const PAGE_SIZE = 12

type Result = { request: Request; data: ProductPage | null }

function currentRequest(visit = 0): Request {
  if (window.location.pathname === '/') {
    window.history.replaceState(null, '', `/products${window.location.search}`)
  }
  const { pathname: path, search } = window.location
  return { path, search, visit }
}

export function App() {
  const [request, setRequest] = useState(() => currentRequest())
  // Set when the control in use is about to disappear, so that focus is not lost with it.
  const focusRef = useRef(false)

  useEffect(() => {
    const onPopState = () =>
      setRequest((previous) => {
        const next = currentRequest(previous.visit + 1)
        focusRef.current = next.path !== previous.path
        return next
      })
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function go(url: string, losesControl: boolean) {
    // The same address again adds no history entry, or Back would seem to do nothing.
    const same = new URL(url, window.location.href).href === window.location.href
    window.history[same ? 'replaceState' : 'pushState'](null, '', url)
    document.documentElement.scrollTop = 0
    const next = currentRequest(request.visit + 1)
    focusRef.current = losesControl || next.path !== request.path
    setRequest(next)
  }

  const follow: Follow = (event, losesControl = true) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    go(event.currentTarget.href, losesControl)
  }

  function retry() {
    focusRef.current = true
    setRequest({ ...request })
  }

  const id = /^\/products\/([^/]+)\/?$/.exec(request.path)?.[1]
  const screen = { request, focusRef, follow, onRetry: retry }
  return id ? <ProductScreen key={id} id={id} {...screen} /> : <ProductList {...screen} go={go} />
}

type ListProps = {
  request: Request
  focusRef: RefObject<boolean>
  follow: Follow
  onRetry: () => void
  go: (url: string, losesControl: boolean) => void
}

function ProductList({ request, focusRef, follow, onRetry, go }: ListProps) {
  const [result, setResult] = useState<Result | null>(null)
  const [categories, setCategories] = useState<Category[]>([])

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

  const heading = useHeading(title, loading, focusRef)

  const count = data ? countLine(data.total, filters) : ''
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const pageUrl = (page: number) => productsUrl(filters, { page: page > 1 ? String(page) : '' })

  let results: ReactNode
  if (loading) {
    results = <LoadingPanels />
  } else if (!data) {
    results = (
      <Message title="Products did not load" text="The shop did not answer. Your filters are kept.">
        <button type="button" className="button" onClick={onRetry}>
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
            <Panel key={product.id} product={product} follow={follow} />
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
        <Wordmark follow={follow} />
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

function Panel({ product, follow }: { product: Product; follow: Follow }) {
  return (
    <li className="panel" data-category={product.category.id}>
      <a href={`/products/${product.id}`} onClick={follow}>
        <Picture src={product.image_url} alt="" />
        <h2>{product.name}</h2>
        <p className="price">{euros(product.price_cents)}</p>
      </a>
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
