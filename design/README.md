# CareBridge design tokens

[tokens.json](tokens.json) is the single source of colour, type, spacing and radius for every CareBridge client (planning report v1.1, section 6): the React web panels and the Flutter family app. Values are plain hex and rem so any platform can read them. Keys starting with `$` are documentation.

## Colour roles

| Role | Base | Use |
| --- | --- | --- |
| `primary` | teal | Actions, links, selected states, the app name |
| `accent` | calm blue | Secondary emphasis and information |
| `neutral` | slate | Text, borders, surfaces |
| `success` | green | Completed and published states |
| `warning` | amber | Needs attention, conflicts, locked records |
| `danger` | red | Errors, absence, destructive actions |

Each role is a scale from `50` (lightest) to `950` (darkest), plus `white` and `black`. Screens use roles, never raw colours, so school branding can replace the values in a role without touching any screen. A school can change `primary` and `accent` only (Administration > Settings > Branding): it picks shade `700` and the API makes the other shades. When you change the default `primary` or `accent`, change `backend/config/branding.php` too.

## Dark mode

Screens use the same colour names in light and dark; the `dark` part of `tokens.json` gives them other values. Each role swaps its light and dark shades (`primary-700` shows the value of `primary-300`), which also works for a school's own colours. `neutral`, `white` and `black` have their own dark values, so `white` means "card, or text on a button", not the colour white.

## Readable text

Text must reach WCAG AA contrast (4.5:1) on its background. On white and `neutral-50` surfaces that means `neutral-500` or darker, `warning-700` or darker, and white text only on `700` or darker fills. The web test `designTokens.test.ts` checks every text and background pair it can find in the panels, in light and dark. `BrandingTest` in the backend checks the shades made from a school's colour.

## Typography

- `font.sans` for Latin text, `font.myanmar` for Myanmar: a Unicode font with correct shaping (Noto Sans Myanmar, Myanmar Text, Myanmar Sangam MN, Padauk). Zawgyi is not supported.
- Each `text` step has a size, a line height, and a taller Myanmar line height, because Myanmar stacks vowel signs above and below the line.

## Changing a token

1. Edit `tokens.json`.
2. Web: run `npm run tokens` in `web/` to regenerate `web/src/styles/tokens.css`, then `npm test` (contrast and sync checks).
3. Mobile: run `node --experimental-strip-types mobile/tool/generate.mjs` to regenerate `mobile/lib/generated`.

## Logo

`web/public/logo-placeholder.svg` is a clearly marked **placeholder** until an approved CareBridge logo replaces it. A school can upload its own logo in its branding.
