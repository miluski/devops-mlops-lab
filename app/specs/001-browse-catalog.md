# 001 Browse, filter and search products

## Goal

A visitor can look through the shop's products, narrow them by category, price and words, and open one product. The shop has made-up seed data, so it is useful from the first start.

## API and UI contract

### Service `catalog` (port 8001)

All paths start with `/api/catalog`. Everything is public and read-only. Errors use FastAPI's default `{"detail": ...}` body.

**`GET /api/catalog/products`**

| Query parameter | Rule | Default |
|---|---|---|
| `q` | trimmed first, then at most 100 characters; blank means no search | none |
| `category` | one category id | none |
| `min_price`, `max_price` | integer cents, 0 to 1000000, both inclusive | none |
| `page` | 1 to 1000 | 1 |

```json
{
  "items": [
    {
      "id": "moss-notebook",
      "name": "Moss Notebook",
      "price_cents": 1250,
      "category": {"id": "notebooks", "name": "Notebooks"},
      "image_url": "/api/catalog/images/moss-notebook.svg"
    }
  ],
  "total": 30,
  "page": 1,
  "page_size": 12
}
```

A page has at most 12 items. `page_size` in the response is always 12, and no parameter changes it. `total` counts all matches, not only this page. Items are ordered by name, then id.

**`GET /api/catalog/products/{id}`** returns one product: the fields above plus `description`. An unknown id returns 404.

**`GET /api/catalog/categories`** returns `{"items": [{"id": "notebooks", "name": "Notebooks"}]}`, ordered by name.

**`GET /api/catalog/images/{id}.svg`** returns the product's picture as `image/svg+xml`. An unknown id returns 404.

`image_url` and the picture endpoint arrive with task 2. Everything else arrives with task 1.

### Microfrontend `catalog`

It runs alone until feature 2 adds the shell. It calls the API by root-relative path.

| Screen | URL | States |
|---|---|---|
| Product list | `/products`, and `/` redirects to it | loading, results, no matches, page past the end, error |
| Product page | `/products/{id}` | loading, product, not found, error |

- The list URL carries `q`, `category`, `min_price`, `max_price` and `page`, with the same meaning as in the API. The URL is the only source of the applied filters.
- Search text and both prices sit in one form and apply together on submit. The search field accepts at most 100 characters. Prices are typed in euros, such as `12` or `12.50`. A blank field means no filter.
- The form shows the values in the URL, with prices to two decimals. Every URL change resets it to them, including Back and Forward, and discards text that was typed but not submitted.
- Categories are links, with "All" first. Choosing one applies it at once. "All" removes the category filter and shows even when the categories cannot be loaded.
- The loading state replaces the results on every list request. The search form and category links stay usable meanwhile.
- A request without a complete response after 10 seconds counts as failed. A response that arrives later is ignored.
- Prices are shown as `€12.50`.

## Acceptance criteria

Numbers are permanent, so criteria added later are out of order.

### Catalog API

- AC1: Given an empty database, when the service starts, then `GET /products` reports a `total` of 30, every one of the 5 categories has at least 4 products, and every product has a name, a description and a price above 0.
- AC2: Given a database that already holds products, when the service starts again, then the products are unchanged and none are added.
- AC28: Given the first start failed partway through adding the seed data, when the service starts again on the same database, then the result is the same as in AC1.
- AC3: Given the seed data, when `GET /products` is called without parameters, then it returns the first 12 products in name order. `page=3` returns the last 6, and no product appears on two pages.
- AC4: Given the seed data, when `page` is past the last page, then the response is 200 with empty `items` and the true `total`.
- AC5: Given `q` with several words, when products are listed, then each result contains every word in its name or description, ignoring ASCII letter case. `%` and `_` match only themselves.
- AC6: Given `category`, `min_price`, `max_price` and `q` together, when products are listed, then each result meets all of them, and a product priced exactly at a limit is included.
- AC7: Given filters that match nothing, an unknown category, or `min_price` above `max_price`, when products are listed, then the response is 200 with empty `items` and `total` 0.
- AC8: Given a parameter outside its rule, such as `page=0`, `page=1001`, `min_price=-1`, `max_price=abc` or a `q` of 101 characters after trimming, when products are listed, then the response is 422 and names the parameter. A `q` of 100 characters with spaces around it is accepted.
- AC9: Given a known id, when `GET /products/{id}` is called, then it returns that product with its description. An unknown id returns 404.
- AC10: Given the seed data, when `GET /categories` is called, then it returns the 5 categories in name order.
- AC11: Given the seed data, when the `image_url` of each product is requested, then each returns 200 with type `image/svg+xml`, no two pictures are the same, and none contains a script or a link to an outside address. Each picture depicts the product it belongs to and follows `DESIGN.md`. A picture for an unknown id returns 404.

### Product list

- AC12: Given products exist, when the list opens, then it shows each product's picture, name and price, and the total number of matches. On this and every later list request, a loading state replaces the results until the response arrives.
- AC13: Given more than one page, when the visitor chooses "Next" or "Previous", then the other page shows, the URL changes, and browser Back returns to the earlier page. "Previous" is absent on the first page and "Next" on the last.
- AC14: Given the API fails, cannot be reached, does not respond within 10 seconds or returns an unexpected shape, when products are requested for the list, then an error message with a "Try again" button shows. The button repeats the request and shows the products if it succeeds.
- AC15: Given a `page` past the end of a non-empty result, when the list opens, then it says that the page has no products and links to the first page with the filters kept.
- AC16: Given a picture fails to load, when the list or product page shows, then the product's name and price stay readable and no broken-image icon appears.

### Search and filters

- AC17: Given the list, when the visitor submits search text or prices, or chooses a category, then the results match all applied filters, the URL holds them, and the page returns to 1. Filters that were already applied are kept.
- AC30: Given an applied search or price filter, when the visitor empties its field and submits, then the results are no longer limited by it and its parameter is gone from the URL. A field with only spaces counts as empty.
- AC31: Given text typed but not submitted, when the URL changes through a category, paging, Back or Forward, then the form shows the values in the URL and the typed text is gone.
- AC18: Given a URL with filters, when it is opened or reloaded, then the form, the marked category and the results match the URL. A value that breaks an API rule is ignored.
- AC19: Given filters that match nothing, when the results arrive, then a "no matches" message shows with a control that clears every filter and shows all products.
- AC20: Given a price that is not blank and not a number from 0 to 10000 with at most 2 decimals, when the form is submitted, then a message beside that field explains the problem and no request is sent.
- AC21: Given a slow response to an earlier filter, when it arrives after the response to a later one, then the later results stay on screen. The search form and category links work while a request is loading.
- AC22: Given the categories request fails or does not respond within 10 seconds but the products request succeeds, when the list opens, then products, search and price filters still work and "All" is the only category link. A category in the URL still applies, and "All" removes it.
- AC32: Given the visitor submits valid filters or chooses a category, when the request finishes, then focus is still on the control they used, and the new total, the "no matches" message or the error message is announced to screen readers.

### Product page

- AC23: Given the list, when the visitor chooses a product, then its page shows the picture, name, price, category and description. Browser Back returns to the list with the same filters and page.
- AC24: Given an unknown product id, when its page opens, then a "not found" message shows with a link to the list.
- AC25: Given the API fails, cannot be reached, does not respond within 10 seconds or returns an unexpected shape, when the product page opens, then an error message with a working "Try again" button shows, not the "not found" message.

### All screens

- AC26: Given only a keyboard, when the visitor uses a screen, then every control can be reached and used with visible focus. After moving between list and product page, focus is on the new page's main heading and the document title names the page.
- AC27: Given a viewport 390 pixels wide, when any screen shows, then nothing scrolls sideways and no text is cut off.
- AC29: Given the visitor uses a control that disappears with the old content ("Next", "Previous", "Try again", the link to the first page, or the control that clears every filter), when the request finishes, then focus is on the main heading and the heading is in view.

## Decisions

- **What the shop sells:** printed paper goods, in the categories notebooks, cards, prints, wrapping paper and calendars. The seed data is needed before the design work starts, so the spec has to choose. Flat printed goods can be drawn honestly as vector art, so the shop needs no stock photos or placeholders. `PRODUCT.md` may narrow the character and audience but keeps these categories.
- **Pictures:** original SVG drawings, committed in the `catalog` service and served by it. Later features, such as the cart, then get pictures from the same API. `image_url` is derived from the product id and not stored, so task 2 needs no data migration.
- **Order of pictures and screens:** pictures come before the list, so the list is never judged with empty frames. They must follow the visual direction, so the design is settled just before task 2.
- **Product id:** a readable, permanent text id such as `moss-notebook`. It serves as the key, the URL part and the reference for other services, so no separate slug is needed.
- **Storage:** SQLAlchemy on `DATABASE_URL`, with a local SQLite file as the default, as for every service. Tables and seed data are created at startup when there are no products. Changed seed data does not update an existing database; delete the local file instead.
- **Interrupted first start:** all seed data is written in one transaction. A failure leaves no products behind, so the next start seeds again.
- **Several instances starting at once on one empty database:** not supported. Start one instance first. This only matters once, and handling it needs database-specific code.
- **Search:** every word must appear somewhere in the name or description, as plain substring matching. This is enough for 30 products. Seed text is ASCII, because SQLite ignores case only for ASCII letters.
- **Filters that contradict each other:** an unknown category or a minimum above the maximum gives an empty result, not an error. The customer gets the "no matches" state with a way out, and there is one less case to handle.
- **Page size:** fixed at 12, because no screen needs another. The response keeps `page_size` so that clients can work out the last page.
- **Upper limits on `page` and prices:** they keep huge numbers from overflowing the database and causing a 500.
- **API address:** the service itself answers under `/api/catalog` and the frontend uses root-relative paths. No address is baked into the build, no CORS rules are needed, and a router in front can forward by prefix without rewriting. In development, the Vite server forwards `/api/catalog` to `http://localhost:8001`.
- **Routing:** the `catalog` app handles URLs under `/products` itself. In feature 2 the shell can hand over that whole prefix.
- **Filters in the URL:** results can be shared, reloaded and reached with Back, with no second copy of the state.
- **Typed but unsubmitted text:** discarded when the URL changes. Keeping it would show filters that are not applied.
- **Waiting time:** 10 seconds, so no screen loads forever. Tests use a fake clock.
- **Loading:** old results never stay on screen under new filters, and one loading state covers every list request.
- **Focus:** it moves to the heading only when the control that was used disappears, because it would otherwise be lost. After a filter change it stays, so the visitor can keep adjusting filters, and the outcome is announced instead. "Clears every filter" is a filter change too, but its control disappears with the "no matches" state.
- **Proof of criteria that automated tests cannot cover alone:**
  - Automated tests prove that a failed picture is replaced while name and price remain (AC16), and keyboard use, heading focus and the document title (AC26, AC29). Browsers scroll a focused heading into view themselves, so the tests check only its focus.
  - `reviewer-design` judges rendered images: that each picture depicts its product and follows `DESIGN.md` (AC11), and the 390 pixel screenshots from `./scripts/look.sh` (AC27).
  - `reviewer-code` proves visible focus (AC26) by comparing the focus styles with `DESIGN.md`. Screenshots do not show focus, and `reviewer-design` does not judge code.
- **Currency:** prices are integer cents with no currency field, because `000-shop.md` excludes multiple currencies. The frontend shows euros.
- **Stock:** not shown or filtered. `000-shop.md` gives stock reservation to `orders`, so feature 5 decides where stock lives.
- OWNER: Is a paper goods shop fine? Default: yes. Changing it after task 2 means new seed data and pictures.
- OWNER: Is the euro the right currency? Default: yes. Changing it later affects only how the frontend shows prices.
- OWNER: When you deploy this, `/api/catalog` must reach the `catalog` service on the same host as the frontend, and unknown frontend paths must return its `index.html`. No task here depends on it.

## Out of scope

- Shell, shared navigation and loading this app into another (feature 2).
- Cart buttons, stock, accounts and recommendations (features 3 to 7).
- Sorting choices, a choice of page size, several categories at once, search suggestions, typo tolerance and relevance ranking.
- Creating, editing or deleting products.
- Health and metrics endpoints.

## Tasks

1. [backend: catalog] Create the service with storage, the seed data, and the product list, product and category endpoints. Responses do not have `image_url` yet. Covers AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC10, AC28.
2. [backend: catalog] Draw one picture per seed product, serve the pictures, and add `image_url` to product responses. Before this task starts, `ux-researcher` writes `DESIGN.md`, covering product pictures, focus styles, the product list screen and the product page screen. Before it merges, `reviewer-design` must pass the rendered pictures, even though the task adds no screen. Covers AC11.
3. [frontend: catalog] Create the app with the new **product list** screen: products, paging, and loading, error and past-the-end states. Products are not links yet. Covers AC12, AC13, AC14, AC15, and AC16, AC26, AC27 and AC29 for this screen.
4. [frontend: catalog] Add search, price and category filters to the product list, with the "no matches" state. Covers AC17, AC18, AC19, AC20, AC21, AC22, AC30, AC31, AC32, and AC26, AC27 and AC29 for the new controls.
5. [frontend: catalog] Add the new **product page** screen and link to it from the list. Covers AC23, AC24, AC25, and AC16, AC26, AC27 and AC29 for this screen.
