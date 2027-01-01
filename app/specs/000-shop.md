# 000 Online shop

The scope every other spec must fit. The planner reads this first.

## Goal

A small but realistic shop: customers browse products, fill a cart, place orders and get recommendations. It should be simple to understand and made of parts that can be deployed, scaled and broken separately.

## Services

| Service | Owns |
|---|---|
| `catalog` | Products, categories, prices, search |
| `cart` | Each customer's current cart |
| `orders` | Checkout, orders, stock reservation, a simulated payment |
| `users` | Accounts and sign-in |
| `recommendations` | Products suggested for a customer or product |

## Microfrontends

| App | Shows |
|---|---|
| `shell` | Layout, navigation, sign-in, loads the others |
| `catalog` | Product list, search, product page, recommendations |
| `checkout` | Cart, checkout, order history |

## Features, in build order

1. Browse, filter and search products, with seed data
2. Shell that loads the catalog microfrontend
3. Cart for a visitor
4. Accounts and sign-in, with the visitor's cart kept
5. Checkout with stock reservation and simulated payment
6. Order history
7. Recommendations, starting with "often bought together" rules

## Rules

- No real payments, emails or personal data. All data is made up.
- Recommendations sit behind a stable API, so a trained model can replace the rules later.
- One service being down degrades the shop but does not take it down.

## Out of scope

Admin UI, returns, discounts, multiple currencies, translations, native apps.
