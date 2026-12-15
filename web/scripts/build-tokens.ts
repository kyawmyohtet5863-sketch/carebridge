/**
 * Writes src/styles/tokens.css from design/tokens.json.
 * Run with `npm run tokens` after changing the tokens.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { renderCss, type DesignTokens } from './tokens.ts'

const source = new URL('../../design/tokens.json', import.meta.url)
const target = new URL('../src/styles/tokens.css', import.meta.url)

const tokens = JSON.parse(readFileSync(source, 'utf8')) as DesignTokens
writeFileSync(target, renderCss(tokens))
console.log('Wrote src/styles/tokens.css')
