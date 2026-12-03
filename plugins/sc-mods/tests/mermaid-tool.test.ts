import type { On, ToolSpec } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, mock, test } from 'claude-code/testing'
import { MERMAID_TOOL, THEME_FLAGS, availableBox, bestFit, diagramCells, turnedDiagram } from '../hooks/mermaid-tool'
import { failed, ok } from './support'

const HOME = '/home/person'
const CACHE = `${HOME}/.cache/sc-mods/images`
const CALL_ID = 'toolu_m1'
const PARSE_ERROR = 'Error: Diagram parse error at line 2: unexpected end of input'

/** The pixel sizes merman draws: a left-to-right source wide, any other tall. */
const TALL = { width: 1428, height: 4096 }
const WIDE = { width: 4096, height: 756 }
const sizeFor = (source: string) => (/\b(LR|RL)\b/.test(source) ? WIDE : TALL)

/** The head of a PNG of `width` by `height`, base64: the signature and the IHDR chunk. */
function pngHead(width: number, height: number): string {
  const word = (n: number) => String.fromCharCode((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255)
  return btoa('\x89PNG\r\n\x1a\n' + word(13) + 'IHDR' + word(width) + word(height) + '\x08\x06\x00\x00\x00' + word(0))
}

type DiskFile = { size: number; width?: number; height?: number; text?: string }

type MachineOptions = {
  /** merman's answer to the nth render, counted from 0; drawn when not listed. */
  failures?: Record<number, string>
}

/**
 * Stands for the machine beneath the plugin: a disk, merman-cli, sips, cp,
 * mkdir and rm. Returns the disk, each render's flags and stdin, and the
 * tools registered.
 */
function machine(on: On, { failures = {} }: MachineOptions = {}) {
  const disk = new Map<string, DiskFile>()
  const renders: { argv: string[]; stdin: string }[] = []
  const registered: ToolSpec[] = []
  mock.env(on, { HOME })
  on('session.root', async () => ({ value: '/work' }))
  on('ui.log', async () => ({ value: undefined }))
  on('tool.register', async (_$, e) => {
    registered.push(e)
    return { value: { tool: `mcp__sc-mods__${e.name}` } }
  })
  on('fs.stat', async (_$, e) => {
    const file = disk.get(e.path)
    return file === undefined ? { deny: 'ENOENT' } : { value: { kind: 'file', size: file.size, mtimeMs: 0, isLink: false } }
  })
  on('fs.read', async (_$, e) => {
    const file = disk.get(e.path)
    if (file === undefined) return { deny: 'ENOENT' }
    if (e.as === 'bytes') return { value: { base64: pngHead(file.width ?? 0, file.height ?? 0) } }
    return { value: file.text ?? '' }
  })
  on('fs.write', async (_$, e) => {
    disk.set(e.path, { size: e.text.length, text: e.text })
    return { value: undefined }
  })
  on('process.run', async (_$, e) => {
    const argv = [...e.argv]
    const [command] = argv
    if (argv.includes('--version')) return { value: ok('merman-cli 0.11.0\n') }
    if (argv[1] === 'render') {
      const stdin = typeof e.init?.stdin === 'string' ? e.init.stdin : ''
      const failure = failures[renders.length]
      renders.push({ argv, stdin })
      if (failure !== undefined) return { value: failed(failure) }
      disk.set(argv[argv.indexOf('-o') + 1] ?? '', { size: 50_000, ...sizeFor(stdin) })
      return { value: ok('') }
    }
    if (command === 'sips' && argv[1] === '-v') return { value: ok('sips-316\n') }
    if (command === 'sips' && argv[1] === '-g') {
      const file = disk.get(argv.at(-1) ?? '')
      return { value: ok(`x\n  format: png\n  pixelWidth: ${file?.width}\n  pixelHeight: ${file?.height}\n`) }
    }
    if (command === 'cp') {
      const file = disk.get(argv[1] ?? '')
      if (file === undefined) return { value: failed('cp: no such file') }
      disk.set(argv[2] ?? '', file)
      return { value: ok('') }
    }
    if (command === 'rm') disk.delete(argv.at(-1) ?? '')
    return { value: ok('') }
  })
  return { disk, renders, registered }
}

const callMermaid = ($: Engine, args: Record<string, unknown>) => $.tool.call({ tool: MERMAID_TOOL, tool_use_id: CALL_ID, ...args })

const recordOf = (disk: Map<string, DiskFile>) => JSON.parse(disk.get(`${CACHE}/${CALL_ID}.json`)?.text ?? 'null')

const mountRow = ($: Engine, viewport: { columns: number; rows: number } | undefined, surface: 'terminal' | 'desktop' = 'terminal') =>
  $.ui.mount({
    plugin: 'sc-mods',
    surface,
    component: 'ToolResult',
    requestId: CALL_ID,
    ...(viewport ? { viewport } : {}),
    props: { tool_use_id: CALL_ID, tool: MERMAID_TOOL, output: 'Drew', isErrored: false },
  })

const STATE = 'stateDiagram-v2\n  A --> A: again\n  A --> B'

// --- Directions ------------------------------------------------------------------

test('a flowchart turns between top to bottom and left to right on its keyword line', () => {
  expect(turnedDiagram('flowchart TD\n  A-->B')).toEqual({ writtenAs: 'top-to-bottom', turnedAs: 'left-to-right', source: 'flowchart LR\n  A-->B' })
  expect(turnedDiagram('flowchart TB\n  A-->B')?.source).toBe('flowchart LR\n  A-->B')
  expect(turnedDiagram('graph RL\n  A-->B')).toEqual({ writtenAs: 'left-to-right', turnedAs: 'top-to-bottom', source: 'graph TD\n  A-->B' })
  // No direction is top to bottom.
  expect(turnedDiagram('graph\n  A-->B')?.source).toBe('graph LR\n  A-->B')
})

test('a state diagram without a direction line gets direction LR after its keyword line', () => {
  expect(turnedDiagram(STATE)).toEqual({
    writtenAs: 'top-to-bottom',
    turnedAs: 'left-to-right',
    source: 'stateDiagram-v2\n  direction LR\n  A --> A: again\n  A --> B',
  })
})

test("a state diagram's own direction line flips, and a composite state's is left alone", () => {
  const source = 'stateDiagram\n  state Inner {\n    direction LR\n    x --> y\n  }\n  direction LR\n  A --> Inner'
  expect(turnedDiagram(source)).toEqual({
    writtenAs: 'left-to-right',
    turnedAs: 'top-to-bottom',
    source: 'stateDiagram\n  state Inner {\n    direction LR\n    x --> y\n  }\n  direction TB\n  A --> Inner',
  })
})

test('class and ER diagrams turn by their direction line', () => {
  expect(turnedDiagram('classDiagram\n  direction TB\n  A <|-- B')?.source).toBe('classDiagram\n  direction LR\n  A <|-- B')
  expect(turnedDiagram('erDiagram\n  CUSTOMER ||--o{ ORDER : places')?.source).toBe('erDiagram\n  direction LR\n  CUSTOMER ||--o{ ORDER : places')
})

test('the preamble stays in front of the turned diagram', () => {
  const preamble = '---\ntitle: Flow\n---\n%% a comment\n%%{init: {"theme": "dark"}}%%\n'
  expect(turnedDiagram(`${preamble}flowchart LR\n  A-->B`)?.source).toBe(`${preamble}flowchart TD\n  A-->B`)
  expect(turnedDiagram(`${preamble}${STATE}`)?.source).toBe(`${preamble}stateDiagram-v2\n  direction LR\n  A --> A: again\n  A --> B`)
})

test('a type with no direction does not turn', () => {
  expect(turnedDiagram('sequenceDiagram\n  A->>B: hi')).toBeUndefined()
  expect(turnedDiagram('pie\n  "a": 1')).toBeUndefined()
})

// --- The call ----------------------------------------------------------------------

test('a state diagram is drawn both ways in the dark theme, and the record keeps both', async ($, on) => {
  const { disk, renders } = machine(on)
  const answer = await callMermaid($, { source: STATE, caption: 'states' })

  expect(answer.result).toBe(`Drew the diagram inline (as written: top to bottom; also left to right). PNG: ${CACHE}/${CALL_ID}-0.png`)
  expect(renders.map(render => render.stdin)).toEqual([STATE, 'stateDiagram-v2\n  direction LR\n  A --> A: again\n  A --> B'])
  expect(renders[0]?.argv.slice(1)).toEqual([
    'render', '-q', '-f', 'png', '-s', '2', '--font-file', '/System/Library/Fonts/Helvetica.ttc', ...THEME_FLAGS, '-o', `${CACHE}/${CALL_ID}-merman-0.png`, '-',
  ])
  expect(recordOf(disk)).toEqual({
    caption: 'states',
    drawings: [
      { png: `${CACHE}/${CALL_ID}-0.png`, orientation: 'top-to-bottom', ...TALL },
      { png: `${CACHE}/${CALL_ID}-1.png`, orientation: 'left-to-right', ...WIDE },
    ],
  })
  // merman's own PNGs are removed once prepared.
  expect(disk.has(`${CACHE}/${CALL_ID}-merman-0.png`)).toBe(false)
})

test("a diagram merman refuses is an error with merman's message", async ($, on) => {
  const { disk } = machine(on, { failures: { 0: PARSE_ERROR, 1: PARSE_ERROR } })
  const answer = await callMermaid($, { source: 'stateDiagram-v2\n  A -->' })

  expect(answer.deny).toBe(`merman could not draw the diagram: ${PARSE_ERROR}`)
  expect(disk.has(`${CACHE}/${CALL_ID}.json`)).toBe(false)
})

test("merman's message is cut to a bounded length", async ($, on) => {
  machine(on, { failures: { 0: 'x'.repeat(5000) } })
  const answer = await callMermaid($, { source: 'pie\n  "a": 1' })
  expect(answer.deny?.length).toBeLessThan(1600)
})

test('when only the turned drawing fails, the drawing as written is kept alone', async ($, on) => {
  const { disk } = machine(on, { failures: { 1: PARSE_ERROR } })
  const answer = await callMermaid($, { source: STATE })

  expect(answer.result).toBe(`Drew the diagram inline (as written: top to bottom). PNG: ${CACHE}/${CALL_ID}-0.png`)
  expect(recordOf(disk).drawings).toHaveLength(1)
})

test('a type with no direction is drawn once', async ($, on) => {
  const { disk, renders } = machine(on)
  const answer = await callMermaid($, { source: 'sequenceDiagram\n  A->>B: hi' })

  expect(answer.result).toBe(`Drew the diagram inline. PNG: ${CACHE}/${CALL_ID}-0.png`)
  expect(renders).toHaveLength(1)
  expect(recordOf(disk).drawings).toEqual([{ png: `${CACHE}/${CALL_ID}-0.png`, ...TALL }])
})

test('a call without source is refused', async ($, on) => {
  machine(on)
  expect((await callMermaid($, { source: '  ' })).deny).toBe('source must be the mermaid diagram text')
})

test('session start registers the tool beside show_image', async ($, on) => {
  const { registered } = machine(on)
  on('session.start', async (_$, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })

  expect(registered.map(tool => [tool.name, tool.isDeferred]).sort()).toEqual([
    ['mermaid', false],
    ['show_image', false],
  ])
  expect(registered.find(tool => tool.name === 'mermaid')?.inputSchema).toMatchObject({ required: ['source'] })
})

// --- Fitting the view ---------------------------------------------------------------

test('a wide view shows the wide drawing, a narrow tall view the tall one', () => {
  expect(bestFit([TALL, WIDE], { columns: 178, rows: 50 })).toBe(1)
  expect(diagramCells(WIDE, availableBox({ columns: 178, rows: 50 }))).toEqual({ columns: 174, rows: 16 })
  expect(diagramCells(TALL, availableBox({ columns: 178, rows: 50 }))).toEqual({ columns: 28, rows: 40 })

  expect(bestFit([TALL, WIDE], { columns: 60, rows: 120 })).toBe(0)
  expect(bestFit([WIDE, TALL], { columns: 60, rows: 120 })).toBe(1)
})

test('without a viewport the default room decides', () => {
  expect(availableBox(undefined)).toEqual({ columns: 100, rows: 40 })
  expect(bestFit([TALL, WIDE], undefined)).toBe(1)
})

test('a small diagram is enlarged at most about twofold, and a tie keeps the diagram as written', () => {
  const box = availableBox({ columns: 178, rows: 50 })
  expect(diagramCells({ width: 160, height: 80 }, box)).toEqual({ columns: 20, rows: 5 })
  expect(diagramCells({ width: 80, height: 160 }, box)).toEqual({ columns: 10, rows: 10 })
  expect(bestFit([{ width: 160, height: 80 }, { width: 80, height: 160 }], { columns: 178, rows: 50 })).toBe(0)
  expect(bestFit([{ width: 80, height: 160 }, { width: 160, height: 80 }], { columns: 178, rows: 50 })).toBe(0)
})

test('the box keeps each side within 1 to 255 cells', () => {
  expect(availableBox({ columns: 400, rows: 400 })).toEqual({ columns: 255, rows: 255 })
  expect(availableBox({ columns: 5, rows: 5 })).toEqual({ columns: 10, rows: 8 })
})

// --- The row -------------------------------------------------------------------------

const turnKey = `mermaid:turn:${CALL_ID}`
const hideKey = `mermaid:hide:${CALL_ID}`

test('the row shows the best fit, and the direction button switches to the other drawing', async ($, on) => {
  machine(on)
  await callMermaid($, { source: STATE })
  const row = await mountRow($, { columns: 178, rows: 50 })

  const [image] = await row.findAll({ type: 'Image' })
  expect([image?.key, image?.props.columns, image?.props.rows]).toEqual([`mermaid:image:${CALL_ID}:1`, 174, 16])
  expect(image?.props.source).toEqual({ png: pngHead(WIDE.width, WIDE.height) })
  expect((await row.findAll({ type: 'Link' })).map(link => link.props.href)).toEqual([`file://${CACHE}/${CALL_ID}-1.png`])
  expect((await row.findAll({ type: 'Button' })).map(button => [button.key, button.props.label])).toEqual([
    [hideKey, 'Hide'],
    [turnKey, 'Top to bottom'],
  ])

  await row.press({ key: turnKey })
  const [turned] = await row.findAll({ type: 'Image' })
  expect([turned?.key, turned?.props.columns, turned?.props.rows]).toEqual([`mermaid:image:${CALL_ID}:0`, 28, 40])
  expect((await row.find({ key: turnKey }))?.props.label).toBe('Left to right')

  await row.press({ key: hideKey })
  expect(await row.findAll({ type: 'Image' })).toEqual([])
  expect((await row.find({ key: hideKey }))?.props.label).toBe('Show')
})

test('a row with one drawing has no direction button', async ($, on) => {
  machine(on)
  await callMermaid($, { source: 'sequenceDiagram\n  A->>B: hi' })
  const row = await mountRow($, { columns: 120, rows: 40 })
  expect((await row.findAll({ type: 'Button' })).map(button => button.key)).toEqual([hideKey])
})

test('on the desktop the row shows the PNG path as text', async ($, on) => {
  machine(on)
  await callMermaid($, { source: STATE, caption: 'states' })
  const row = await mountRow($, { columns: 178, rows: 50 }, 'desktop')
  expect((await row.findAll({ type: 'Text' })).map(text => text.text)).toEqual(['states', `${CACHE}/${CALL_ID}-1.png`])
})
