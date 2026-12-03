import { expect, test } from 'claude-code/testing'
import { candidatePaths, fileHref, linkFilePaths, parseFileHref } from '../hooks/file-links'

const FILES = new Set(['/repo/src/a.ts', '/home/me/notes.md', '/abs/path.ts', '/repo/My Docs/a b#c?.md', '/repo/README.md'])
const conditions = { cwd: '/repo', home: '/home/me', isTextFile: (path: string) => FILES.has(path) }
const link = (text: string) => linkFilePaths(text, conditions)

test('a bare absolute path becomes a file link', () => {
  expect(link('See /abs/path.ts for it.')).toEqual({
    text: 'See [/abs/path.ts](file:///abs/path.ts) for it.',
    hrefs: ['file:///abs/path.ts'],
  })
})

test('a path in a code span keeps its backticks in the label', () => {
  expect(link('Open `src/a.ts:12` now').text).toBe('Open [`src/a.ts:12`](file:///repo/src/a.ts#L12) now')
})

test('a ~/ path resolves under home', () => {
  expect(link('~/notes.md').text).toBe('[~/notes.md](file:///home/me/notes.md)')
})

test('relative paths resolve under the working directory', () => {
  expect(link('src/a.ts and ./src/../README.md').hrefs).toEqual(['file:///repo/src/a.ts', 'file:///repo/README.md'])
  expect(link('README.md.').text).toBe('[README.md](file:///repo/README.md).')
})

test('a line and a column keep the line in the href', () => {
  expect(link('/abs/path.ts:74').text).toBe('[/abs/path.ts:74](file:///abs/path.ts#L74)')
  expect(link('/abs/path.ts:74:3').text).toBe('[/abs/path.ts:74:3](file:///abs/path.ts#L74)')
})

test('a fenced block is left as written', () => {
  const text = 'Before\n```ts\n/abs/path.ts\n```\nAfter'
  expect(link(text)).toEqual({ text, hrefs: [] })
})

test('a URL is not a file link', () => {
  const text = 'Read https://host/abs/path.ts and <https://host/src/a.ts>'
  expect(link(text)).toEqual({ text, hrefs: [] })
})

test('an existing link is left as written; a file: one is pressable', () => {
  expect(link('[label](https://x/src/a.ts)')).toEqual({ text: '[label](https://x/src/a.ts)', hrefs: [] })
  expect(link('[src/a.ts](file:///repo/src/a.ts)')).toEqual({
    text: '[src/a.ts](file:///repo/src/a.ts)',
    hrefs: ['file:///repo/src/a.ts'],
  })
})

test('a path the predicate does not confirm is left as written', () => {
  expect(link('/abs/missing.ts and word and v1.2')).toEqual({ text: '/abs/missing.ts and word and v1.2', hrefs: [] })
})

test('a path with a space, # and ? is percent-encoded and decodes back', () => {
  const { text, hrefs } = link('`My Docs/a b#c?.md:5`')
  expect(text).toBe('[`My Docs/a b#c?.md:5`](file:///repo/My%20Docs/a%20b%23c%3F.md#L5)')
  expect(parseFileHref(hrefs[0] ?? '')).toEqual({ path: '/repo/My Docs/a b#c?.md', line: '5' })
})

test('hrefs round-trip without a line', () => {
  expect(parseFileHref(fileHref('/abs/path.ts'))).toEqual({ path: '/abs/path.ts' })
  expect(parseFileHref('https://host/x')).toBeUndefined()
})

test('candidates are the paths to check', () => {
  expect(candidatePaths('src/a.ts, `~/x.md` and https://h/y.ts', '/repo', '/home/me')).toEqual([
    '/repo/src/a.ts',
    '/home/me/x.md',
  ])
})
