# Design research

Done on 2027-01-01 for features 001 onward. Reference screenshots are not committed. Recreate them with `./scripts/look.sh <url> ref-<name>`.

## UX studies

Baymard tests with shoppers and scores large sites against the results. The percentages are shares of benchmarked sites unless noted. Different Baymard articles give different figures for the same topic, so treat them as direction, not precision.

| Source | What it taught | What we do |
|---|---|---|
| [Baymard, Product list UX](https://baymard.com/blog/current-state-product-list-and-filtering) (updated Sep 2025) | 58% of desktop and 78% of mobile lists are mediocre or worse. Hidden filter toolbars make people open each one to see its options. 20% of sites do not show which filters are applied. | Filters stay open and visible. The line under the heading states every applied filter in words. |
| [Baymard, Mobile UX trends 2026](https://baymard.com/blog/mobile-ux-ecommerce) (updated Jul 2026) | 27% have no visible submit button beside search. 66% hide applied filters on mobile. 94% do not highlight the current section. 93% show generic error messages. | A labelled submit button, the filter line on phones too, the current category in ink, and errors that say what to type. |
| [Baymard, Product page UX 2026](https://baymard.com/research-articles/current-state-ecommerce-product-page-ux) (updated Mar 2026) | 42% of users try to judge size from the pictures, and 37% of sites give no sense of scale. Shoppers look for total cost and returns near the buy button. | Pictures follow four relative size classes, so a card never looks as large as a poster. Room is kept under the price for feature 3. |
| [NN/g, Alternatives to pagination](https://www.nngroup.com/articles/alternatives-pagination-listing-pages/) (Mar 2022) | Small lists may use "show more", but the total must be visible and Back must restore the place. | The spec sets paging with URLs, which restores the place. We always show the total and "Page 1 of 3". |
| [Baymard, Checkout flow](https://baymard.com/blog/checkout-flow-ux-optimization) (updated Nov 2026) | 62% do not make guest checkout the most prominent option. Unexpected costs are the top reason to leave. An average checkout has 19.9 form elements where 12 can do. Labels belong above fields and errors beside them. | Sets the field and error style now. Cart and checkout screens are designed when their specs arrive. |

Known gaps: Baymard advises at least three pictures per product, sorting, and combinable categories. The spec gives one picture and rules the other two out. With 30 products this is acceptable.

## Shops studied

| Shop | Trade | One decision that works, and why |
|---|---|---|
| [Teenage Engineering](https://teenage.engineering/store) | electronics | Categories are one line of plain words with the count at the end. You see the whole range and where you are without opening a menu. |
| [Present & Correct](https://www.presentandcorrect.com/collections/all) | stationery | Flat objects are shot straight on in one light. Thirty unrelated things read as one shop because the picture rules never change. |
| [Wrap](https://wrapmagazine.com/collections/wrapping-paper) | wrapping paper, cards | Wrapping paper is shown folded, rolled or on a box, never as a flat swatch. You understand that it is an object and how the pattern scales. |
| [Draw Down](https://draw-down.com/collections/all) | design books | Pictures touch each other and the screen edge. On a phone two columns get the full 390 pixels, so pictures are larger than in a padded grid. |
| [Choosing Keeping](https://choosingkeeping.com/collections/notebooks) | stationery | Every notebook has the same angle with spine and page edge visible. The edge says "book" before you read the name. |
| [Fishwife](https://eatfishwife.com/collections/all) | tinned fish | Illustrated packaging carries the whole brand, and the current category chip is filled. Drawn color can sell without lifestyle photos. |
| [Hem](https://www.hem.com/en-eu/accessories) | furniture | "Page 1 of 2, 54 products" sits directly above the list. Orientation comes before browsing. |

Captured but not used: Marimekko (cookie wall), Papier (403), Field Notes (bot check), HAY (404), and Areaware and Tattly (empty lists).

**What nobody does.** All seven put products on white, grey or cream. The ground behind a product carries no information anywhere. That is the opening for this shop.

## Already everywhere, so avoided

- Light grey product squares with a small name and price below (five of seven).
- Cream page with serif type and hairlines (Choosing Keeping does it well, and many copies do not).
- Visible black table lines around every cell (Draw Down, Areaware).
- Black outlines with pills and sticker badges (Fishwife).
- Filters behind a "Filter" button, centered page titles, newsletter bars and pop-ups.

## Anti-reference: the look without research

A warm cream page with near-black brown text. A high-contrast serif for headings, perhaps in italics, over a neutral sans. Sage green and terracotta accents. A centered title with one sentence about "thoughtful paper goods". Small spaced capitals above it. Filter pills. A four-column grid of rounded cards with soft shadows, each product on beige, lifting on hover. Fine line drawings of leaves. It could sell candles, tea or skincare.

If a screen drifts toward this, it fails review.

## Directions drafted

**A. Plan chest (rejected).** A flat-file cabinet: dense rows with a label, paper size and price, small pictures, a condensed grotesque, dark green and brass. Useful for comparing, but it is the archive look collectors' shops already have. It makes the pattern small, which is the one thing our buyer judges. With a different logo it sells maps or drawing tools.

**B. Print run (rejected).** Two spot colors overprinted on white, misregistered type, crop marks and color bars in the margins, a loose poster-like layout. Lively, but it is a familiar studio style. The effects would fight thirty differently colored products, and the marks would be decoration with no meaning. Any zine shop could use it.

**C. Unfolded sheet (chosen).** The screen is one sheet of colored paper folded into panels and opened flat. Panels touch. Each takes the color of its product category, and alternate panels are a shade darker, as a creased sheet is in side light. Choosing a category turns the whole sheet that color. Type looks cut with scissors, and the pictures are drawn the same way.

Why C:

- **Furthest from the anti-reference:** no cream, serif, hairlines, cards, gaps or grey squares.
- **It serves the buyer:** the ground color tells them the kind of product, which was neutral space in all seven shops. Full-bleed panels give phone pictures the most room.
- **It fails the logo swap:** the colors are this shop's five categories and the folds are its name. Another shop would have to change its structure, not its logo.

## Tested before writing

A throwaway page with six drawn products was rendered at 390 and 1440 pixels: all products, one category, a product page, a field error, and the longest names. Changes that came from looking at it:

- The heading was 5.25rem on desktop. That left too little margin for the longest words in a 360 pixel column, so it is now 4.25rem.
- With 1 result, the rest of the sheet stays the category color. It reads as blank paper, not as a missing part.
- On a phone the button became too narrow when an error took its row. The button now has its own row in that case.
- The shadow of a rotated roll pointed the wrong way. Shadows are now offset after rotation.
- `impeccable detect` reported nothing on any page.

A second round covered focus, loading, no matches, error and the missing picture:

- The focus ring with a 3px offset cut into the label above a field and touched the next field. The offset is now 2px and labels stand 8px away.
- A ring around a category link or panel would be covered by its neighbour, so it is drawn inside.
- The error was written twice, in the count line and in the message. The count line is now empty on errors.
- The sketchbook was drawn smaller than a card. It is now larger, and `DESIGN.md` fixes the size classes.
- The cover is about 810 pixels high on desktop, so a sticky one would hide its button on a small laptop. It is sticky only from 900 pixels of height.
- Three panels beside the cover are too narrow below 1200 pixels, so there are two. This was calculated, not rendered.
- The longest word, "Sketchbook", is 302 pixels wide in the desktop heading and 248 in the phone heading. Both fit, down to a 320 pixel screen.

Contrast of ink on all ten category colors is between 6.2:1 and 10.6:1.

## Least certain

The heading font, Londrina Solid, is close to children's publishing. It matches the cut-paper pictures and gives the shop a voice, but on a gift for an adult it may feel too playful. It is used only for names and headings, so replacing it means changing one token.
