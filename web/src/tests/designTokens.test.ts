/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio, type DesignTokens, renderCss, tokenColor } from '../../scripts/tokens'

const webRoot = join(__dirname, '..', '..')
const tokens = JSON.parse(readFileSync(join(webRoot, '..', 'design', 'tokens.json'), 'utf8')) as DesignTokens

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'tests' ? [] : sourceFiles(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

const sources = sourceFiles(join(webRoot, 'src')).map((path) => ({
  path: path.slice(webRoot.length + 1),
  text: readFileSync(path, 'utf8'),
}))

/** Colour utilities: `hover:bg-primary-700`, `text-white`, `bg-warning-50/60`. */
const colorClass =
  /(?<![\w-])((?:[\w-]+:)*)(bg|text|border(?:-[trblxy])?|ring(?:-offset)?|divide|outline|placeholder|decoration|fill|stroke|from|to|via)-([a-z]+(?:-\d+)?)(?:\/\d+)?(?![\w-])/g

/** Tailwind utilities that share a prefix with colour ones but are not colours. */
const notColors = new Set([
  'text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl', 'text-left', 'text-right',
  'text-center', 'text-wrap', 'text-nowrap', 'border-collapse', 'border-separate', 'outline-none', 'outline-hidden',
  'bg-transparent', 'text-transparent', 'border-transparent', 'bg-current', 'text-current', 'border-current',
  'ring-inset', 'border-dashed', 'border-dotted', 'border-solid', 'border-none', 'border-b', 'border-t', 'border-l',
  'border-r', 'border-x', 'border-y', 'border-2', 'divide-y', 'divide-x', 'ring-1', 'ring-2', 'outline-2',
  'outline-offset-2', 'ring-offset-2', 'decoration-2', 'text-ellipsis', 'text-clip', 'bg-clip-text', 'text-balance',
  'text-pretty', 'to-transparent', 'from-transparent',
])

describe('design tokens', () => {
  it('src/styles/tokens.css is generated from design/tokens.json (run `npm run tokens`)', () => {
    const css = readFileSync(join(webRoot, 'src', 'styles', 'tokens.css'), 'utf8').replace(/\r\n/g, '\n')
    expect(css).toBe(renderCss(tokens))
  })

  it('every colour class names a token', () => {
    const unknown: string[] = []
    for (const { path, text } of sources) {
      for (const match of text.matchAll(colorClass)) {
        const utility = `${match[2]}-${match[3]}`
        // Widths such as `border-2` and `border-l-2` are not colours.
        if (notColors.has(utility) || /^([trblxy]-)?\d+$/.test(match[3])) continue
        if (!tokenColor(tokens, match[3])) unknown.push(`${path}: ${match[0]}`)
      }
    }
    expect(unknown).toEqual([])
  })

  it.each(['light', 'dark'] as const)('text is readable on its background in %s mode (WCAG AA)', (theme) => {
    const color = (name: string) => tokenColor(tokens, name, theme)
    const pageSurfaces = [color('white')!, color('neutral-50')!]
    const failures: string[] = []

    for (const { path, text } of sources) {
      // Each string is one element's classes (or one entry of a variant table).
      // Template literals lose their `${...}` parts: those are strings of their own.
      const strings = [
        ...[...text.matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)].map((m) => m[1] ?? m[2]),
        ...[...text.matchAll(/`([^`]*)`/g)].map((m) => m[1].replace(/\$\{[^}]*\}/g, ' ')),
      ]
      for (const literal of strings) {
        const byVariant = new Map<string, { text?: string; bg?: string }>()
        for (const match of literal.matchAll(colorClass)) {
          const [, variant, kind, name] = match
          const hex = color(name)
          if (!hex || (kind !== 'text' && kind !== 'bg')) continue
          // Disabled controls are exempt from contrast requirements.
          if (variant.includes('disabled:')) continue
          const entry = byVariant.get(variant) ?? {}
          entry[kind] = name
          byVariant.set(variant, entry)
        }

        for (const [variant, { text: fg }] of byVariant) {
          if (!fg) continue
          const bg = byVariant.get(variant)?.bg ?? byVariant.get('')?.bg
          const backgrounds = bg ? [color(bg)!] : pageSurfaces
          for (const background of backgrounds) {
            const ratio = contrastRatio(color(fg)!, background)
            if (ratio < tokens.contrast.text) {
              failures.push(`${path}: ${variant}text-${fg} on ${bg ?? background} is ${ratio.toFixed(2)}:1`)
            }
          }
        }
      }
    }
    expect(failures).toEqual([])
  })

  it('computes WCAG contrast ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1)
    expect(contrastRatio('#64748b', '#ffffff')).toBeCloseTo(4.76, 1)
  })
})
