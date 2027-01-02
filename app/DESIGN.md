# Gatefold design

The screen is one sheet of colored paper, folded into panels and opened flat. Panels touch. Each takes the color of its product category, and alternate panels are a shade darker, as a creased sheet is in side light. Choosing a category turns the whole sheet that color.

`PRODUCT.md` says who it is for. `design/research.md` holds the evidence and the look to avoid. Where a value below differs from habit, the value below wins.

Covers so far: product pictures, focus, the product list and the product page. Cart, checkout and the shell are added when their specs arrive.

## Color

Color strategy: full palette, one color per category. Color always repeats what text also says.

| Token | Value | Use |
|---|---|---|
| `--ink` | `#1f1b3a` | All text, field borders, buttons, the current category, focus |
| `--ink-hover` | `#3b3563` | Hover on ink buttons only |
| `--field` | `#fdfcff` | Inside fields and behind field errors |
| `--sheet` | `#f4f3f8` | Sheet with no category, text on ink |
| `--sheet-shade` | `#e6e4ee` | Shaded panels of that sheet |

| Category id | Lit | Shade |
|---|---|---|
| `notebooks` | `#f4a7b9` | `#e897ab` |
| `cards` | `#f6cb45` | `#eabc30` |
| `prints` | `#93bdf0` | `#82aee4` |
| `wrapping-paper` | `#8bcb9f` | `#7abd90` |
| `calendars` | `#f7945a` | `#ea8549` |

- Ink on these grounds has a contrast of 6.2:1 or more. Text is always ink on a ground, or `--sheet` on ink. There is no grey text.
- An unknown category id uses the sheet colors.
- There is no error red, success green or sale color. Words and a thicker border carry the state.
- One light theme. Set `color-scheme: light`. The buyer compares printed colors, so the grounds must not change with the device.

## Type

| Role | Font | Size and line height | Notes |
|---|---|---|---|
| Page heading | Londrina Solid 900 | `3.5rem/0.9`, from 900px `4.25rem/0.9` | `text-wrap: balance` |
| Message heading, product page price | Londrina Solid 400 | `2.5rem/1` | |
| Wordmark | Londrina Solid 900 | `1.5rem/1` | The word "Gatefold", no symbol |
| Name in a panel | Londrina Solid 400 | `1.5rem/1.05`, from 1200px `1.875rem/1.05` | `text-wrap: balance` |
| Description, message text | Anek Latin 400 | `1.25rem/1.5` | At most `34ch` |
| Body, links, buttons, count | Anek Latin 400 or 600 | `1.0625rem/1.5` | 600 for everything except running text |
| Field label | Anek Latin 600 | `0.9375rem/1.5` | Smallest text anywhere |

- Prices in panels are Anek Latin 600 with `font-variant-numeric: tabular-nums`.
- Sentence case everywhere. Product names keep the capitals they have in the data.
- Never letter-spaced capitals, italics or a third font.

Both fonts are under the SIL Open Font License 1.1. Install them from npm so that no request goes to a font service:

| Font | Package | Source |
|---|---|---|
| Londrina Solid, by The Londrina Solid Authors | `@fontsource/londrina-solid`, `latin-400.css` and `latin-900.css` | https://github.com/marcelommp/Londrina-Typeface |
| Anek Latin, by The Anek Project Authors | `@fontsource-variable/anek-latin`, `wght.css` | https://github.com/EkType/Anek |

Fallback for both is `sans-serif`. Both contain the euro sign.

## Space, grid and shape

- Spacing steps: 4, 8, 12, 16, 24, 32, 48 and 64 pixels. Nothing in between.
- Side padding is 16px, and 24px from 900px.
- Corners are square. Radius is always 0.
- No lines between things and no shadows in the interface. The change of color is the fold.
- The only borders are around fields.
- Controls are at least 44px high. Fields and buttons are 48px.

The sheet has two parts: the **cover**, which holds heading and controls, and the **panels**.

| Width | Layout | Panels per row | Shaded panels |
|---|---|---|---|
| below 900px | Cover above panels | 2 | `:nth-child(4n+2)`, `:nth-child(4n+3)` |
| 900 to 1199px | Cover left, `minmax(360px, 1fr) 3fr` | 2 | `:nth-child(4n+1)`, `:nth-child(4n)` |
| from 1200px | The same | 3 | `:nth-child(odd)` |

The grid runs to every screen edge, with no gap and no maximum width. The cover always uses the lit color. An incomplete last row shows the lit color of the page, like blank paper.

From 900px wide and 900px high, the list cover is sticky: `top: 0; height: 100vh; overflow-y: auto`. On lower screens it scrolls with the page, or its button could not be reached.

## Motion

Only the background of an ink button changes on hover, over 120ms with `cubic-bezier(0.25, 1, 0.5, 1)`. With `prefers-reduced-motion: reduce` it changes at once. Nothing else moves: no entrances, no hover lift, no shimmer, no spinner. Filters are used several times in a row, and movement would make each time slower.

## Focus

Every control shows this on `:focus-visible`. Never remove an outline without this replacement.

| Control | Outline | Offset |
|---|---|---|
| Fields, buttons, Next, Previous, text links, wordmark | `3px solid var(--ink)` | `2px` |
| Category link, product panel | `3px solid var(--ink)` | `-6px` |
| Current category link | `3px solid var(--sheet)` | `-6px` |
| Page heading, focused by script | `3px solid var(--ink)` | `4px` |

- Panels and category links touch their neighbours, which would cover an outer ring. So their ring is drawn inside.
- On an ink button the 2px gap shows the ground, which separates ring and button.
- Focus never changes color, size or position of the control itself.
- The page heading has `tabindex="-1"`. It is the same element in every state of a screen, so focus is not lost when its text changes.

## Product pictures

Every picture is an original SVG drawing made for this shop, and is part of this repository. There are no photos, stock images, traced artwork or generated bitmaps. They live in the `catalog` service, which serves them.

Six pictures in `design/pictures/` are final. Copy them into the service unchanged and match the other 24 to them.

### How they are drawn

They look cut from paper: flat filled shapes, slightly simplified, seen straight on.

1. `viewBox="0 0 400 400"`, no `width` or `height`. The first child is a `<title>` with the product name.
2. **Transparent background.** The panel gives the ground. A drawn background would hide the category color.
3. Draw the product as an object and not only its pattern: a book has a spine and page edge, a card has an inside and an envelope, a calendar has a binding.
4. One cast shadow for each object: its outline in `#1f1b3a` at 22% opacity, 10 to 14 units to the right and 12 to 18 units down. Apply the offset after any rotation, so that all shadows fall the same way. An object that stands on a surface, such as the desk calendar, casts a low shadow on that surface instead.
5. Flat colors only. An edge or fold is a darker flat tone. No gradients, filters, blur, transparency besides the shadow, outlines around shapes, or texture.
6. A stroke is allowed only where the thing is a line, such as a stem or string, at 4 units or wider. Any other detail is at least 2 units across, so it survives at 160 pixels.
7. No words, logos, prices or faces of people. Calendars may carry numerals, drawn as paths. Labels use plain bars for writing.
8. Nothing that the name and description do not support.
9. No `<text>`, `<style>`, `<script>`, `<image>`, `<foreignObject>`, event attributes, ids, or `href`. At most 20 KB.
10. Keep everything, shadow included, between 20 and 380 on both axes, and center the group by eye.

### Relative size

Shoppers judge size from pictures, so size follows four classes. The number is the longest side of the main object, without envelope or shadow.

| Class | Longest side | Products |
|---|---|---|
| S | 200 to 236 | Cards, postcards, pocket notebook |
| M | 245 to 260 | A5 and square notebooks, desk calendar |
| L | 262 to 300 | A4 prints, desk pad, wall calendars, wrapping paper |
| XL | 325 to 335 | A3 prints, large posters and calendars |

### Picture colors

| Name | Value | Dark tone |
|---|---|---|
| Ink | `#1f1b3a` | none |
| Charcoal | `#3a3748` | `#2a2836` |
| Paper | `#fbf3e0` | `#f6e8cc`, `#e9dcc0`, `#d9ccb0` |
| Red | `#d8392b` | `#a62a22` |
| Brick | `#b4452f` | `#8a3122` |
| Orange | `#ef7a34` | `#c9592a` |
| Yellow | `#f4c22f` | `#d3a01c` |
| Pink | `#f2a0b5` | `#d98199` |
| Green | `#1f6b4a` | `#16503a` |
| Leaf | `#5fa35a` | `#477f45` |
| Blue | `#2a4bb0` | `#1f3884` |
| Sky | `#a9cdf3` | `#7fabdd` |
| Kraft | `#b98a5a` | `#9c7146`, `#8b6239`, light `#cda173` |

A product's outer edge never uses the color closest to its own ground: no pink notebook, yellow card, sky print, leaf wrapping paper or orange calendar.

### The thirty pictures

| Product id | Class | Draw |
|---|---|---|
| `moss-notebook` | M | Upright A5 book in green with darker spine, page edge at the right. A cluster of leaf-colored moss mounds rises from the lower edge of the cover. |
| `tide-pocket-notebook` | S | Small upright blue book with rounded wave bands in sky and paper across the whole cover. |
| `brick-sketchbook` | M | **Final.** |
| `meadow-journal` | M | Upright green book covered in small red, yellow and paper flowers on leaf stems, taller toward the bottom. Ribbon marker below. |
| `graphite-grid-notebook` | M | Upright charcoal book lying half behind an open page of squared paper that shows the grid. |
| `sunday-planner-pad` | L | Landscape pad in paper with a red glued edge at the top, seven columns of bars, and the top sheet torn up at one corner. |
| `birthday-candles-card` | S | **Final.** |
| `paper-boat-card` | S | Blue folded card, a paper-colored folded boat on two flat sky waves, envelope in red behind. |
| `thank-you-leaves-card` | S | Paper-colored folded card with a wreath of red, orange and brick leaves around an empty middle, kraft envelope. |
| `winter-pine-card-set` | S | Six cards fanned out, all visible. The front one shows three green pines with paper-colored snow on blue. |
| `little-moon-card` | S | Blue folded card with a yellow crescent moon, closed eye, and three small stars. Paper-colored envelope. |
| `harbour-postcard-set` | S | Eight landscape postcards in a loose stack, all edges visible. The top one shows a red crane, a boat and a quay. |
| `lemon-branch-print` | L | Upright sheet in paper, one branch with three yellow lemons and dark green leaves. |
| `mountain-dawn-print` | XL | Upright sheet, paper border, five mountain layers from blue in front to pink behind, yellow half sun. |
| `city-rooftops-print` | XL | **Final.** |
| `fern-study-print` | L | Upright sheet in paper, three separate fern fronds side by side in green and leaf, a short bar under each. |
| `orange-circle-print` | XL | Upright poster in paper with one large orange circle above the middle. Nothing else on it. |
| `swimmers-print` | L | Upright sheet, paper border, blue pool with sky lane lines and four swimmers from above in red and yellow caps. |
| `confetti-wrapping-paper` | L | **Final.** |
| `ribbon-stripe-wrapping-paper` | L | Three folded sheets in a fan with wide red and paper stripes running straight across the folds. |
| `night-sky-wrapping-paper` | L | One blue sheet half unrolled from its roll, small yellow stars of two sizes. |
| `pear-orchard-wrapping-paper` | L | Two flat sheets in paper, the upper corner turned over, rows of yellow pears with green leaves, every second row shifted. |
| `kraft-dash-wrapping-paper` | L | **Final.** |
| `terrazzo-wrapping-paper` | L | Three sheets rolled together and standing upright, paper with angular chips in brick, blue, pink and charcoal. |
| `botanical-wall-calendar` | L | Upright sheet on a wire binding with a hanging hole. Upper two thirds one large green monstera leaf on paper, below it a grid of date squares. |
| `desk-flip-calendar` | M | **Final.** |
| `moon-phase-calendar` | XL | Upright ink poster with twelve rows of small paper-colored moons that wax and wane along each row. |
| `perpetual-birthday-calendar` | L | Tall narrow sheet, blue bar at the top, numerals 1 to 31 down the side with a writing line each, three lines marked with a small red cake. |
| `family-week-calendar` | L | Landscape sheet on a wire binding, five columns with a red, blue, green, yellow and pink head, seven rows. |
| `seasons-art-calendar` | XL | Upright sheet on a wire binding, four art panels in two rows: blossom branch, sun over sea, falling leaf, bare tree in snow. |

Judge a new picture on both grounds of its category, at 160 and 480 pixels, beside the six final ones. It passes if you can name the product without reading the title.

### In the interface

- A square box: `aspect-ratio: 1`, full width of the panel's content. Pictures are never cropped, tinted, framed or zoomed.
- In the list `alt=""`, because the name stands beside it. On the product page `alt="Picture of {name}"`.
- If a picture fails, remove the `img`, keep the square and show "No picture" centered in it, Anek 600. No icon.

## Controls

**Ink button.** Used for "Show results", "Try again", "Show all products", "Go to page 1", "See all products", "Next" and "Previous", whether it is a link or a button. Ink ground, `--sheet` text, 600, 24px side padding. Hover changes it to `--ink-hover`. There is no second button style.

**Text link.** Ink, 600, underlined, `text-underline-offset: 3px`, 44px high. Hover makes the underline 3px thick.

**Field.** The label stands above it, 8px away. 2px ink border, `--field` ground, 12px side padding. No placeholder text and no icon.

**Field error.** The field's border becomes 4px. The message stands on a `--field` block under the two price fields, across the full width, with 8px by 12px padding and weight 600. It names its field, and two errors make two messages. Connect it with `aria-describedby` and set `aria-invalid`. Focus the first wrong field. Text: "From: use a number from 0 to 10000, such as 12 or 12.50." or the same with "To".

**Category link.** A full block in the category's lit color with a 600 name. "All" has the sheet color. The current one is ink with `--sheet` text and `aria-current="true"`. Blocks touch each other and the edges of the cover. Below 900px they wrap into full rows that fill the width (`flex: 1 0 auto`). From 900px they are stacked. Hover underlines the name. They never scroll sideways and never turn into pills.

**Product panel.** Picture, name, price, in this order, left aligned. Padding is 8px 16px 24px, and from 900px 16px 24px 32px. The name is 8px under the picture and the price 8px under the name. Once products are links, the whole panel is one link, and hover underlines the name. The panel takes its own product's category color, also under "All".

## Product list screen

Order in the cover, in the code as well as on screen:

1. Wordmark, a link to `/products`. The shell takes it over in feature 2.
2. Page heading: the category name, or "All paper".
3. Count line.
4. Category links.
5. Form: Search across the full width, then "From €", "To €" and the button. On phones these three share one row (`1fr 1fr 1.4fr`, 8px apart), and the button gets its own row while an error shows. From 900px the button always has its own row.

Gaps in the cover are 16px, and 24px from 900px. The count line sits 8px under the heading. Filters are never hidden behind a button.

Under the panels comes the pager on the lit color: "Previous" left, "Page 2 of 3" in the middle, "Next" right. A missing button leaves its place empty. With one page, "Page 1 of 1" still shows.

**Count line.** It states every applied filter in words, because the form may be out of view:

- "30 products", "1 product"
- "3 products for “pear”, €5.00 to €20.00", "from €5.00" or "up to €20.00" when only one price is set

**States.** The cover stays in place and usable in all of them.

| State | Count line | Where the panels are |
|---|---|---|
| Loading | "Loading products" | 12 empty panels in the page's lit and shade colors, as high as real ones, with "Loading products" in the picture place of the first. Hidden from screen readers. |
| No matches | "0 products for ..." | "No products match" / "Try fewer words or a wider price range." / "Show all products" |
| Page past the end | "30 products", with the filters | "Page 7 has no products" / "Go to page 1" |
| Error | empty, its height is kept | "Products did not load" / "The shop did not answer. Your filters are kept." / "Try again" |

A message is one shaded panel over the whole results area, at least half the screen high, and full height from 900px. Padding is 48px by 16px, and 48px on all sides from 900px. Heading level 2, text and button are left aligned, 16px apart. No illustration, and the pager is absent. When only a category is applied and nothing matches, leave out the hint about words and prices.

**Announcements.** One visually hidden `role="status"` element stays on the page and receives the outcome: the count line, "No products match", or "Products did not load". Nothing else is a live region, so nothing is read twice.

**Category names that are missing.** When the categories cannot be loaded, take the name from the first product. With neither, or with an unknown id, the heading is "Products".

**Document title.** "{heading}, Gatefold".

## Product page screen

The whole sheet has the category color. Below 900px the order is: wordmark, path, name, price, picture, description. From 900px everything except the picture is in the left column, and the picture fills the right side at full height.

- **Path:** "All paper / Prints", two text links 8px apart, which also names the category. "All paper" opens `/products` and the category opens its list. Returning to the earlier filters is the browser's Back.
- **Name:** page heading. **Price:** 16px under it, the largest price in the shop.
- **Picture:** on the shade color, edge to edge. From 900px it is centered, at most `92vh` high, in a panel of at least `100vh`. It does not zoom, because a vector drawing has no hidden detail.
- **Description:** 24px under the picture or, from 900px, under the price.
- Leave nothing empty for the cart. Feature 3 puts its control directly under the price.
- Do not add stock, delivery, ratings or related products. No service provides them yet.

| State | Page heading | Content |
|---|---|---|
| Loading | "Loading product" | Cover and empty picture panel in sheet colors. No path or price. |
| Not found | "Product not found" | "There is no product at this address." / "See all products" |
| Error | "Product did not load" | "The shop did not answer." / "Try again" |

Not found and error use the sheet colors. Text and button are under the heading in the cover, and the picture panel stays empty. The document title is "{heading}, Gatefold" in every state.

## Words

Write about the object or the action, in short sentences. Say what happened and what to do next. Buttons start with a verb, except "Next" and "Previous". No exclamation marks, apologies, jokes or claims about quality. No dashes as punctuation.

## Never

- Cream or beige pages, serif type, sage and terracotta, line-drawn leaves as decoration.
- Products on white or grey, except empty panels of the sheet without a category.
- Gaps between panels, rounded corners, cards, interface shadows, black table lines.
- Pills, badges, stickers, icons, patterns or illustrations outside product pictures.
- Category colors for anything other than that category.
- Filters behind a button, in a drawer or in a modal.
- A hero banner, slogan, newsletter box, pop-up or carousel.
- Placeholder pictures or text, and facts the data does not contain.
- Skeleton shimmer, spinners, parallax, entrance animation or hover zoom.
- Loose colors or sizes in components. Every value comes from a token that is defined once.
