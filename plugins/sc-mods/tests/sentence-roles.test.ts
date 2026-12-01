import { expect, test } from 'claude-code/testing'
import { sentenceRoles, type SentenceSpan } from '../hooks/sentence-roles'

const PARAGRAPHS = [
  'Wait, RichToolsBody.render calls comp.setExpanded(true) which permanently mutates the shared component state and causes a regression when switching back to compact mode. Instead of mutating it in place, we should save prevExpanded before rendering and restore it immediately afterward.',
  'Actually, normalizeConfig ignores root.files when slots has no dock entry, so regular-mode overlay never reopens after /split-save. Because explicit slots overwrite the legacy flags, we should preserve root.files only if the dock slot is null.',
  'However, calling a large reasoning model on every streaming delta would take hundreds of milliseconds and burn tokens for no visual gain. A better pattern is a zero-latency local salience pass in src/foo/bar.ts plus an async fast-AI refiner on completed lines.',
  '**Layout Refactor**: First, promote tools into named slots so topLeft and topRight never conflict. Next, validate `bandHeight` and `toolsWidthPct` in ui-panels-config.ts; Note: otherwise a malformed JSON file breaks startup.',
]

const wordCount = (text: string) => (text.trim() === '' ? 0 : text.trim().split(/\s+/).length)
const density = (line: string, spans: SentenceSpan[]) => spans.filter(s => s.role !== 'plain').reduce((sum, s) => sum + wordCount(s.text), 0) / wordCount(line)
const has = (spans: SentenceSpan[], role: string, text: string) => spans.some(s => s.role === role && s.text === text)

test('sentenceRoles gives the line back, joins neighbours of one role, and colours between 5% and 35% of the words', () => {
  for (const line of PARAGRAPHS) {
    const spans = sentenceRoles(line)
    expect(spans.map(s => s.text).join('')).toBe(line)
    for (let i = 1; i < spans.length; i++) expect(spans[i]?.role).not.toBe(spans[i - 1]?.role)
    expect(density(line, spans)).toBeLessThanOrEqual(0.35)
    expect(density(line, spans)).toBeGreaterThan(0.05)
  }
})

test('sentenceRoles keeps code names, paths, headings, turning words and failure phrases whole', () => {
  const [p1, p2, p3, p4] = PARAGRAPHS.map(sentenceRoles) as [SentenceSpan[], SentenceSpan[], SentenceSpan[], SentenceSpan[]]
  expect(has(p1, 'symbol', 'RichToolsBody.render')).toBe(true)
  expect(has(p1, 'symbol', 'comp.setExpanded(true)')).toBe(true)
  expect(has(p1, 'pivot', 'Wait')).toBe(true)
  expect(has(p1, 'pivot', 'Instead of')).toBe(true)
  expect(has(p1, 'risk', 'permanently mutates')).toBe(true)
  expect(has(p2, 'symbol', 'root.files')).toBe(true)
  expect(has(p2, 'command', '/split-save')).toBe(true)
  expect(has(p2, 'pivot', 'only if')).toBe(true)
  expect(has(p3, 'path', 'src/foo/bar.ts')).toBe(true)
  expect(has(p3, 'pivot', 'A better pattern')).toBe(true)
  expect(has(p3, 'risk', 'hundreds of milliseconds')).toBe(true)
  expect(has(p4, 'heading', '**Layout Refactor**')).toBe(true)
  expect(has(p4, 'symbol', '`bandHeight`')).toBe(true)
  expect(has(p4, 'path', 'ui-panels-config.ts')).toBe(true)
  expect(has(p4, 'pivot', 'First,')).toBe(true)
  expect(has(p4, 'pivot', 'Note:')).toBe(true)
})

test('sentenceRoles finds commands, paths and numbers', () => {
  const line = 'Running tsc and rg across ~/.pi/agent/ui-panels.json and package.json completed in 2.3ms with 35/35 passing at 32% budget in the test suite.'
  const spans = sentenceRoles(line)
  expect(spans.map(s => s.text).join('')).toBe(line)
  for (const [role, text] of [['command', 'tsc'], ['command', 'rg'], ['path', '~/.pi/agent/ui-panels.json'], ['path', 'package.json'], ['metric', '2.3ms'], ['metric', '35/35'], ['metric', '32%']]) {
    expect(has(spans, role as string, text as string)).toBe(true)
  }
  const counts = sentenceRoles('The profile trace recorded 115,497ms across 12 languages with 4 collapsed entries and 65 expanded entries right before the 5000ms timeout fired on the background worker thread.')
  for (const text of ['115,497ms', '12 languages', '4 collapsed', '65 expanded', '5000ms']) expect(has(counts, 'metric', text)).toBe(true)
  expect(has(counts, 'risk', 'timeout')).toBe(true)
})

test('sentenceRoles finds tool names, slash commands and doubt words', () => {
  const tools = sentenceRoles('We can delegate the background task through Agent or ask_user and SendMessage, or invoke /split-preset while inspecting bash logs.')
  for (const text of ['Agent', 'ask_user', 'SendMessage', '/split-preset', 'bash']) expect(has(tools, 'command', text)).toBe(true)
  const doubt = sentenceRoles('Maybe this is a caching artifact, so it remains unclear if we should keep the older fallback path around.')
  for (const text of ['Maybe', 'unclear', 'if we']) expect(has(doubt, 'question', text)).toBe(true)
})

test('sentenceRoles finds action phrases and key terms', () => {
  const spans = sentenceRoles('**Cache Strategy**: We should debounce updates in the pipeline while maintaining zero-latency throughput so every panel stays responsive during streaming.')
  expect(has(spans, 'heading', '**Cache Strategy**')).toBe(true)
  for (const role of ['action', 'focus', 'plain']) expect(spans.some(s => s.role === role)).toBe(true)
})

test('sentenceRoles colours a typical shell description', () => {
  const spans = sentenceRoles('Find and delete all .tmp files recursively')
  expect(spans.map(s => s.text).join('')).toBe('Find and delete all .tmp files recursively')
  expect(spans.some(s => s.role === 'action')).toBe(true)
})

test('sentenceRoles keeps an ANSI line plain, gives nothing for an empty line, and stays fast on slash-heavy input', () => {
  const ansi = '\x1b[31mError:\x1b[0m comp.setExpanded(true) failed'
  expect(sentenceRoles(ansi)).toEqual([{ role: 'plain', text: ansi }])
  expect(sentenceRoles('')).toEqual([])
  const input = 'a/'.repeat(2500) + '!'
  const t0 = performance.now()
  expect(sentenceRoles(input).map(s => s.text).join('')).toBe(input)
  expect(performance.now() - t0).toBeLessThan(100)
})
