import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { fetchProduct } from './api.ts'
import type { ProductDetail } from './api.ts'
import { euros, productsUrl } from './filters.ts'
import { load, Picture, useHeading, Wordmark } from './shared.tsx'
import type { Follow, Request } from './shared.tsx'

type Props = {
  id: string
  request: Request
  focusRef: RefObject<boolean>
  follow: Follow
  onRetry: () => void
}

type Result = { request: Request; data: ProductDetail | 'missing' | null }

export function ProductPage({ id, request, focusRef, follow, onRetry }: Props) {
  const [result, setResult] = useState<Result | null>(null)

  useEffect(
    () =>
      load(
        (signal) => fetchProduct(id, signal),
        (data) => setResult({ request, data }),
      ),
    [id, request],
  )

  const loading = result?.request !== request
  const data = loading ? null : result.data
  const product = data === 'missing' ? null : data
  const title = loading
    ? 'Loading product'
    : (product?.name ?? (data === 'missing' ? 'Product not found' : 'Product did not load'))
  const heading = useHeading(title, loading, focusRef)

  return (
    <div className="sheet product" data-category={product?.category.id}>
      <header className="cover">
        <Wordmark follow={follow} />
        {product && (
          <nav className="path" aria-label="Path">
            <a className="link" href="/products" onClick={follow}>
              All paper
            </a>
            <span aria-hidden="true">/</span>
            <a
              className="link"
              href={productsUrl(new URLSearchParams(), { category: product.category.id })}
              onClick={follow}
            >
              {product.category.name}
            </a>
          </nav>
        )}
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {product && <p className="price">{euros(product.price_cents)}</p>}
        </div>
        {data === 'missing' && (
          <>
            <p className="lead">There is no product at this address.</p>
            <a className="button" href="/products" onClick={follow}>
              See all products
            </a>
          </>
        )}
        {!loading && !data && (
          <>
            <p className="lead">The shop did not answer.</p>
            <button type="button" className="button" onClick={onRetry}>
              Try again
            </button>
          </>
        )}
      </header>
      <main>
        <div className="stage">
          {product && (
            <Picture
              key={product.image_url}
              src={product.image_url}
              alt={`Picture of ${product.name}`}
            />
          )}
        </div>
        {product && <p className="description lead">{product.description}</p>}
      </main>
    </div>
  )
}
