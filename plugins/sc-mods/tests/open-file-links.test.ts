import type { On, RenderElement } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, test } from 'claude-code/testing'
import { captureTexts, failed, ok, recordToasts } from './support'

const KEY = 'file-links:reply-1'
const REPLY = 'Look at `src/a.ts:12` and /repo/b.md, and https://example.com/x.'
const DISK = new Map([
  ['/repo/src/a.ts', 'const a = 1\n'],
  ['/repo/b.md', '# B\n'],
  ['/repo/image.png', 'PNG\0data'],
])

type Machine = { env?: Record<string, string>; tmux?: (argv: readonly string[]) => ReturnType<typeof ok> }

/** Stands for the machine: environment, working directory, disk, and tmux. Returns each command run. */
function machine(on: On, { env = { TMUX_PANE: '%3', HOME: '/home/me' }, tmux }: Machine = {}): string[][] {
  const runs: string[][] = []
  on('env.get', async (_$, e) => ({ value: env[e.name] }))
  on('session.cwd', async () => ({ value: '/repo' }))
  on('fs.stat', async (_$, e) => {
    const text = DISK.get(e.path)
    return text === undefined ? { deny: 'ENOENT' } : { value: { kind: 'file', size: text.length, mtimeMs: 0, isLink: false } }
  })
  on('fs.read', async (_$, e) => {
    const text = DISK.get(e.path)
    return text === undefined ? { deny: 'ENOENT' } : { value: { base64: btoa(text) } }
  })
  on('process.run', async (_$, e) => {
    runs.push([...e.argv])
    if (tmux) return { value: tmux(e.argv) }
    return { value: e.argv[1] === 'display-message' ? ok('@7\n') : ok('') }
  })
  return runs
}

const mountReply = ($: Engine, text: string, extra: { surface?: 'terminal' | 'desktop'; isSummary?: true; isFirstOfReply?: boolean } = {}) =>
  $.ui.mount({
    plugin: 'sc-mods',
    surface: extra.surface ?? 'terminal',
    component: 'AssistantMessage',
    requestId: 'reply-1',
    viewport: { columns: 104, rows: 40 },
    props: { text, isFirstOfReply: extra.isFirstOfReply ?? true, ...(extra.isSummary ? { isSummary: true } : {}) },
  })

test('a reply with a file path draws a Markdown whose file links alone are pressable', async ($, on) => {
  machine(on)
  const reply = await mountReply($, REPLY)
  const markdown = await reply.find({ key: KEY })
  expect(markdown?.props).toMatchObject({
    text: 'Look at [`src/a.ts:12`](file:///repo/src/a.ts#L12) and [/repo/b.md](file:///repo/b.md), and https://example.com/x.',
    pressableLinks: ['file:///repo/src/a.ts#L12', 'file:///repo/b.md'],
  })
  expect((await reply.findAll({ type: 'Text' })).map(text => text.text)).toContain('⏺ ')
})

test('a later block of a reply is indented by two spaces', async ($, on) => {
  machine(on)
  const reply = await mountReply($, REPLY, { isFirstOfReply: false })
  expect((await reply.findAll({ type: 'Text' })).map(text => text.text)).toContain('  ')
})

const passesThrough = async (reply: Awaited<ReturnType<typeof mountReply>>) => expect(await reply.find({ key: KEY })).toBeUndefined()

test('off the terminal the reply is drawn as before', async ($, on) => {
  machine(on)
  await passesThrough(await mountReply($, REPLY, { surface: 'desktop' }))
})

test('outside tmux the reply is drawn as before', async ($, on) => {
  machine(on, { env: { HOME: '/home/me' } })
  await passesThrough(await mountReply($, REPLY))
})

test('a summary is drawn as before', async ($, on) => {
  machine(on)
  await passesThrough(await mountReply($, REPLY, { isSummary: true }))
})

test('a reply with no text file path is drawn as before', async ($, on) => {
  machine(on)
  await passesThrough(await mountReply($, 'See /repo/missing.ts and /repo/image.png.'))
})

test('a tree a hook beneath drew is kept', async ($, on) => {
  machine(on)
  const texts = captureTexts(on)
  const reply = await mountReply($, REPLY)
  await passesThrough(reply)
  expect(texts).toContain(REPLY)
})

test('a plain Markdown block in a tree a hook beneath drew has its paths linked', async ($, on) => {
  machine(on)
  on('ui.render', { component: 'AssistantMessage' }, async (_$, e) =>
    ({
      type: 'Box',
      props: {},
      children: [
        { type: 'Text', props: {}, children: ['stretch'] },
        { type: 'Markdown', props: { text: e.props.text } },
        { type: 'Markdown', props: { text: 'No paths here.' } },
      ],
    }) as unknown as RenderElement,
  )
  const reply = await mountReply($, REPLY)
  const markdowns = await reply.findAll({ type: 'Markdown' })
  expect(markdowns.map(markdown => markdown.props)).toMatchObject([
    {
      text: 'Look at [`src/a.ts:12`](file:///repo/src/a.ts#L12) and [/repo/b.md](file:///repo/b.md), and https://example.com/x.',
      pressableLinks: ['file:///repo/src/a.ts#L12', 'file:///repo/b.md'],
    },
    { text: 'No paths here.' },
  ])
  expect((await reply.findAll({ type: 'Text' })).map(text => text.text)).toContain('stretch')
})

test('a press opens the file at its line in a new tmux window', async ($, on) => {
  const runs = machine(on, { env: { TMUX_PANE: '%3', HOME: '/home/me', EDITOR: 'vim -p' } })
  const reply = await mountReply($, REPLY)
  await reply.press({ key: KEY, link: { href: 'file:///repo/src/a.ts#L12' } })
  expect(runs).toEqual([
    ['tmux', 'display-message', '-p', '-t', '%3', '#{window_id}'],
    ['tmux', 'new-window', '-a', '-t', '@7', '-c', '/repo/src', 'sh', '-c', 'exec vim -p "+$2" "$1"', 'sh', '/repo/src/a.ts', '12'],
  ])
})

test('a press on a path without a line opens the file in nvim by default', async ($, on) => {
  const runs = machine(on)
  const reply = await mountReply($, REPLY)
  await reply.press({ key: KEY, link: { href: 'file:///repo/b.md' } })
  expect(runs[1]).toEqual(['tmux', 'new-window', '-a', '-t', '@7', '-c', '/repo', 'sh', '-c', 'exec nvim "$1"', 'sh', '/repo/b.md'])
})

test('a tmux failure shows a toast with the reason', async ($, on) => {
  machine(on, { tmux: argv => (argv[1] === 'display-message' ? ok('@7\n') : failed('create window failed: index in use')) })
  const toasts = recordToasts(on)
  const reply = await mountReply($, REPLY)
  await reply.press({ key: KEY, link: { href: 'file:///repo/b.md' } })
  expect(toasts).toEqual(['Could not open /repo/b.md: tmux said "create window failed: index in use"'])
})
