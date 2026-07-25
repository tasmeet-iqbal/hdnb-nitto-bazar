# Class 3 deck: design guidelines

Reference for `class3.html`. Values pulled straight from the file. Use these when adding or editing slides so everything stays consistent.

## Font

- Family: **Montserrat**, weights 400 to 800. Fallback: Arial, sans-serif.
- Loaded inline as a base64 woff2, so the deck renders offline with no external request.

## Color tokens (`:root`)

| Token | Hex | Used for |
|---|---|---|
| `--blue` | `#148FE8` | kicker, title, active nav highlight |
| `--ink` | `#31364A` | card titles, body and bullet text, icons |
| `--grey` | `#70758A` | subtitle, secondary text |
| `--border` | `#DADDE3` | card borders |
| `--white` | `#FFFFFF` | card fill, slide background |
| `--hair` | `#D1D1D1` | footer top rule, thin dividers |
| `--paper` | `#F7F8F9` | subtle fills |
| `--neg` | `#C0392B` | negative or warning state |
| `--neg-bg` | `#FCEDEC` | negative fill |
| `--neg-border` | `#E4A9A3` | negative border |

Color rule: blue is reserved for the kicker and title (the deck's standard heading treatment) and for genuine meaning (warnings, status, active nav). Everything else stays ink or grey on white. Never color a card to make it look designed.

## Type scale

| Element | Size | Weight | Color | Notes |
|---|---|---|---|---|
| Kicker | 22px | 800 | blue | uppercase, letter-spacing 0.14em, margin-bottom 20px |
| Title | 52px | 700 | blue | line-height 1.08, max-width 1180px |
| Subtitle | 28px | 500 | grey | line-height 1.4, margin-top 18px |
| Card title | 25px | 700 | ink | margin-bottom 16px |
| Bullet list | 22px | 400 | ink | line-height 1.4, list item gap 8px |

## Cards and grid (six-source slide)

- Grid: 3 columns, 24px gap. Six cards fill two rows.
- Card: white fill, 1px `--border` (#DADDE3), 12px radius, 34px padding.
- One uniform neutral border. No colored tiles, no accent stripes, no tinted fills.
- Icon: 44x44px, `--ink` color, sits above the card title.

## Icons

- Inline SVG symbols in the `<defs>` block at the top of the body.
- Global style: `fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round;`.
- New symbols need paths only, no per-symbol stroke attributes, so they inherit the global style.
- Reference with `<svg class="sl6-card-icon"><use href="#icon-name"></use></svg>`.

## Stage

- Fixed 1920x1080 canvas, scaled uniformly to fit the window. Content does not reflow for smaller screens.
- Stage background `#101218`. Slide background `#FFFFFF`.
- `--radius: 10px`, `--ease: cubic-bezier(0.22, 1, 0.36, 1)`.

## Bans

- No em dashes or en dashes anywhere. A plain hyphen is fine.
- No emojis. Inline SVG only.
- Sentence case headings.
- Plain, simple language for a Bangladeshi audience whose first language is not English. Flat teacher voice, no drama or hooks. Slide 16 is the reference for tone.
