/**
 * Design tokens (design/tokens.json) to CSS for Tailwind, and the contrast
 * check used by the tests. No Node APIs here, so tests and the build script
 * can both import it.
 */

export const colorRoles = ['primary', 'accent', 'neutral', 'success', 'warning', 'danger'] as const
export type ColorRole = (typeof colorRoles)[number]
export const shades = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const

interface TextStep {
  size: string
  lineHeight: number
  lineHeightMyanmar: number
}

export interface DesignTokens {
  color: Record<ColorRole, Record<string, string>> & { white: string; black: string }
  font: { sans: string; myanmar: string; mono: string }
  text: Record<string, TextStep>
  lineHeight: { body: number; bodyMyanmar: number }
  spacing: { unit: string }
  radius: Record<string, string>
  contrast: { text: number; largeText: number }
}

/** Keys starting with `$` are documentation. */
const entries = <T>(record: Record<string, T>) => Object.entries(record).filter(([key]) => !key.startsWith('$'))

export function renderCss(tokens: DesignTokens): string {
  const lines: string[] = [
    '/*',
    ' * Generated from design/tokens.json by `npm run tokens`. Do not edit:',
    ' * change the JSON and run the script again.',
    ' */',
    '',
    // `static`: every token is a CSS variable, even if no utility uses it yet,
    // so plain CSS and school branding can rely on them.
    '@theme static {',
    '  /* Only token colours exist: the default Tailwind palette is switched off. */',
    '  --color-*: initial;',
    `  --color-white: ${tokens.color.white};`,
    `  --color-black: ${tokens.color.black};`,
  ]
  for (const role of colorRoles) {
    for (const shade of shades) {
      lines.push(`  --color-${role}-${shade}: ${tokens.color[role][shade]};`)
    }
  }
  lines.push('', `  --font-sans: ${tokens.font.sans};`, `  --font-mono: ${tokens.font.mono};`, `  --font-myanmar: ${tokens.font.myanmar};`, '')
  for (const [name, step] of entries(tokens.text)) {
    lines.push(`  --text-${name}: ${step.size};`, `  --text-${name}--line-height: ${step.lineHeight};`)
  }
  lines.push('', `  --spacing: ${tokens.spacing.unit};`, '')
  for (const [name, value] of entries(tokens.radius)) {
    lines.push(`  --radius-${name}: ${value};`)
  }
  lines.push(
    '}',
    '',
    '/*',
    ' * Myanmar (Burmese) text (planning report v1.1, section 7). `lang` is set on',
    ' * <html> by I18nProvider, and on any element showing the other language',
    ' * (for example the language switch buttons).',
    ' */',
    ':lang(my) {',
    '  font-family: var(--font-myanmar);',
    '}',
    '',
    '/* .myanmar-page: a sample of a Myanmar page inside another page (branding preview). */',
    'html:lang(my),',
    '.myanmar-page {',
    `  line-height: ${tokens.lineHeight.bodyMyanmar};`,
  )
  for (const [name, step] of entries(tokens.text)) {
    lines.push(`  --text-${name}--line-height: ${step.lineHeightMyanmar};`)
  }
  lines.push('}', '')
  return lines.join('\n')
}

/** WCAG 2.2 relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.2 contrast ratio between two #rrggbb colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** `primary-700`, `white` → hex. Undefined for names that are not tokens. */
export function tokenColor(tokens: DesignTokens, name: string): string | undefined {
  if (name === 'white' || name === 'black') return tokens.color[name]
  const match = /^([a-z]+)-(\d+)$/.exec(name)
  if (!match || !(colorRoles as readonly string[]).includes(match[1])) return undefined
  return tokens.color[match[1] as ColorRole][match[2]]
}
