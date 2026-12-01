# DITT: design system

A one-person broadsheet, kept quiet. One ruled header line, a ledger of entries, and a calm centred reading column. Black on white or white on black, and nothing else.

## Ink
| Token | Light | Dark | Use |
|---|---|---|---|
| `--ink` | `#000` | `#fff` | Text, rules, solid fills |
| `--paper` | `#fff` | `#000` | Ground |
| `--mute` | ink 60% | ink 60% | Secondary text (≥4.5:1) |
| `--faint` | ink 14% | ink 14% | Inner hairlines |
| `--wash` | ink 4% | ink 4% | Row hover, quiet fills |

No colour, ever. Emphasis comes from inversion (ink block with paper text), weight, and size. The theme follows the system and remembers the visitor's toggle (`localStorage: ditt-theme`).

## Type
| Voice | Face | Use |
|---|---|---|
| Headline | Libre Franklin 600–800 | Wordmark (800, 17px), titles (700, -0.025em), UI |
| Reading | Source Serif 4 | Post bodies, standfirsts (deks), empty-state lines |
| Typewriter | Courier Prime | Dates, entry numbers, labels, buttons, metadata, code |

Scale: `--step--1` 13px · `--step-0` 16px · `--step-1` 17px · `--step-2` 19px · `--step-3` 22–26px · `--step-4` 28–36px (post titles, the largest type anywhere). Body text 16px on phones, 17px on desktop, line-height 1.75, 64ch measure in a 680px column.

## Rules
- `1px` ink (`--rule`): structural divisions such as masthead cells, year blocks, the lead, and article sections.
- `1px` faint (`--rule-faint`): rows inside a structure.
- Grids of images use a `1px` gap over an ink ground, so the cells read as a printed plate grid.

## Components
- **Masthead:** one line over a 1px rule: the DITT wordmark, "by anthony.", the nav, and a square theme swatch.
- **Ledger:** columns No. / Title + dek / Kind / Date, grouped by year. On hover the number inverts into an ink block and the title underlines.
- **Lead:** the newest entry leads the front page at `--step-4`.
- **Buttons:** square and outlined, typewriter caps. Hover inverts, press scales to 0.97. `.btn--solid` is the primary action.
- **Status:** an outlined pill for Draft, an inverted pill for Published.
- **Dialogs:** native `<dialog>`, 1px ink frame, paper backdrop at 80%.

## Motion
Hover only, behind `(hover: hover) and (pointer: fine)`: underline, inversion, image zoom 1.02–1.03, the theme swatch turns 180°. Ease `cubic-bezier(0.23, 1, 0.32, 1)`. No scroll animation. Dialogs fade in over 180ms. Everything is disabled under reduced motion.

## Don'ts
No colour accents, gradients (the theme swatch excepted), shadows, rounded corners, cards-as-layout, emoji icons, or eyebrow labels above headings. Gallery images always render greyscale.
