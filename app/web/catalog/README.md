# catalog (web)

The shop's product screens, as a React app. The list is at `/products` and one product at `/products/{id}`. It calls the catalog service by root-relative path (`/api/catalog`).

## Run

Start `services/catalog` on port 8001, then run `pnpm install` and `pnpm dev`. Vite forwards `/api/catalog` to `http://localhost:8001`.

## Test

`pnpm exec vitest run`

## Settings

None.
