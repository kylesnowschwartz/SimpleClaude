import type { On, PromptOrigin, RenderElement, ToolCallResult } from 'claude-code'
import type { Engine, MockClock } from 'claude-code/testing'
import { expect, mock, test } from 'claude-code/testing'
import type { HeldCall } from '../types'
import {
  callsInScope,
  cardText,
  drawerLayout,
  durationText,
  earlierCallsText,
  endingOf,
  isHeld,
  keptOutput,
  MAX_HELD_CALLS,
  MAX_KEPT_LINES,
  NEW_VIEW,
  prunedView,
  toggleOpened,
  callRows,
  rowCount,
  rowsInView,
  callWindow,
  blocksInView,
  rowsBelowText,
  LEAST_ROWS_BELOW,
  scrolledTop,
  arrowsCells,
  NO_COMMANDS_TEXT,
  listedTurn,
  FRAME_ROWS,
  drawerRoom,
  otherRowsOf,
  scopeText,
  backgroundNoteText,
  restoredCalls,
  cardParts,
  outputBlocks,
  wrapCells,
  elapsedCells,
  TOOL_ICON,
  copyText,
  runningText,
  barTexts,
  NO_ROOM_NOTE,
  startedCall,
  summaryText,
  switched,
  withCall,
} from '../hooks/tool-drawer'
import { turnRuleText } from '../hooks/turn-rule'
import { rowsOf } from '../hooks/band-rows'
import { cells } from '../hooks/drawer-text'
import { ARROWS_COLUMN } from '../hooks/prompt-jump'
import { recordToasts } from './support'

const BAND = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 40,
  bodyColumns: 60,
  scroll: { offset: 0, bodyRows: 40 },
  view: {},
}

const COMPOSER: PromptOrigin = { kind: 'composer' }
const ENGINE = { type: 'Text', text: 'engine' }
/** The drawer's framed block in a drawn band. */
function frameIn(tree: unknown): unknown {
  if (tree === null || typeof tree !== 'object') return undefined
  const element = tree as { props?: Record<string, unknown>; children?: unknown[] }
  if (element.props?.borderStyle === 'round') return element
  for (const child of element.children ?? []) {
    const found = frameIn(child)
    if (found !== undefined) return found
  }
  return undefined
}

// --- The session beneath the plugin ---------------------------------------

/**
 * How a running Bash call ends: it prints, errs with `error`, is refused by
 * the tool with `deny`, or rejects with `throws`.
 */
type Ending = { stdout?: string; stderr?: string; error?: string; deny?: string; throws?: string; backgroundTaskId?: string }
type Pending = { finish: (answer: Ending) => Promise<void> }

/**
 * Stands for the engine: each component drawn as a Text `engine`, the clock,
 * and Bash calls that run until the test finishes them.
 */
function session(on: On): { clock: MockClock; calls: Map<string, Pending>; store: Map<string, unknown>; declines: Set<string> } {
  on('ui.render', async () => ({ type: 'Text', props: {}, children: ['engine'] }) as unknown as RenderElement)
  on('session.start', async (_$, e) => ({ cwd: e.cwd }))
  on('session.end', async (_$, e) => ({ sessionId: e.sessionId }))
  on('command.register', () => ({ value: { command: 'tool-drawer' } }))
  const clock = mock.clock(on, { now: 1_000_000 })
  const store = new Map<string, unknown>()
  on('store.get', async (_$, e) => ({ value: store.get(e.key) }))
  on('store.set', async (_$, e) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  const calls = new Map<string, Pending>()
  const declines = new Set<string>()
  // An allowed call runs through `tool.run`, which holds it until the test finishes it.
  on('tool.run', (_$, e) =>
    new Promise<ToolCallResult>((resolve, reject) => {
      calls.set(e.tool_use_id, {
        finish: async ({ stdout = '', stderr = '', error, deny, throws, backgroundTaskId }) => {
          if (throws !== undefined) reject(new Error(throws))
          else if (deny !== undefined) resolve({ deny })
          else if (error !== undefined) resolve({ isError: true, result: undefined, text: error })
          else resolve({ result: { stdout, stderr, interrupted: false, ...(backgroundTaskId === undefined ? {} : { backgroundTaskId, backgroundedByUser: true }) } })
        },
      })
    }),
  )
  // A call the test declines is refused before it runs, as a declined dialog refuses it.
  on('tool.check', async (_$, e) => (e.tool_use_id !== undefined && declines.has(e.tool_use_id) ? { decision: 'deny', reason: 'declined' } : { decision: 'allow' }))
  return { clock, calls, store, declines }
}

const prompt = ($: Engine, uuid: string) =>
  $.session.append({ message: { type: 'user', role: 'user', content: [{ type: 'text', text: uuid }] }, door: 'prompt', origin: COMPOSER, uuid })

/** Starts a Bash call and lets it reach the session; resolves `{ running }`, the call under way. */
async function startCall($: Engine, world: { calls: Map<string, Pending>; clock: MockClock }, id: string, command = `echo ${id}`) {
  const running = $.tool.call({ tool: 'Bash', tool_use_id: id, command })
  await world.clock.advance(0)
  return { running }
}

async function finishCall(world: { calls: Map<string, Pending>; clock: MockClock }, { running }: { running: Promise<unknown> }, id: string, answer: Parameters<Pending['finish']>[0] = { stdout: 'ok\n' }) {
  await world.calls.get(id)?.finish(answer)
  await running
}

const mountBand = ($: Engine, props: Partial<typeof BAND> = {}) =>
  $.ui.mount({ plugin: 'sc-mods', surface: 'terminal', component: 'AbovePrompt', props: { ...BAND, ...props } })

const mountToolUse = ($: Engine, id: string, tool = 'Bash') =>
  $.ui.mount({
    plugin: 'sc-mods',
    surface: 'terminal',
    component: 'ToolUse',
    requestId: id,
    props: { tool_use_id: id, tool, input: { command: 'x' }, isRunning: false, isErrored: false, isInterrupted: false, isExpanded: true },
  })

const mountToolResult = ($: Engine, id: string) =>
  $.ui.mount({
    plugin: 'sc-mods',
    surface: 'terminal',
    component: 'ToolResult',
    requestId: id,
    props: { tool_use_id: id, tool: 'Bash', output: { stdout: 'ok', stderr: '' }, isErrored: false, isExpanded: true },
  })

const mountProgress = ($: Engine, id: string) =>
  $.ui.mount({
    plugin: 'sc-mods',
    surface: 'terminal',
    component: 'ToolProgress',
    requestId: id,
    props: { tool_use_id: id, kind: 'background_hint', hint: '(ctrl+b to run in background)' },
  })

const mountGroup = ($: Engine, ids: Array<[string, string]>) =>
  $.ui.mount({
    plugin: 'sc-mods',
    surface: 'terminal',
    component: 'ToolGroup',
    requestId: 'group',
    props: {
      calls: ids.map(([id, tool]) => ({ tool_use_id: id, tool, input: {}, isRunning: false, isErrored: false, isInterrupted: false })),
      isActive: false,
      isExpanded: true,
    },
  })

const command = ($: Engine, args: string) =>
  $.command.run({ command: 'tool-drawer', args, origin: COMPOSER, presentation: { layout: 'main', columns: 100 } } as never)

/** Whether the row draws as the engine draws it; the drawing is unmounted after. */
async function shows(mounting: Promise<{ find: (q: object) => Promise<unknown>; unmount: () => Promise<unknown> }>) {
  const ui = await mounting
  const isShown = (await ui.find(ENGINE)) !== undefined
  await ui.unmount()
  return isShown
}

const call = (fields: Partial<HeldCall> = {}): HeldCall => ({ ...startedCall('c1', 'ls -la', 'p1', 0), ...fields })

// --- Recording ------------------------------------------------------------

test('a call is kept running, then done with its output and duration', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1', 'ls')
  const band = await mountBand($)
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (1 running · bash)')
  expect(await band.find({ type: 'Text', text: '●' })).toBeDefined()

  await world.clock.advance(400)
  await finishCall(world, running, 'c1', { stdout: 'a\nb\n', stderr: 'warn\n' })
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (1 done · bash)')
  expect(await band.find({ type: 'Text', text: '●' })).toBeUndefined()
  expect((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label).toBe('▸ ✓ 󰯠  0.4s  ls')

  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.find({ type: 'Code' })).toMatchObject({ props: { source: 'ls', language: 'bash' } })
  expect(await band.find({ type: 'Text', text: 'a\nb\nwarn' })).toBeDefined()
  expect(await band.find({ type: 'Text', text: '$ ' })).toMatchObject({ props: { color: 'suggestion' } })
  expect(await band.find({ type: 'Text', text: 'ls' })).toMatchObject({ props: { color: 'suggestion' } })
})

test('a failed call leaves its card closed; a refused one is declined', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const failing = await startCall($, world, 'c1')
  await finishCall(world, failing, 'c1', { error: 'Exit code 2\nboom' })
  world.declines.add('c2')
  await (await startCall($, world, 'c2')).running
  const band = await mountBand($)
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (1 failed · 1 declined · bash)')
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^▸ ✗ 󰯠/u)
  expect(await band.find({ type: 'Text', text: /(^|\n)boom(\n|$)/ })).toBeUndefined()
  expect(await band.find({ type: 'Text', text: '✗' })).toMatchObject({ props: { color: 'error' } })
  expect(String((await band.find({ key: 'tool-drawer:card:c2' }))?.props.label)).toMatch(/^▸ ⊘ 󰯠/u)
  expect(await band.find({ type: 'Text', text: '⊘' })).toMatchObject({ props: { dimColor: true } })
  expect(await band.find({ type: 'Text', text: /declined/ })).toBeUndefined()
  await band.press({ key: 'tool-drawer:card:c2' })
  expect(await band.find({ type: 'Text', text: /declined/ })).toBeDefined()
})

test('a click opens a failed call in place of the list and shows its error, and a click on its line goes back', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1', { error: 'Exit code 2\nboom' })
  await finishCall(world, await startCall($, world, 'c2'), 'c2')
  const band = await mountBand($)
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^✕ ✗ 󰯠/u)
  expect(await band.find({ type: 'Text', text: /(^|\n)boom(\n|$)/ })).toBeDefined()
  // The list and its bar give their rows to the opened call.
  expect(await band.find({ key: 'tool-drawer:card:c2' })).toBeUndefined()
  expect(await band.find({ key: 'tool-drawer:toggle' })).toBeUndefined()
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.find({ type: 'Text', text: /(^|\n)boom(\n|$)/ })).toBeUndefined()
  expect(String((await band.find({ key: 'tool-drawer:card:c2' }))?.props.label)).toMatch(/^▸ ✓/u)
})

test('toggleOpened opens a call from its first row, or goes back to the list', () => {
  const opened = toggleOpened({ ...NEW_VIEW, top: 7 }, 'c1')
  expect(opened).toMatchObject({ opened: 'c1', top: 0 })
  expect(toggleOpened({ ...opened, top: 4 }, 'c1')).toMatchObject({ opened: '', top: 0 })
  expect(toggleOpened(opened, 'c2')).toMatchObject({ opened: 'c2', top: 0 })
})

test('a call cut short by an abort, or stopped with Esc, is interrupted', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const stopped = await startCall($, world, 'c1')
  await finishCall(world, stopped, 'c1', { error: '[Request interrupted by user for tool use]' })
  const band = await mountBand($)
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^▸ ■ 󰯠/u)
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (1 interrupted · bash)')
})

test('a row an abort ended marks its call interrupted', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const failing = await startCall($, world, 'c1')
  await finishCall(world, failing, 'c1', { error: 'Exit code 130' })
  const row = await $.ui.mount({
    plugin: 'sc-mods',
    surface: 'terminal',
    component: 'ToolUse',
    requestId: 'c1',
    props: { tool_use_id: 'c1', tool: 'Bash', input: {}, isRunning: false, isErrored: true, isInterrupted: true, isExpanded: true },
  })
  await world.clock.advance(0)
  await row.unmount()
  expect(String((await (await mountBand($)).find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^▸ ■ 󰯠/u)
})

test('a running card counts its seconds up while the call runs', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1', 'sleep 5')
  const band = await mountBand($)
  await world.clock.advance(3000)
  expect((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label).toBe('▸ … 󰯠  3s  sleep 5')
  await finishCall(world, running, 'c1')
})

// --- Hiding rows ----------------------------------------------------------

test('rows of a held call draw nothing; other calls and tools keep theirs', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1')
  expect(await shows(mountToolUse($, 'c1'))).toBe(false)
  expect(await shows(mountProgress($, 'c1'))).toBe(false)
  await finishCall(world, running, 'c1')
  expect(await shows(mountToolResult($, 'c1'))).toBe(false)

  expect(await shows(mountToolUse($, 'from-before'))).toBe(true)
  expect(await shows(mountProgress($, 'from-before'))).toBe(true)
  expect(await shows(mountToolUse($, 'c1', 'Read'))).toBe(true)
})

test('a group draws nothing only when every call in it is held', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1')
  await finishCall(world, running, 'c1')
  expect(await shows(mountGroup($, [['c1', 'Bash']]))).toBe(false)
  expect(await shows(mountGroup($, [['c1', 'Bash'], ['r1', 'Read']]))).toBe(true)
})

test('/tool-drawer off gives the rows back and hides the drawer; on takes them again', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1')
  await finishCall(world, running, 'c1')

  expect((await command($, 'off')).text).toMatch(/off/)
  expect(await shows(mountToolUse($, 'c1'))).toBe(true)
  expect(await (await mountBand($)).find({ key: 'tool-drawer:toggle' })).toBeUndefined()
  expect((await command($, '')).text).toMatch(/is off/)

  expect((await command($, 'on')).text).toMatch(/on/)
  expect(await shows(mountToolUse($, 'c1'))).toBe(false)
  expect(await (await mountBand($)).find({ key: 'tool-drawer:toggle' })).toBeDefined()
})

// --- The drawer -----------------------------------------------------------

test('with no call in scope the drawer draws nothing and the arrows stay', async ($, on) => {
  session(on)
  await prompt($, 'p1')
  const band = await mountBand($)
  expect(await band.find({ key: 'tool-drawer:toggle' })).toBeUndefined()
  expect(await band.find({ key: 'prompt-jump:previous' })).toBeDefined()
})

test('the drawer yields to a survey and stays out of an agent transcript', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1')
  expect(await (await mountBand($, { hasSurvey: true })).find({ key: 'tool-drawer:toggle' })).toBeUndefined()
  expect(await (await mountBand($, { view: { agentId: 'a1' } })).find({ key: 'tool-drawer:toggle' })).toBeUndefined()
  await finishCall(world, running, 'c1')
})

test('the drawer sits above the arrows', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1')
  const keys = (await (await mountBand($)).findAll({ type: 'Button' })).map(found => found.key)
  expect(keys.indexOf('tool-drawer:toggle')).toBeLessThan(keys.indexOf('prompt-jump:previous'))
  await finishCall(world, running, 'c1')
})

/** This plugin's part of the drawn band: the band's own row beneath it, then what this plugin draws. */
function ownPart(tree: unknown): unknown {
  const children = ((tree as { children?: unknown[] }).children ?? []) as Array<{ part?: { plugin?: string } }>
  return children.find(child => child.part?.plugin === 'sc-mods')
}

/** The Box in the tree whose children hold an element of `key`, or undefined. */
function parentOf(tree: unknown, key: string): { props?: Record<string, unknown>; children?: unknown[] } | undefined {
  if (tree === null || typeof tree !== 'object') return undefined
  const element = tree as { props?: Record<string, unknown>; children?: unknown[] }
  const children = (element.children ?? []).flat(Infinity) as Array<{ props?: Record<string, unknown> } | null>
  if (children.some(child => child?.props?.key === key)) return element
  for (const child of children) {
    const found = parentOf(child, key)
    if (found !== undefined) return found
  }
  return undefined
}

test('the closed drawer draws the arrows at the end of its bar, around the scope button, and no row of their own', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls /nonexistent'), 'c1', { error: 'Exit code 1' })
  const band = await mountBand($)
  await band.press({ key: 'tool-drawer:toggle' })
  expect(await band.find({ key: 'tool-drawer:card:c1' })).toBeUndefined()
  expect(await band.findAll({ key: 'prompt-jump:previous' })).toHaveLength(1)
  const drawn = await band.drawn()
  const arrows = parentOf(drawn, 'prompt-jump:previous')
  expect((arrows?.children ?? []).flat(Infinity).map(child => (child as { props?: { key?: string } } | null)?.props?.key)).toEqual([
    'prompt-jump:previous',
    'tool-drawer:scope',
    'prompt-jump:next',
  ])
  // The bar's row holds the toggle and the arrows: this plugin draws the engine's row and the bar, two rows, as many as with the drawer off.
  expect(parentOf(drawn, 'tool-drawer:toggle')?.children).toContain(arrows)
  expect(rowsOf(ownPart(drawn))).toBe(2)
})

test('the framed drawer draws the arrows over its bottom border, and the bar has no scope button', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  const band = await mountBand($)
  const drawn = await band.drawn()
  const frame = frameIn(drawn)
  expect(frame).toBeDefined()
  expect(await band.findAll({ key: 'prompt-jump:previous' })).toHaveLength(1)
  expect(await band.findAll({ key: 'tool-drawer:scope' })).toHaveLength(1)
  const arrows = parentOf(drawn, 'prompt-jump:previous')
  expect(arrows?.props).toMatchObject({ position: 'absolute', bottom: 0 })
  expect(parentOf(frame, 'tool-drawer:scope')).toBeUndefined()
  // The engine's row, then the frame: border, bar, card, border. The arrows take no row.
  expect(rowsOf(ownPart(drawn))).toBe(1 + rowsOf(frame))
  expect(rowsOf(frame)).toBe(4)
})

test('the arrows in the drawer jump as on their own row, and the scope button still switches to all', async ($, on) => {
  const world = session(on)
  on('ui.scroll', () => ({}))
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  await prompt($, 'p2')
  await finishCall(world, await startCall($, world, 'c2'), 'c2')
  const band = await mountBand($)
  expect((await band.find({ key: 'prompt-jump:previous' }))?.props).toMatchObject({ label: '◀', hotkey: '1' })
  expect((await band.find({ key: 'prompt-jump:next' }))?.props).toMatchObject({ label: '▶', hotkey: '2' })
  await band.press({ key: 'prompt-jump:previous' })
  await band.press({ key: 'prompt-jump:previous' })
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 1/2')
  await band.press({ key: 'prompt-jump:next' })
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 2/2')
  await band.press({ key: 'tool-drawer:scope' })
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('All')
  expect(await band.findAll({ key: 'prompt-jump:next' })).toHaveLength(1)
})

test('with the drawer off the arrows keep their own row', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  await command($, 'off')
  const band = await mountBand($)
  expect(await band.find({ key: 'tool-drawer:toggle' })).toBeUndefined()
  expect(await band.findAll({ key: 'prompt-jump:previous' })).toHaveLength(1)
  expect(rowsOf(ownPart(await band.drawn()))).toBe(2)
})

test('the bar leaves room for the arrows, so a narrow bar does not wrap', () => {
  expect(arrowsCells('Turn 3/8')).toBe(5 + 1 + 12 + 1 + 5)
  const summary = '▸ Tool Usage (2 done · 1 running · bash)'
  const width = 50
  const bar = barTexts(summary, 'npm test 12s', arrowsCells('Turn 3/8') + 1, width)
  expect(bar.running).toBeUndefined()
  expect(cells(bar.summary) + 2 + arrowsCells('Turn 3/8') + 1).toBeLessThanOrEqual(width)
})

test('listedTurn holds the latest earlier turn with commands only on the newest prompt', () => {
  const calls = [call({ id: 'a', promptId: 'p1' }), call({ id: 'b', promptId: 'p2' })]
  const prompts = ['p1', 'p2', 'p3', 'p4']
  const on4 = { promptId: 'p4', number: 4, count: 4 }
  expect(listedTurn(calls, on4, prompts)).toEqual({ promptId: 'p2', number: 2, count: 4 })
  const on3 = { promptId: 'p3', number: 3, count: 4 }
  expect(listedTurn(calls, on3, prompts)).toBe(on3)
  const on1 = { promptId: 'p1', number: 1, count: 4 }
  expect(listedTurn(calls, on1, prompts)).toBe(on1)
  expect(listedTurn([], on4, prompts)).toBe(on4)
  expect(listedTurn(calls, undefined, prompts)).toBeUndefined()
})

test('after a new prompt the drawer keeps the last turn’s commands until the new turn’s first command', async ($, on) => {
  const world = session(on)
  on('ui.scroll', () => ({}))
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  const before = await mountBand($)
  const rowsBefore = rowsOf(ownPart(await before.drawn()))
  await before.unmount()

  await prompt($, 'p2')
  const held = await mountBand($)
  expect((await held.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 2/2')
  expect((await held.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (1 done · bash · turn 1)')
  expect(await held.find({ key: 'tool-drawer:card:c1' })).toBeDefined()
  expect(rowsOf(ownPart(await held.drawn()))).toBe(rowsBefore)
  await held.unmount()

  const running = await startCall($, world, 'c2')
  const next = await mountBand($)
  expect((await next.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 2/2')
  expect(await next.find({ key: 'tool-drawer:card:c2' })).toBeDefined()
  expect(await next.find({ key: 'tool-drawer:card:c1' })).toBeUndefined()
  await finishCall(world, running, 'c2')
})

test('on the newest prompt, reached by ◀ then ▶, the held list stays; ◀ to an older empty turn shows the empty drawer', async ($, on) => {
  const world = session(on)
  on('ui.scroll', () => ({}))
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  await prompt($, 'p2')
  await prompt($, 'p3')
  const band = await mountBand($)
  const summary = '▾ Tool Usage (1 done · bash · turn 1)'
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe(summary)
  const rows = rowsOf(ownPart(await band.drawn()))
  await band.press({ key: 'prompt-jump:previous' })
  await band.press({ key: 'prompt-jump:next' })
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe(summary)
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 3/3')
  expect(await band.find({ key: 'tool-drawer:card:c1' })).toBeDefined()
  expect(rowsOf(ownPart(await band.drawn()))).toBe(rows)
  await band.press({ key: 'prompt-jump:previous' })
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (no commands · bash)')
  expect(await band.find({ type: 'Text', text: NO_COMMANDS_TEXT })).toBeDefined()
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 2/3')
})

test('a jump to a prompt with no commands keeps the drawer and the arrows where they were', async ($, on) => {
  const world = session(on)
  on('ui.scroll', () => ({}))
  await prompt($, 'p1')
  await prompt($, 'p2')
  await finishCall(world, await startCall($, world, 'c2'), 'c2')
  const band = await mountBand($)
  const arrowsBefore = parentOf(await band.drawn(), 'prompt-jump:previous')?.props
  await band.press({ key: 'prompt-jump:previous' })
  await band.press({ key: 'prompt-jump:previous' })
  const drawn = await band.drawn()
  expect(frameIn(drawn)).toBeDefined()
  expect(await band.find({ type: 'Text', text: NO_COMMANDS_TEXT })).toBeDefined()
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 1/2')
  expect(parentOf(drawn, 'prompt-jump:previous')?.props).toEqual(arrowsBefore)
  expect(rowsOf(frameIn(drawn))).toBe(4)
})

test('closed, an empty turn keeps the Tool Usage line with the arrows first', async ($, on) => {
  const world = session(on)
  on('ui.scroll', () => ({}))
  await prompt($, 'p1')
  await prompt($, 'p2')
  await finishCall(world, await startCall($, world, 'c2'), 'c2')
  const band = await mountBand($)
  await band.press({ key: 'tool-drawer:toggle' })
  const arrowsBefore = parentOf(await band.drawn(), 'prompt-jump:previous')
  await band.press({ key: 'prompt-jump:previous' })
  await band.press({ key: 'prompt-jump:previous' })
  const drawn = await band.drawn()
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▸ Tool Usage (no commands · bash)')
  const arrows = parentOf(drawn, 'prompt-jump:previous')
  expect(arrows?.props).toEqual(arrowsBefore?.props)
  const line = parentOf(drawn, 'tool-drawer:toggle')
  expect((line?.children ?? []).flat(Infinity)[0]).toBe(arrows)
})

test('with no command in any turn the arrows keep their own row, at the drawer’s column', async ($, on) => {
  session(on)
  await prompt($, 'p1')
  const band = await mountBand($)
  expect(await band.find({ key: 'tool-drawer:toggle' })).toBeUndefined()
  expect(parentOf(await band.drawn(), 'prompt-jump:previous')?.props).toMatchObject({ marginLeft: ARROWS_COLUMN })
})

test('scope follows the arrows, and the scope button switches to all turns', async ($, on) => {
  const world = session(on)
  on('ui.scroll', () => ({}))
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  await prompt($, 'p2')
  await finishCall(world, await startCall($, world, 'c2'), 'c2')

  const band = await mountBand($)
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 2/2')
  expect(await band.find({ key: 'tool-drawer:card:c1' })).toBeUndefined()
  expect(await band.find({ key: 'tool-drawer:card:c2' })).toBeDefined()

  // From the end, ◀ lands on the prompt before the newest.
  await band.press({ key: 'prompt-jump:previous' })
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('Turn 1/2')
  expect(await band.find({ key: 'tool-drawer:card:c1' })).toBeDefined()
  expect(await band.find({ key: 'tool-drawer:card:c2' })).toBeUndefined()

  await band.press({ key: 'tool-drawer:scope' })
  expect((await band.find({ key: 'tool-drawer:scope' }))?.props.label).toBe('All')
  expect(await band.find({ key: 'tool-drawer:card:c1' })).toBeDefined()
  expect(await band.find({ key: 'tool-drawer:card:c2' })).toBeDefined()
})

test('a call opens and closes on a press', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls'), 'c1')
  const band = await mountBand($)
  await band.press({ key: 'tool-drawer:card:c1' })
  expect((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label).toMatch(/^✕/)
  expect(await band.find({ key: 'tool-drawer:copy:c1' })).toBeDefined()
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.find({ key: 'tool-drawer:copy:c1' })).toBeUndefined()
})

test('the drawer opens on a new turn’s first call until the person opens or closes it by hand', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  const band = await mountBand($)
  expect(await band.find({ key: 'tool-drawer:card:c1' })).toBeDefined()

  await band.press({ key: 'tool-drawer:toggle' })
  expect(await band.find({ key: 'tool-drawer:card:c1' })).toBeUndefined()
  await prompt($, 'p2')
  await finishCall(world, await startCall($, world, 'c2'), 'c2')
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toMatch(/^▸/)
  expect(await band.find({ key: 'tool-drawer:card:c2' })).toBeUndefined()
})

test('/clear forgets the held calls and their rows come back', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  await $.session.end({ reason: 'clear', sessionId: 'session', resume: { id: 'session' } })
  expect(await shows(mountToolUse($, 'c1'))).toBe(true)
  expect(await (await mountBand($)).find({ key: 'tool-drawer:toggle' })).toBeUndefined()
})

test('/resume forgets the held calls', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1')
  await $.session.end({ reason: 'resume', sessionId: 'session', resume: { id: 'resumed' } })
  expect(await shows(mountToolUse($, 'c1'))).toBe(true)
})

// --- The turn rule --------------------------------------------------------

const mountUserRow = ($: Engine, requestId: string) =>
  $.ui.mount({
    plugin: 'sc-mods',
    surface: 'terminal',
    component: 'UserMessage',
    requestId,
    viewport: { columns: 30, rows: 40 },
    props: { text: 'hi', origin: COMPOSER, isExpanded: true },
  } as never)

test('a rule with the turn number sits above the second prompt on, not the first or other rows', async ($, on) => {
  session(on)
  await prompt($, 'p1')
  await prompt($, 'p2')
  const second = await mountUserRow($, 'p2')
  expect((await second.find({ type: 'Text', text: /Turn 2/ }))?.text).toBe(turnRuleText(2, 26))
  expect(await second.find(ENGINE)).toBeDefined()

  const first = await mountUserRow($, 'p1')
  expect(await first.find({ type: 'Text', text: /Turn/ })).toBeUndefined()
  const notice = await mountUserRow($, 'notice')
  expect(await notice.find({ type: 'Text', text: /Turn/ })).toBeUndefined()
})

test('the turn rule stays while the drawer is off', async ($, on) => {
  session(on)
  await prompt($, 'p1')
  await prompt($, 'p2')
  await command($, 'off')
  expect(await (await mountUserRow($, 'p2')).find({ type: 'Text', text: /Turn 2/ })).toBeDefined()
})

// --- Pure helpers ---------------------------------------------------------

test('turnRuleText fills the width with the label near the right end', () => {
  expect(turnRuleText(3, 20)).toBe('╌╌╌╌╌╌╌╌╌╌ Turn 3 ╌╌')
  expect(turnRuleText(3, 20)).toHaveLength(20)
  expect(turnRuleText(3, 5)).toBe('Turn 3')
})

test('keptOutput keeps the last lines and counts them all', () => {
  const text = Array.from({ length: MAX_KEPT_LINES + 5 }, (_, n) => `line ${n}`).join('\n') + '\n'
  const kept = keptOutput(text)
  expect(kept.outputLineCount).toBe(MAX_KEPT_LINES + 5)
  expect(kept.output).toHaveLength(MAX_KEPT_LINES)
  expect(kept.output[0]).toBe('line 5')
  expect(keptOutput('x'.repeat(1000)).output[0]).toHaveLength(400)
  expect(keptOutput('')).toEqual({ output: [], outputLineCount: 0 })
})

test('endingOf reads stdout then stderr, an error, or a refusal', () => {
  expect(endingOf({ result: { stdout: 'a\n', stderr: 'b\n' } } as never)).toEqual({ status: 'done', text: 'a\nb' })
  expect(endingOf({ isError: true, result: undefined, text: 'boom' })).toEqual({ status: 'error', text: 'boom' })
  expect(endingOf({ deny: 'no' }, false)).toEqual({ status: 'declined', text: 'no' })
  expect(endingOf({ isError: true, result: undefined, text: 'The user declined' }, false).status).toBe('declined')
  expect(endingOf({ isError: true, result: undefined, text: 'Exit code 1' }, true).status).toBe('error')
  expect(endingOf({ deny: 'no' }, true).status).toBe('error')
  expect(endingOf({ isError: true, result: undefined, text: 'Interrupted by user' }).status).toBe('interrupted')
  expect(endingOf({ result: { stdout: '', stderr: '', interrupted: true } } as never).status).toBe('interrupted')
})

test('withCall keeps at most MAX_HELD_CALLS, dropping the oldest', () => {
  let calls: HeldCall[] = []
  for (let n = 0; n < MAX_HELD_CALLS + 3; n += 1) calls = withCall(calls, call({ id: `c${n}` }))
  expect(calls).toHaveLength(MAX_HELD_CALLS)
  expect(calls[0]?.id).toBe('c3')
})

test('summaryText counts each status shown', () => {
  expect(summaryText([])).toBe('Tool Usage (no commands · bash)')
  expect(summaryText([call({ status: 'done' })], 3)).toBe('Tool Usage (1 done · bash · turn 3)')
  expect(summaryText([call({ status: 'done' }), call({ status: 'done' }), call({ status: 'running' })])).toBe('Tool Usage (2 done · 1 running · bash)')
  expect(summaryText([call({ status: 'error' })])).toBe('Tool Usage (1 failed · bash)')
})

test('callsInScope picks the turn’s calls or all of them', () => {
  const calls = [call({ id: 'a', promptId: 'p1' }), call({ id: 'b', promptId: 'p2' }), call({ id: 'c', promptId: '' })]
  const turn = { promptId: 'p2', number: 2, count: 2 }
  expect(callsInScope(calls, 'turn', turn).map(one => one.id)).toEqual(['b'])
  expect(callsInScope(calls, 'all', turn).map(one => one.id)).toEqual(['a', 'b', 'c'])
  expect(callsInScope(calls, 'turn', undefined)).toEqual([])
  expect(scopeText('turn', turn)).toBe('Turn 2/2')
  expect(scopeText('all', turn)).toBe('All')
})

test('durationText and cardText', () => {
  expect(durationText(400)).toBe('0.4s')
  expect(durationText(12_300)).toBe('12s')
  expect(durationText(65_000)).toBe('1m05s')
  const done = call({ status: 'done', durationMs: 400, command: 'git status\nmore' })
  expect(cardText(done, false, 0, 80)).toBe('▸ ✓ 󰯠  0.4s  git status')
  expect(cardText(done, true, 0, 8)).toBe('▾ ✓ 󰯠  …')
  expect(cardText(done, false, 0, 15)).toBe('▸ ✓ 󰯠  0.4s  g…')
})

test('a card shows its description in place of the command, and the command when it has none', () => {
  const described = call({ ...startedCall('c1', 'git status --short', 'p1', 0, '  Show working tree status\nand more  '), status: 'done', durationMs: 400 })
  expect(described.description).toBe('Show working tree status')
  expect(cardText(described, false, 0, 80)).toBe('▸ ✓ 󰯠  0.4s  Show working tree status')
  expect(cardText(described, true, 0, 80)).toBe('▾ ✓ 󰯠  0.4s  Show working tree status')
  expect(cardText(described, false, 0, 17)).toBe('▸ ✓ 󰯠  0.4s  Sho…')
  expect(callRows(described, 80).commandRows).toEqual(['git status --short'])
  expect(cardText(call({ status: 'done', durationMs: 400, description: '' }), false, 0, 80)).toBe('▸ ✓ 󰯠  0.4s  ls -la')
  expect(runningText([call({ ...described, status: 'running', startedAt: 0 })], 2_000)).toBe('Show working tree status 2s')
})

test('a live call keeps its description', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = { running: $.tool.call({ tool: 'Bash', tool_use_id: 'c1', command: 'ls', description: 'List files' }) }
  await world.clock.advance(0)
  const band = await mountBand($)
  await finishCall(world, running, 'c1')
  expect((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label).toBe('▸ ✓ 󰯠  0.0s  List files')
  await band.unmount()
})

test('callRows gives the whole command, a note of lines not kept, and every kept line', () => {
  const lines = Array.from({ length: 40 }, (_, n) => `l${n}`)
  const rows = callRows(call({ output: lines, outputLineCount: 240 }), 80)
  expect(rows.commandRows).toEqual(['ls -la'])
  expect(rows.lines).toHaveLength(40)
  expect(rows.notes).toEqual(['… 200 earlier lines not kept'])
  expect(rowCount(rows)).toBe(42)
  expect(callRows(call({ output: ['x'], outputLineCount: 1 }), 80).notes).toEqual([])
  expect(callRows(call({ output: ['x'.repeat(100)], outputLineCount: 1 }), 20).lines[0]).toHaveLength(20)
})

test('callWindow shows every row that fits, or a window with one row left for the engine’s line', () => {
  expect(callWindow(5, 8, 3)).toEqual({ top: 0, shown: 5, below: 0, lastTop: 0, isScrolled: false })
  expect(callWindow(31, 8, 0)).toEqual({ top: 0, shown: 7, below: 24, lastTop: 24, isScrolled: true })
  expect(callWindow(31, 8, 10)).toMatchObject({ top: 10, below: 14 })
  expect(callWindow(31, 8, 99)).toMatchObject({ top: 24, below: 0 })
  expect(rowsBelowText(3).split('\n')).toHaveLength(3)
  // At the end rows still stay under the frame, so the band is taller than its room and scrolls back.
  expect(rowsBelowText(0).split('\n')).toHaveLength(LEAST_ROWS_BELOW)
  expect(rowsBelowText(1).split('\n')).toHaveLength(LEAST_ROWS_BELOW)
})

test('scrolledTop moves by rows between the ends, and a move of the whole band goes to an end', () => {
  expect(scrolledTop(10, 3, 14, 110)).toBe(13)
  expect(scrolledTop(2, -5, 14, 110)).toBe(0)
  expect(scrolledTop(108, 5, 14, 110)).toBe(110)
  expect(scrolledTop(110, -14, 14, 110)).toBe(0)
  expect(scrolledTop(0, 14, 14, 110)).toBe(110)
})

test('rowsInView cuts the command, the notes and the output at the window', () => {
  const rows = { commandRows: ['a', 'b'], notes: ['n'], lines: ['1', '2', '3', '4'] }
  expect(rowsInView(rows, 0, 4)).toEqual({ commandRows: ['a', 'b'], notes: ['n'], lines: ['1'], commandFrom: 0, linesFrom: 0 })
  expect(rowsInView(rows, 1, 3)).toEqual({ commandRows: ['b'], notes: ['n'], lines: ['1'], commandFrom: 1, linesFrom: 0 })
  expect(rowsInView(rows, 5, 2)).toEqual({ commandRows: [], notes: [], lines: ['3', '4'], commandFrom: 2, linesFrom: 2 })
})

test('isHeld only while on and only for a kept call', () => {
  const calls = [call({ id: 'c1' })]
  expect(isHeld(NEW_VIEW, calls, 'c1')).toBe(true)
  expect(isHeld(NEW_VIEW, calls, 'c2')).toBe(false)
  expect(isHeld({ ...NEW_VIEW, isOn: false }, calls, 'c1')).toBe(false)
})

test('switched turns the drawer on and off and reports its state', () => {
  expect(switched(NEW_VIEW, 'off').view.isOn).toBe(false)
  expect(switched({ ...NEW_VIEW, isOn: false }, ' on ').view.isOn).toBe(true)
  expect(switched(NEW_VIEW, '').text).toMatch(/^Tool drawer is on\./)
  expect(switched(NEW_VIEW, 'maybe').text).toMatch(/Unknown option "maybe"/)
})

// --- Fitting the band -----------------------------------------------------

const layoutRows = (layout: ReturnType<typeof drawerLayout>): number =>
  1 + (layout.cards.length > 0 ? FRAME_ROWS : 0) + (layout.earlierCalls > 0 ? 1 : 0) + layout.cards.length

const longCall = (id: string, lines = 30) =>
  call({ id, output: Array.from({ length: lines }, (_, n) => `l${n}`), outputLineCount: lines })

/** The rows the drawn band takes outside the drawer's frame. */
const rowsOutsideFrame = async (band: { drawn: () => Promise<unknown> }) => {
  const drawn = await band.drawn()
  return rowsOf(drawn) - rowsOf(frameIn(drawn))
}

/** A person's wheel or keys asking the band to move `by` rows. */
const scrollBand = ($: Engine, by: number) =>
  $.ui.scroll({ component: 'AbovePrompt', requestId: 'band', offset: Math.max(0, by), by, bodyRows: 11, contentRows: 40, origin: 'person' } as never)

test('many cards in a small band show the newest under a note of the earlier ones', () => {
  const calls = Array.from({ length: 10 }, (_, n) => call({ id: `c${n}` }))
  const layout = drawerLayout(calls, 7)
  expect(layout.cards.map(one => one.id)).toEqual(['c7', 'c8', 'c9'])
  expect(layout.earlierCalls).toBe(7)
  expect(layoutRows(layout)).toBe(7)
  expect(earlierCallsText(7, 80)).toBe('… 7 earlier calls')
})

test('a roomy band lists every card; a tiny one shows the bar alone', () => {
  expect(drawerLayout([longCall('a'), longCall('b')], 60)).toMatchObject({ earlierCalls: 0, cards: [{ id: 'a' }, { id: 'b' }] })
  expect(drawerLayout([longCall('a')], 3)).toEqual({ cards: [], earlierCalls: 0 })
  expect(drawerLayout([longCall('a'), longCall('b')], 4)).toMatchObject({ earlierCalls: 0, cards: [{ id: 'b' }] })
})

test('an opened 30-line call fills a 12-row band from its command, with a blank row under the frame for each row below', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const out = Array.from({ length: 30 }, (_, n) => `line ${n}`).join('\n')
  await finishCall(world, await startCall($, world, 'c1', 'seq 30'), 'c1', { stdout: out })
  const band = await mountBand($, { maxRows: 12, scroll: { offset: 0, bodyRows: 11 } })
  const outside = await rowsOutsideFrame(band)
  await band.press({ key: 'tool-drawer:card:c1' })
  const frame = frameIn(await band.drawn())
  // The frame and the engine's `n more` line take the band's 12 rows.
  expect(rowsOf(frame)).toBe(drawerRoom(12, 0) - 1)
  expect(await band.find({ type: 'Code' })).toMatchObject({ props: { source: 'seq 30', language: 'bash' } })
  expect(await band.find({ type: 'Text', text: /^line 0\n/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /(^|\n)line 29(\n|$)/ })).toBeUndefined()
  // 31 rows, 8 in view.
  expect((await rowsOutsideFrame(band)) - outside).toBe(23)
})

test('the wheel moves an opened call’s rows under its line, and stops at its ends', async ($, on) => {
  const world = session(on)
  let engineMoves = 0
  on('ui.scroll', () => ((engineMoves += 1), {}))
  await prompt($, 'p1')
  const out = Array.from({ length: 30 }, (_, n) => `line ${n}`).join('\n')
  await finishCall(world, await startCall($, world, 'c1', 'seq 30'), 'c1', { stdout: out })
  const band = await mountBand($, { maxRows: 12, scroll: { offset: 0, bodyRows: 11 } })

  const outside = await rowsOutsideFrame(band)
  // The list is the engine's to scroll.
  await scrollBand($, 1)
  expect(engineMoves).toBe(1)

  await band.press({ key: 'tool-drawer:card:c1' })
  await scrollBand($, 5)
  expect(engineMoves).toBe(1)
  expect(await band.find({ type: 'Text', text: /^line 4\n/ })).toBeDefined()
  expect(await band.find({ type: 'Code' })).toBeUndefined()
  expect(await band.find({ type: 'Text', text: '↑ 5' })).toMatchObject({ props: { dimColor: true } })
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^✕ ✓/u)

  await scrollBand($, 400)
  expect(await band.find({ type: 'Text', text: /(^|\n)line 29$/ })).toBeDefined()
  expect((await rowsOutsideFrame(band)) - outside).toBe(LEAST_ROWS_BELOW)
  await scrollBand($, -400)
  expect(await band.find({ type: 'Code' })).toMatchObject({ props: { source: 'seq 30' } })
  expect(await band.find({ type: 'Text', text: /^↑/ })).toBeUndefined()
})

test('an opened call that fits draws no row under the frame and leaves the wheel to the engine', async ($, on) => {
  const world = session(on)
  let engineMoves = 0
  on('ui.scroll', () => ((engineMoves += 1), {}))
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls'), 'c1', { stdout: 'a\nb\n' })
  const band = await mountBand($)
  const outside = await rowsOutsideFrame(band)
  await band.press({ key: 'tool-drawer:card:c1' })
  // Frame, the call's line, the command, two output lines.
  expect(rowsOf(frameIn(await band.drawn()))).toBe(FRAME_ROWS + 4)
  expect(await rowsOutsideFrame(band)).toBe(outside)
  await scrollBand($, 1)
  expect(engineMoves).toBe(1)
})

// --- Room left by other plugins' band rows --------------------------------

const box = (props: Record<string, unknown>, ...children: unknown[]) => ({ type: 'Box', props, children })
const text = (value: string) => ({ type: 'Text', props: {}, children: [value] })
/** A framed one-line box, as an activity box draws its row: border, headline, border. */
const FRAMED_ROW = box({ flexDirection: 'row' }, box({ flexDirection: 'column', borderStyle: 'round', paddingX: 1 }, box({ flexDirection: 'row' }, text('▸'), text('Running tests'))))

test('rowsOf reads a tree’s rows', () => {
  expect(rowsOf(text('one'))).toBe(1)
  expect(rowsOf(text('one\ntwo'))).toBe(2)
  expect(rowsOf(box({ flexDirection: 'column' }, text('a'), text('b'), text('c')))).toBe(3)
  expect(rowsOf(box({}, text('a'), box({ flexDirection: 'column' }, text('b'), text('c'))))).toBe(2)
  expect(rowsOf(FRAMED_ROW)).toBe(3)
  expect(rowsOf(box({ flexDirection: 'column', paddingY: 1, gap: 1 }, text('a'), text('b')))).toBe(5)
  expect(rowsOf(box({ display: 'none' }, text('a')))).toBe(0)
  expect(rowsOf(box({ flexDirection: 'column' }, text('a'), box({ position: 'absolute', bottom: 0 }, text('b'))))).toBe(1)
  expect(rowsOf(box({}))).toBe(0)
  expect(rowsOf({ type: 'Button', props: { label: 'x' } })).toBe(1)
  expect(rowsOf({ type: 'engine', ref: 1 })).toBe(1)
})

test('otherRowsOf counts only the other plugins’ rows', () => {
  const rows = [
    { plugin: 'activity', tree: FRAMED_ROW },
    { plugin: 'sc-mods', tree: box({ flexDirection: 'column' }, text('a'), text('b')) },
    { plugin: 'clock', tree: text('12:00') },
  ]
  expect(otherRowsOf(rows, 'sc-mods')).toBe(4)
  expect(drawerRoom(12, 4)).toBe(12 - 4)
})

test('with another plugin’s 3-row row in the band, the drawer and the arrows fit in maxRows', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const out = Array.from({ length: 30 }, (_, n) => `line ${n}`).join('\n')
  await finishCall(world, await startCall($, world, 'c1', 'seq 30'), 'c1', { stdout: out })
  const list = await $.ui.mount({
    plugin: 'sc-mods',
    surface: 'terminal',
    component: 'AbovePromptList',
    props: { ...BAND, maxRows: 12, rows: [{ plugin: 'activity', tree: FRAMED_ROW }] },
  } as never)
  await world.clock.advance(0)
  await list.unmount()

  const band = await mountBand($, { maxRows: 12, scroll: { offset: 0, bodyRows: 11 } })
  await band.press({ key: 'tool-drawer:card:c1' })
  const frame = frameIn(await band.drawn())
  expect(rowsOf(frame)).toBeGreaterThan(FRAME_ROWS)
  // The other plugin's 3 rows, the frame, and the engine's `n more` line.
  expect(rowsOf(frame) + 3 + 1).toBe(12)
  expect(await band.find({ type: 'Text', text: /^line 0\n/ })).toBeDefined()
})

// --- The running command on the bar ---------------------------------------

test('runningText names the newest running command and its seconds', () => {
  const calls = [call({ id: 'a', command: 'ls', status: 'running', startedAt: 0 }), call({ id: 'b', command: 'npm test\n--watch', status: 'running', startedAt: 1000 }), call({ id: 'c', status: 'done' })]
  expect(runningText(calls, 13_500)).toBe('npm test 12s')
  expect(runningText([call({ status: 'done' })], 0)).toBeUndefined()
})

test('barTexts gives the summary room first and cuts the running command', () => {
  const summary = '▸ Tool Usage (2 done · 1 running · bash)'
  expect(barTexts(summary, 'npm test 12s', 13, 80)).toEqual({ summary, running: 'npm test 12s', note: undefined })
  const tight = barTexts(summary, 'npm test --coverage 12s', 13, 62)
  expect(tight.summary).toBe(summary)
  expect(tight.running).toBe('npm t…')
  expect(barTexts(summary, 'npm test 12s', 13, 50).running).toBeUndefined()
})

test('the bar shows the running command after the dot', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1', 'npm test')
  await world.clock.advance(12_000)
  const band = await mountBand($, { bodyColumns: 80 })
  expect(await band.find({ type: 'Text', text: 'npm test 12s' })).toBeDefined()
  await finishCall(world, running, 'c1')
  expect(await band.find({ type: 'Text', text: 'npm test 12s' })).toBeUndefined()
})

// --- The frame --------------------------------------------------------------

test('the open drawer is framed, in the running colour while a call runs and dim after', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1')
  const band = await mountBand($)
  const frameOf = async () => JSON.stringify(await band.drawn()).match(/"borderStyle":"round"[^}]*/)?.[0]
  expect(await frameOf()).toContain('"borderColor":"warning"')
  await finishCall(world, running, 'c1')
  expect(await frameOf()).toContain('"borderDimColor":true')
  await band.press({ key: 'tool-drawer:toggle' })
  expect(await frameOf()).toBeUndefined()
})

// --- Colour and copy --------------------------------------------------------

test('a card shows the shell icon on each card, one cell wide, its command coloured', () => {
  expect(TOOL_ICON.codePointAt(0)).toBe(0xf0be0)
  const parts = cardParts(call({ status: 'done', durationMs: 0, command: 'pwd && ls' }), false, 0, 40)
  expect(parts.head).toBe(` ${TOOL_ICON}  0.0s  `)
  expect(parts.command.map(token => [token.text, token.role])).toEqual([['pwd', 'command'], [' ', 'plain'], ['&&', 'operator'], [' ', 'plain'], ['ls', 'command']])
  expect(cardText(call({ status: 'done', durationMs: 0, command: 'pwd && ls' }), false, 0, 40)).toBe(`▸ ✓ ${TOOL_ICON}  0.0s  pwd && ls`)
  expect(parts.command.every(token => token.kind === 'shell')).toBe(true)
})

test('a card colours its description\'s words by what they tell the reader', () => {
  const described = call({ status: 'done', durationMs: 0, description: 'Delete stale files in src/cache with rg' })
  const parts = cardParts(described, false, 0, 80)
  expect(parts.command.every(token => token.kind === 'sentence')).toBe(true)
  expect(parts.command.map(token => token.text).join('')).toBe('Delete stale files in src/cache with rg')
  expect(parts.command).toContainEqual({ text: 'src/cache', kind: 'sentence', role: 'path' })
  expect(parts.command).toContainEqual({ text: 'rg', kind: 'sentence', role: 'command' })
  expect(cardText(described, false, 0, 80)).toBe(`▸ ✓ ${TOOL_ICON}  0.0s  Delete stale files in src/cache with rg`)
})

test('a coloured description is cut to the row with a plain …', () => {
  const described = call({ status: 'done', durationMs: 0, description: 'Delete stale files in src/cache with rg' })
  const parts = cardParts(described, false, 0, 30)
  expect(cardText(described, false, 0, 30)).toBe(`▸ ✓ ${TOOL_ICON}  0.0s  Delete stale fil…`)
  expect(parts.command.at(-1)).toEqual({ text: '…', kind: 'sentence', role: 'plain' })
})

test('the drawer draws a description\'s words in their role styles', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = { running: $.tool.call({ tool: 'Bash', tool_use_id: 'c1', command: 'rg -l x src', description: 'Search src/hooks with rg' }) }
  await world.clock.advance(0)
  const band = await mountBand($)
  await finishCall(world, running, 'c1')
  expect((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label).toBe('▸ ✓ 󰯠  0.0s  Search src/hooks with rg')
  expect(await band.find({ type: 'Text', text: 'src/hooks' })).toMatchObject({ props: { color: 'ide' } })
  expect(await band.find({ type: 'Text', text: 'rg' })).toMatchObject({ props: { color: 'suggestion' } })
  await band.unmount()
})

test('an opened call\'s text is no button; its copy button shows only while it is open', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls'), 'c1', { stdout: 'a\nb\n' })
  const band = await mountBand($)
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.findAll({ type: 'Button', text: 'a\nb' })).toHaveLength(0)
  expect(await band.findAll({ type: 'Button' })).toHaveLength(2 + 3)
  expect(await band.find({ key: 'tool-drawer:copy:c1' })).toBeDefined()
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.find({ key: 'tool-drawer:copy:c1' })).toBeUndefined()
})

test('a failed card draws its error text in the error colour', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1'), 'c1', { error: 'boom' })
  const band = await mountBand($)
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.find({ type: 'Text', text: /(^|\n)boom(\n|$)/ })).toMatchObject({ props: { color: 'error' } })
})

test('an open card’s copy button copies the command and its output', async ($, on) => {
  const world = session(on)
  const copied: string[] = []
  on('ui.copy', async (_$, e) => {
    copied.push(e.text)
    return { value: { isCopied: true } }
  })
  const toasts = recordToasts(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls'), 'c1', { stdout: 'a\nb\n' })
  const band = await mountBand($)
  expect(await band.find({ key: 'tool-drawer:copy:c1' })).toBeUndefined()
  await band.press({ key: 'tool-drawer:card:c1' })
  await band.press({ key: 'tool-drawer:copy:c1' })
  expect(copied).toEqual(['$ ls\na\nb'])
  expect(toasts).toEqual(['Copied the command and its output'])
  expect(copyText(call({ command: 'x', output: [] }))).toBe('$ x')
})

test('a refused copy says why', async ($, on) => {
  const world = session(on)
  on('ui.copy', async () => ({ value: { isCopied: false, reason: 'no-clipboard' as const } }))
  const toasts = recordToasts(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls'), 'c1')
  const band = await mountBand($)
  await band.press({ key: 'tool-drawer:card:c1' })
  await band.press({ key: 'tool-drawer:copy:c1' })
  expect(toasts).toEqual(['Copy failed: no-clipboard'])
})

// --- The remembered switch --------------------------------------------------

test('/tool-drawer off is kept across sessions and read at session start', async ($, on) => {
  const { store } = session(on)
  await command($, 'off')
  expect(store.get('toolDrawerOn')).toBe(false)
  await $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })
  expect((await command($, '')).text).toMatch(/is off/)
})

test('a switch kept off from an earlier session holds at start', async ($, on) => {
  const { store } = session(on)
  store.set('toolDrawerOn', false)
  await $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })
  expect((await command($, '')).text).toMatch(/is off/)
  await command($, 'on')
  expect(store.get('toolDrawerOn')).toBe(true)
})

// --- Past commands read back -------------------------------------------------

const use = (id: string, command: string, outcome: { result?: unknown; text?: string; isError?: true }, description?: string) => ({ tool_use_id: id, tool: 'Bash', input: { command, description }, ...outcome })
const PAST = [
  { role: 'user', uuid: 'p1', text: 'go', toolUses: [] },
  { role: 'assistant', uuid: 'a1', text: '', toolUses: [use('old1', 'ls', { result: { stdout: 'a\n', stderr: '' }, text: 'a' }), { tool_use_id: 'r1', tool: 'Read', input: {}, text: 'x' }] },
  { role: 'user', uuid: 'n1', text: 'notice', toolUses: [] },
  { role: 'user', uuid: 'p2', text: 'again', toolUses: [] },
  { role: 'assistant', uuid: 'a2', text: '', toolUses: [use('old2', 'false', { text: 'Exit code 1', isError: true }, 'Fail on purpose\nsecond line'), use('live', 'sleep 9', {})] },
]

test('restoredCalls takes the finished shell commands under their prompts', () => {
  const calls = restoredCalls(PAST, new Set(['p1', 'p2']), new Set())
  expect(calls.map(one => [one.id, one.promptId, one.status, one.durationMs])).toEqual([
    ['old1', 'p1', 'done', -1],
    ['old2', 'p2', 'error', -1],
  ])
  expect(calls[0]?.output).toEqual(['a'])
  expect(restoredCalls(PAST, new Set(['p1', 'p2']), new Set(['old1'])).map(one => one.id)).toEqual(['old2'])
  expect(cardText(calls[0] as HeldCall, false, 0, 80)).toBe('▸ ✓ 󰯠  ls')
  expect(calls[0]?.description).toBe('')
  expect(calls[1]?.description).toBe('Fail on purpose')
  expect(cardText(calls[1] as HeldCall, false, 0, 80)).toBe('▸ ✗ 󰯠  Fail on purpose')
})

test('at session start the past shell commands join the drawer and their rows leave', async ($, on) => {
  const world = session(on)
  on('session.messages', async () => ({ value: PAST }) as never)
  await prompt($, 'p1')
  await prompt($, 'p2')
  await $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })
  await world.clock.advance(50)
  expect(await shows(mountToolUse($, 'old1'))).toBe(false)
  expect(await shows(mountToolUse($, 'live'))).toBe(true)
  const band = await mountBand($)
  // Past commands leave the drawer closed.
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toMatch(/^▸/)
  await band.press({ key: 'tool-drawer:toggle' })
  expect(await band.find({ key: 'tool-drawer:card:old1' })).toBeUndefined()
  expect(await band.find({ key: 'tool-drawer:card:old2' })).toBeDefined()
  await band.press({ key: 'tool-drawer:scope' })
  expect(await band.find({ key: 'tool-drawer:card:old1' })).toBeDefined()
  expect(await band.find({ key: 'tool-drawer:card:old2' })).toBeDefined()
})

// --- The command decides the hook's answer ---------------------------------

/**
 * A session whose clock the test can refuse: while `refuse.on`, `$.clock.now`
 * is denied, so the drawer's bookkeeping fails. The Bash call answers what
 * `answer` holds, or rejects with `throws`.
 */
function faultySession(on: On) {
  const refuse = { on: false }
  const answer: { stdout: string; throws?: string; refusesAfterStart?: true } = { stdout: 'fine\n' }
  let ran = 0
  on('ui.render', async () => ({ type: 'Text', props: {}, children: ['engine'] }) as unknown as RenderElement)
  on('clock.now', async () => (refuse.on ? { deny: 'clock refused' } : { value: 1000 }))
  on('tool.call', async () => {
    ran += 1
    if (answer.refusesAfterStart) refuse.on = true
    if (answer.throws !== undefined) throw new Error(answer.throws)
    return { result: { stdout: answer.stdout, stderr: '', interrupted: false } }
  })
  return { refuse, answer, runs: () => ran }
}

test('bookkeeping that fails before the run still runs the command and returns its result', async ($, on) => {
  const world = faultySession(on)
  world.refuse.on = true
  expect(await $.tool.call({ tool: 'Bash', tool_use_id: 'c1', command: 'ls' })).toMatchObject({ result: { stdout: 'fine\n' } })
  expect(world.runs()).toBe(1)
})

test('bookkeeping that fails after a successful run returns the result unchanged', async ($, on) => {
  const world = faultySession(on)
  world.answer.refusesAfterStart = true
  expect(await $.tool.call({ tool: 'Bash', tool_use_id: 'c1', command: 'ls' })).toMatchObject({ result: { stdout: 'fine\n' } })
  expect(world.runs()).toBe(1)
})

test('a command that throws surfaces its own error when the bookkeeping fails too', async ($, on) => {
  const world = faultySession(on)
  world.refuse.on = true
  world.answer.throws = 'the command failed'
  const thrown = await $.tool.call({ tool: 'Bash', tool_use_id: 'c1', command: 'boom' }).then(
    () => undefined,
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  )
  expect(thrown).toBeDefined()
  expect(thrown).not.toMatch(/clock refused/)
})

// --- Declined against failed -------------------------------------------------

test('a command that ran and failed is failed however quickly it ended, and its call stays in the list', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls /nonexistent'), 'c1', { error: 'Exit code 1\nls: /nonexistent: No such file or directory' })
  const band = await mountBand($)
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (1 failed · bash)')
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^▸ ✗ 󰯠/u)
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.find({ type: 'Text', text: /(^|\n)ls: \/nonexistent: No such file or directory(\n|$)/ })).toMatchObject({ props: { color: 'error' } })
})

test('a command declined at the dialog never ran and is declined', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  world.declines.add('c1')
  await (await startCall($, world, 'c1', 'rm -rf x')).running
  const band = await mountBand($)
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^▸ ⊘ 󰯠/u)
})


// --- The view keeps only held calls ------------------------------------------

test('prunedView goes back to the list when the opened call is no longer held', () => {
  const view = { ...NEW_VIEW, opened: 'gone', top: 3 }
  expect(prunedView(view, [call({ id: 'a' })])).toMatchObject({ opened: '', top: 0 })
  expect(prunedView({ ...view, opened: 'a' }, [call({ id: 'a' })])).toMatchObject({ opened: 'a', top: 3 })
})

test('a call that fails after its conversation was cleared leaves the new one alone', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const old = await startCall($, world, 'c1', 'make')
  await $.session.end({ reason: 'clear', sessionId: 'session', resume: { id: 'session' } })
  await finishCall(world, old, 'c1', { error: 'Exit code 2' })
  await prompt($, 'p2')
  // The same id in the new conversation starts with its card closed.
  await finishCall(world, await startCall($, world, 'c1', 'ls'), 'c1')
  const band = await mountBand($)
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^▸ ✓ 󰯠/u)
})

// --- No room for cards -----------------------------------------------------

test('barTexts fits the no-room note after the running command', () => {
  const summary = '▾ Tool Usage (1 done · bash)'
  expect(barTexts(summary, undefined, 13, 80, NO_ROOM_NOTE).note).toBe('no room for cards')
  expect(barTexts(summary, undefined, 13, 50, NO_ROOM_NOTE).note).toBe('no room…')
  expect(barTexts(summary, undefined, 13, 40, NO_ROOM_NOTE).note).toBeUndefined()
})

test('an open drawer with no room for a card says so on its bar', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', 'ls'), 'c1')
  const cramped = await mountBand($, { maxRows: 3, bodyColumns: 80 })
  expect(await cramped.find({ type: 'Text', text: 'no room for cards' })).toBeDefined()
  expect(await cramped.find({ key: 'tool-drawer:card:c1' })).toBeUndefined()
  await cramped.press({ key: 'tool-drawer:toggle' })
  expect(await cramped.find({ type: 'Text', text: 'no room for cards' })).toBeUndefined()
  await cramped.unmount()
  const roomy = await mountBand($, { bodyColumns: 80 })
  await roomy.press({ key: 'tool-drawer:toggle' })
  expect(await roomy.find({ type: 'Text', text: 'no room for cards' })).toBeUndefined()
})

// --- In the background ---------------------------------------------------------

test('a command moved to the background shows ↗, counts apart and says where its output goes', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  const running = await startCall($, world, 'c1', 'npm run dev')
  await world.clock.advance(4800)
  await finishCall(world, running, 'c1', { stdout: 'starting\n', backgroundTaskId: 'b7' })
  const band = await mountBand($, { bodyColumns: 120 })
  expect((await band.find({ key: 'tool-drawer:toggle' }))?.props.label).toBe('▾ Tool Usage (1 in background · bash)')
  expect(await band.find({ type: 'Text', text: '●' })).toBeUndefined()
  // It does not open by itself and claims no finished time.
  expect((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label).toBe('▸ ↗ 󰯠  npm run dev')
  expect(await band.find({ type: 'Text', text: '↗' })).toMatchObject({ props: { dimColor: true } })
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(await band.find({ type: 'Text', text: backgroundNoteText('b7') })).toMatchObject({ props: { dimColor: true } })
  expect(await band.find({ type: 'Text', text: /(^|\n)starting(\n|$)/ })).toBeDefined()
})

test('endingOf reads a background task id; a read-back call with one is in the background too', () => {
  expect(endingOf({ result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' } } as never)).toEqual({ status: 'background', text: '', backgroundTaskId: 'b1' })
  const past = [{ role: 'assistant', toolUses: [{ tool_use_id: 'x', tool: 'Bash', input: { command: 'sleep 99' }, result: { stdout: '', stderr: '', backgroundTaskId: 'b2' }, text: 'running in background' }] }]
  expect(restoredCalls(past, new Set(), new Set())[0]).toMatchObject({ status: 'background', backgroundTaskId: 'b2' })
})

test('a background call’s note takes a row between the command and the output', () => {
  const background = { ...longCall('a'), status: 'background' as const, backgroundTaskId: 'b1' }
  const rows = callRows(background, 200)
  expect(rows.notes).toEqual([backgroundNoteText('b1')])
  expect(rowCount(rows)).toBe(1 + 1 + 30)
})

// --- Restored output, open cards first, one command column ------------------

test('a restored call carries its output and its ending as the conversation read gives them', () => {
  const past = [
    { role: 'user', uuid: 'p1', toolUses: [] },
    {
      role: 'assistant',
      toolUses: [
        { tool_use_id: 'r1', tool: 'Bash', input: { command: 'echo alpha; echo beta' }, result: { stdout: 'alpha\nbeta', stderr: '', interrupted: false }, text: 'alpha\nbeta' },
        { tool_use_id: 'r2', tool: 'Bash', input: { command: 'ls /nonexistent' }, result: 'Error: Exit code 1\nls: /nonexistent: No such file or directory', text: 'Exit code 1\nls: /nonexistent: No such file or directory', isError: true as const },
      ],
    },
  ]
  const [ok, failed] = restoredCalls(past, new Set(['p1']), new Set())
  expect(ok).toMatchObject({ status: 'done', output: ['alpha', 'beta'], outputLineCount: 2, durationMs: -1, promptId: 'p1' })
  expect(failed).toMatchObject({ status: 'error', output: ['Exit code 1', 'ls: /nonexistent: No such file or directory'] })
})

test('an opened call without room for one row under its line shows the list', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  for (const id of ['c1', 'c2', 'c3', 'c4']) await finishCall(world, await startCall($, world, id, `echo ${id}`), id, { stdout: 'x\n' })
  await (await mountBand($, { maxRows: 20 })).press({ key: 'tool-drawer:card:c1' })
  // In a smaller band the opened call still shows alone.
  const band = await mountBand($, { maxRows: 8 })
  expect(String((await band.find({ key: 'tool-drawer:card:c1' }))?.props.label)).toMatch(/^✕/)
  expect(await band.find({ key: 'tool-drawer:card:c4' })).toBeUndefined()

  const cramped = await mountBand($, { maxRows: 3 })
  expect(await cramped.find({ key: 'tool-drawer:copy:c1' })).toBeUndefined()
  expect(await cramped.find({ key: 'tool-drawer:toggle' })).toBeDefined()
})

test('cards with and without a time start their commands at one column', () => {
  const timed = call({ id: 't', status: 'done', durationMs: 5900, command: 'git status' })
  const restored = call({ id: 'r', status: 'done', durationMs: -1, command: 'ls' })
  const timeCells = elapsedCells([timed, restored], 0)
  expect(timeCells).toBe(4)
  const a = cardText(timed, false, 0, 80, timeCells)
  const b = cardText(restored, false, 0, 80, timeCells)
  expect(a).toBe(`▸ ✓ ${TOOL_ICON}  5.9s  git status`)
  expect(b).toBe(`▸ ✓ ${TOOL_ICON}        ls`)
  expect(a.indexOf('git')).toBe(b.indexOf('ls'))
})

// --- The open card's command and output blocks ------------------------------

test('wrapCells splits a line by cells and keeps an empty line as one row', () => {
  expect(wrapCells('abcdefg', 3)).toEqual(['abc', 'def', 'g'])
  expect(wrapCells('', 3)).toEqual([''])
  expect(wrapCells('漢字漢', 3)).toEqual(['漢', '字', '漢'])
})

test('an opened call\'s command keeps its line breaks and wraps long lines, every row of it', () => {
  expect(callRows(call({ command: "python3 - <<'EOF'\nprint(1)\nEOF" }), 40).commandRows).toEqual(["python3 - <<'EOF'", 'print(1)', 'EOF'])
  expect(callRows(call({ command: 'x'.repeat(25) }), 12).commandRows).toEqual(['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)])
  expect(callRows(call({ command: Array.from({ length: 12 }, (_, n) => `l${n}`).join('\n') }), 40).commandRows).toHaveLength(12)
})

test('blocksInView cuts plain and highlighted runs at the window, and a cut hunk starts where its lines start', () => {
  const lines = ['diff --git a/V b/V', '@@ -10,4 +10,4 @@ top', ' a', '-b', '+c', ' d', ' e']
  const blocks = outputBlocks(lines, { format: 'diff' })
  expect(blocksInView(blocks, 0, 7)).toEqual(blocks)
  expect(blocksInView(blocks, 1, 3)).toEqual([{ lines: ['@@ -10,4 +10,4 @@ top'] }, { source: '@@ -10,2 +10,1 @@ top\n a\n-b', language: { format: 'diff' } }])
  expect(blocksInView(blocks, 4, 2)).toEqual([{ source: '@@ -12,1 +11,2 @@ top\n+c\n d', language: { format: 'diff' } }])
  const json = outputBlocks(['{', '"a": 1', '}'], { language: 'json' })
  expect(blocksInView(json, 1, 1)).toEqual([{ source: '"a": 1', language: { language: 'json' } }])
  expect(blocksInView([{ lines: ['x', 'y', 'z'] }], 1, 5)).toEqual([{ lines: ['y', 'z'] }])
})

test('output blocks draw a diff hunk header as a plain row and recount a cut hunk', () => {
  const lines = ['diff --git a/V b/V', '--- a/V', '+++ b/V', '@@ -1,5 +1,5 @@ top', ' a', '-b', '+c']
  const blocks = outputBlocks(lines, { format: 'diff' })
  expect(blocks).toEqual([
    { lines: ['diff --git a/V b/V', '--- a/V', '+++ b/V', '@@ -1,5 +1,5 @@ top'] },
    { source: '@@ -1,2 +1,2 @@ top\n a\n-b\n+c', language: { format: 'diff' } },
  ])
  expect(outputBlocks(['{"a": 1}'], { language: 'json' })).toEqual([{ source: '{"a": 1}', language: { language: 'json' } }])
  expect(outputBlocks(['x'], undefined)).toEqual([{ lines: ['x'] }])
})

test('rowsOf counts a Code by its drawn lines: a diff\'s hunk headers take none', () => {
  expect(rowsOf({ type: 'Code', props: { source: 'a\nb\nc' } })).toBe(3)
  expect(rowsOf({ type: 'Code', props: { source: '@@ -1 +1 @@\n-a\n+b', format: 'diff' } })).toBe(2)
  expect(rowsOf({ type: 'Box', props: { flexDirection: 'column' }, children: [{ type: 'Text', props: {}, children: ['x\ny'] }, { type: 'Code', props: { source: 'p\nq' } }] })).toBe(4)
})

test('an opened call draws its whole command, and its frame fits the band', async ($, on) => {
  const world = session(on)
  await prompt($, 'p1')
  await finishCall(world, await startCall($, world, 'c1', "cat <<'EOF'\na\nb\nEOF"), 'c1', { stdout: Array.from({ length: 40 }, (_, n) => `l${n}`).join('\n') })
  const band = await mountBand($, { maxRows: 16 })
  await band.press({ key: 'tool-drawer:card:c1' })
  expect(rowsOf(frameIn(await band.drawn()))).toBe(drawerRoom(16, 0) - 1)
  expect(await band.find({ type: 'Code' })).toMatchObject({ props: { source: "cat <<'EOF'\na\nb\nEOF", language: 'bash', wrap: 'truncate-end' } })
})

const drawnRows = (blocks: ReturnType<typeof outputBlocks>) =>
  blocks.reduce((sum, block) => sum + ('lines' in block ? block.lines.length : rowsOf({ type: 'Code', props: { source: block.source, ...block.language } })), 0)

test('hunk lines that read like file headers stay in their hunk, one row each', () => {
  const lines = ['--- a/a.sql', '+++ b/a.sql', '@@ -1,3 +1,3 @@', '--- old sql comment', '-i++;', '+new sql', '+++i;', ' keep']
  const blocks = outputBlocks(lines, { format: 'diff' })
  expect(blocks).toEqual([
    { lines: ['--- a/a.sql', '+++ b/a.sql', '@@ -1,3 +1,3 @@'] },
    { source: '@@ -1,3 +1,3 @@\n--- old sql comment\n-i++;\n+new sql\n+++i;\n keep', language: { format: 'diff' } },
  ])
  expect(drawnRows(blocks)).toBe(lines.length)
})

test('a no-newline marker keeps the hunk whole and draws as a plain row after it', () => {
  const lines = ['@@ -1 +1 @@', '-old', '\\ No newline at end of file', '+new', '\\ No newline at end of file', 'diff --git a/c b/c']
  const blocks = outputBlocks(lines, { format: 'diff' })
  expect(blocks).toEqual([
    { lines: ['@@ -1 +1 @@'] },
    { source: '@@ -1,1 +1,1 @@\n-old\n+new', language: { format: 'diff' } },
    { lines: ['\\ No newline at end of file', '\\ No newline at end of file', 'diff --git a/c b/c'] },
  ])
  expect(drawnRows(blocks)).toBe(lines.length)
})
