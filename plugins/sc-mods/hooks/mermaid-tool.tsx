import { atom, memberOf, read, update } from 'claude-code'
import type { EngineInterface, On, RenderInput, RenderViewport } from 'claude-code'
import type { DiagramView } from '../types'
import { diagramType, splitPreamble } from './merman'
import {
  type Run,
  DEFAULT_ROOM,
  GUTTER,
  LINK_COLOR,
  MIN_COLUMNS,
  SIZE_BOXES,
  cacheFolder,
  fileName,
  fileUrl,
  hasSips,
  lastLine,
  messageOf,
  pngOf,
  preparePicture,
  recordPath,
  stemOf,
} from './show-image'

export const MERMAID_TOOL = 'mcp__sc-mods__mermaid'
// A string literal names only the tools the types know, and plugin tools are not among them.
const MERMAID_PATTERN = /^mcp__sc-mods__mermaid$/

/**
 * merman's dark theme on a solid dark gray. A transparent background would
 * leave the theme's light lines and labels on the terminal's own color,
 * which vanish in a light terminal; the gray keeps them readable on any.
 */
export const THEME_FLAGS = ['-t', 'dark', '-b', '#1e1e1e']
/**
 * PNG at twice the diagram's size. A font file is named: with its default
 * font source, merman stops at its limit on system font bytes, and with the
 * platform's font catalog its edge labels overlap the boxes beside them.
 * Helvetica is on every macOS, the one system where the tool registers.
 */
const DIAGRAM_FONT = '/System/Library/Fonts/Helvetica.ttc'
const RENDER_FLAGS = ['render', '-q', '-f', 'png', '-s', '2', '--font-file', DIAGRAM_FONT]
const RENDER_TIMEOUT_MS = 30_000
// The first check of a merman version downloads it.
const CHECK_TIMEOUT_MS = 15_000
// Enough of merman's message to name the fault and its line.
const MAX_ERROR_CHARS = 1500

/**
 * Rows of the conversation area a picture leaves free: the prompt, the band
 * above it and the status line, plus the row's own label line.
 */
export const ROW_RESERVE = 10
const MIN_ROWS = 8
const MAX_CELLS = 255
/**
 * The PNG is drawn at scale 2, so 8 pixels across and 16 down are about one
 * cell of the diagram's natural size (a cell is about twice as tall as it is
 * wide). A drawing takes at most that many cells, which caps its enlargement
 * at about twice its natural size.
 */
export const PIXELS_PER_COLUMN = 8
export const PIXELS_PER_ROW = 16

/** Which way a drawing's flow runs. */
export type Orientation = 'top-to-bottom' | 'left-to-right'

/** One drawing of the diagram: its PNG, which way it runs (when the type has a direction), and its pixel size. */
export type DiagramDrawing = { png: string; orientation?: Orientation; width: number; height: number }

/** What one call drew, kept beside its PNGs so the row draws again after a resume; the first drawing is the source as written. */
export type DrawnDiagram = { caption?: string; drawings: DiagramDrawing[] }

const DIAGRAM_VIEWS = atom({ plugin: 'sc-mods', key: 'diagramViews' } as const, { isHidden: false, chosenDrawing: -1 } as DiagramView)

const TOOL_DESCRIPTION = [
  'Draw a mermaid diagram as a picture and show it to the person inline in the conversation. Call it for any diagram the person should see: flowcharts, sequence, state, class and ER diagrams, and every other mermaid type. Choose the type that fits what the diagram shows; a flowchart is one type among them, not the default.',
  "The picture is drawn in this tool's result row in the person's terminal. The pixels are not returned to you.",
  'source: plain mermaid text, starting with the diagram keyword (or its frontmatter); no ``` code fence around it. Flowcharts and state, class and ER diagrams are drawn both top to bottom and left to right, and the row shows the one that fits the view best.',
  'Keep the diagram to its shape: order, branches and loops. Each box label and arrow label has three words or fewer, and the diagram has no notes; long labels make large boxes with empty space between them. Put the detail in a short list in your reply after the diagram, one line for each box. A sequence with no branch and no loop is a numbered list in your reply, not a diagram.',
  "A diagram merman cannot draw comes back as an error with merman's message; correct the source and call again.",
  'caption: optional; one line shown above the diagram.',
].join('\n\n')

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    source: { type: 'string', description: 'The mermaid diagram source, without a code fence.' },
    caption: { type: 'string', description: 'Optional line shown above the diagram.' },
  },
  required: ['source'],
}

// --- Directions --------------------------------------------------------------

// A flowchart's keyword line, with its direction when it has one; none is top to bottom.
const FLOWCHART_HEADER = /^([ \t]*(?:flowchart|graph))(?:([ \t]+)(TD|TB|BT|LR|RL)\b)?/
const DIRECTION_LINE = /^([ \t]*direction[ \t]+)(TD|TB|BT|LR|RL)\b/
// The types that take a `direction` line in their body; without one they run top to bottom.
const DIRECTION_LINE_TYPES = new Set(['stateDiagram', 'stateDiagram-v2', 'classDiagram', 'erDiagram'])

const orientationOf = (direction: string | undefined): Orientation => (direction === 'LR' || direction === 'RL' ? 'left-to-right' : 'top-to-bottom')

const otherWay = (orientation: Orientation): Orientation => (orientation === 'left-to-right' ? 'top-to-bottom' : 'left-to-right')

/** The diagram as written, and the same diagram turned the other way. */
export type TurnedDiagram = { writtenAs: Orientation; turnedAs: Orientation; source: string }

function turnedFlowchart(preamble: string, body: string): TurnedDiagram | undefined {
  const header = FLOWCHART_HEADER.exec(body)
  if (header === null) return undefined
  const writtenAs = orientationOf(header[3])
  const turned = writtenAs === 'left-to-right' ? 'TD' : 'LR'
  const source = preamble + header[1] + (header[2] ?? ' ') + turned + body.slice(header[0].length)
  return { writtenAs, turnedAs: otherWay(writtenAs), source }
}

/**
 * Flips the body's first `direction` line outside any `{ }` block, which
 * sets the whole diagram's direction; with none, adds `direction LR` after
 * the keyword line.
 */
function turnedByDirectionLine(preamble: string, body: string): TurnedDiagram {
  const lines = body.split('\n')
  let depth = 0
  for (const [index, line] of lines.entries()) {
    const direction = index > 0 && depth === 0 ? DIRECTION_LINE.exec(line) : null
    if (direction !== null) {
      const writtenAs = orientationOf(direction[2])
      lines[index] = line.replace(DIRECTION_LINE, `$1${writtenAs === 'left-to-right' ? 'TB' : 'LR'}`)
      return { writtenAs, turnedAs: otherWay(writtenAs), source: preamble + lines.join('\n') }
    }
    depth += (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0)
  }
  const [keywordLine = '', ...rest] = lines
  const source = preamble + [keywordLine, '  direction LR', ...rest].join('\n')
  return { writtenAs: 'top-to-bottom', turnedAs: 'left-to-right', source }
}

/** The diagram drawn the other way, for the types that have a direction; undefined for the rest. */
export function turnedDiagram(source: string): TurnedDiagram | undefined {
  const { preamble, body } = splitPreamble(source)
  const type = diagramType(source)
  if (type === 'flowchart' || type === 'graph') return turnedFlowchart(preamble, body)
  if (DIRECTION_LINE_TYPES.has(type)) return turnedByDirectionLine(preamble, body)
  return undefined
}

// --- Fitting the view --------------------------------------------------------

type Box = { columns: number; rows: number }

/** The cells a picture may take: the conversation area less the gutter and ROW_RESERVE, each side at most 255. */
export function availableBox(viewport: RenderViewport | undefined): Box {
  if (viewport === undefined) return { columns: DEFAULT_ROOM, rows: SIZE_BOXES.enlarged.rows }
  return {
    columns: Math.min(MAX_CELLS, Math.max(MIN_COLUMNS, viewport.columns - GUTTER)),
    rows: Math.min(MAX_CELLS, Math.max(MIN_ROWS, viewport.rows - ROW_RESERVE)),
  }
}

/**
 * The cells a drawing takes inside `box`, its aspect kept, and at most
 * PIXELS_PER_COLUMN and PIXELS_PER_ROW pixels a cell.
 */
export function diagramCells({ width, height }: Pick<DiagramDrawing, 'width' | 'height'>, box: Box): Box {
  const maxColumns = Math.max(1, Math.min(box.columns, Math.ceil(width / PIXELS_PER_COLUMN)))
  const maxRows = Math.max(1, Math.min(box.rows, Math.ceil(height / PIXELS_PER_ROW)))
  // A cell is about twice as tall as it is wide.
  const rows = (maxColumns * height) / width / 2
  if (rows <= maxRows) return { columns: maxColumns, rows: Math.max(1, Math.round(rows)) }
  return { columns: Math.max(1, Math.min(maxColumns, Math.round((maxRows * 2 * width) / height))), rows: maxRows }
}

/**
 * The index of the drawing shown largest in the view: the most columns per
 * pixel of its width once fitted. A tie keeps the first, the diagram as written.
 */
export function bestFit(drawings: readonly Pick<DiagramDrawing, 'width' | 'height'>[], viewport: RenderViewport | undefined): number {
  const box = availableBox(viewport)
  let best = 0
  let bestScale = 0
  for (const [index, drawing] of drawings.entries()) {
    const scale = diagramCells(drawing, box).columns / drawing.width
    if (scale > bestScale * 1.0001) [best, bestScale] = [index, scale]
  }
  return best
}

// --- Drawing -----------------------------------------------------------------

type Request = { source: string; caption: string | undefined }

function requestOf(e: Record<string, unknown>): Request | string {
  const { source, caption } = e
  if (typeof source !== 'string' || source.trim() === '') return 'source must be the mermaid diagram text'
  if (caption !== undefined && typeof caption !== 'string') return 'caption must be a string'
  return { source, caption: caption?.trim() || undefined }
}

/** merman's message, or its exit code when it gave none, cut to MAX_ERROR_CHARS. */
function mermanError(stderr: string, exitCode: number): string {
  const text = stderr.trim() || `merman-cli exited ${exitCode}`
  return text.length > MAX_ERROR_CHARS ? `${text.slice(0, MAX_ERROR_CHARS)}…` : text
}

/** Draws `source` to the PNG `out`; undefined when it drew, else merman's message. */
async function drawPng($: EngineInterface, bin: string, source: string, out: string): Promise<string | undefined> {
  try {
    const { exitCode, stderr } = await $.process.run([bin, ...RENDER_FLAGS, ...THEME_FLAGS, '-o', out, '-'], {
      stdin: source,
      timeoutMs: RENDER_TIMEOUT_MS,
    })
    return exitCode === 0 ? undefined : mermanError(stderr, exitCode)
  } catch (error) {
    return messageOf(error)
  }
}

const SHORT_TIMEOUT_MS = 10_000

/** A runner of short commands for this call: mkdir, rm, and sips through the picture preparation. */
function shortRunner($: EngineInterface): Run {
  return (argv, timeoutMs = SHORT_TIMEOUT_MS) => $.process.run(argv, { timeoutMs })
}

type Draft = { source: string; orientation?: Orientation }

/** The drafts to draw: the source as written, then the turned one when the type has a direction. */
function draftsOf(source: string): Draft[] {
  const turned = turnedDiagram(source)
  if (turned === undefined) return [{ source }]
  return [
    { source, orientation: turned.writtenAs },
    { source: turned.source, orientation: turned.turnedAs },
  ]
}

/**
 * Draws every draft in the cache folder and fits each PNG to an Image's
 * byte limit. The first draft's failure is the call's error, merman's
 * message; a later draft that fails is left out.
 */
async function drawDiagram($: EngineInterface, bin: string, toolUseId: string, request: Request): Promise<DrawnDiagram | string> {
  const run = shortRunner($)
  const folder = await cacheFolder($)
  const made = await run(['mkdir', '-p', folder])
  if (made.exitCode !== 0) throw new Error(`could not make ${folder}: ${lastLine(made.stderr) ?? `exit ${made.exitCode}`}`)

  const stem = stemOf(toolUseId)
  const outcomes = await Promise.all(
    draftsOf(request.source).map(async ({ source, orientation }, index) => {
      const raw = `${folder}/${stem}-merman-${index}.png`
      const failure = await drawPng($, bin, source, raw)
      if (failure !== undefined) return failure
      try {
        const prepared = await preparePicture($, run, raw, `${folder}/${stem}-${index}.png`)
        return { ...prepared, ...(orientation ? { orientation } : {}) } satisfies DiagramDrawing
      } catch (error) {
        return messageOf(error)
      } finally {
        await run(['rm', '-f', raw]).catch(() => undefined)
      }
    }),
  )
  const [written] = outcomes
  if (typeof written === 'string' || written === undefined) return written ?? 'nothing was drawn'

  const drawings = outcomes.filter((outcome): outcome is DiagramDrawing => typeof outcome !== 'string')
  const drawn: DrawnDiagram = { ...(request.caption ? { caption: request.caption } : {}), drawings }
  await $.fs.write(recordPath(folder, toolUseId), JSON.stringify(drawn, null, 2))
  return drawn
}

const orientationWords = (orientation: Orientation) => orientation.replace(/-/g, ' ')

/** The line the model reads: that the diagram was drawn, which ways, and where its PNG is. */
function summaryOf({ drawings }: DrawnDiagram): string {
  const [written, turned] = drawings
  const ways = written?.orientation
    ? ` (as written: ${orientationWords(written.orientation)}${turned?.orientation ? `; also ${orientationWords(turned.orientation)}` : ''})`
    : ''
  return `Drew the diagram inline${ways}. PNG: ${written?.png}`
}

// --- The row -----------------------------------------------------------------

function isDrawnDiagram(value: unknown): value is DrawnDiagram {
  const record = value as Partial<DrawnDiagram> | null
  return typeof record === 'object' && record !== null && Array.isArray(record.drawings) && record.drawings.length > 0
}

async function readDrawn($: EngineInterface, toolUseId: string): Promise<DrawnDiagram | undefined> {
  try {
    const parsed: unknown = JSON.parse(await $.fs.read(recordPath(await cacheFolder($), toolUseId)))
    return isDrawnDiagram(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

type ViewInput = Pick<RenderInput, 'requestId'>

const viewOf = ($: EngineInterface, e: ViewInput) => read($, memberOf(DIAGRAM_VIEWS, e))

const changeView = ($: EngineInterface, e: ViewInput, change: (view: DiagramView) => DiagramView) =>
  update($, memberOf(DIAGRAM_VIEWS, e), change)

/** The drawing the row shows: the person's choice, else the best fit. */
export function shownDrawing(drawings: readonly DiagramDrawing[], view: DiagramView, viewport: RenderViewport | undefined): number {
  const chosen = view.chosenDrawing
  return chosen >= 0 && chosen < drawings.length ? chosen : bestFit(drawings, viewport)
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * A `mermaid` tool Claude calls with diagram source; it draws the diagram
 * as a PNG with merman-cli in the tool's own result row.
 *
 * A flowchart, state, class or ER diagram is drawn both as written and
 * turned the other way, and the row shows the drawing that fills the
 * conversation area best; a button switches to the other. The PNGs and a
 * record of the call stay in the cache folder under the call's
 * tool_use_id, so the row draws again after a resume. A diagram merman
 * refuses comes back to the model as an error with merman's message.
 *
 * `startMermaidTool` runs once the session has started.
 */
export function registerMermaidTool(on: On, mermanBin: (pluginRoot: string) => string) {
  on('tool.call', { tool: MERMAID_PATTERN }, async ($, e) => {
    const request = requestOf(e as Record<string, unknown>)
    if (typeof request === 'string') return { deny: request }

    const drawn = await drawDiagram($, mermanBin($.plugin.root), e.tool_use_id, request)
    if (typeof drawn === 'string') return { deny: `merman could not draw the diagram: ${drawn}` }
    return { result: summaryOf(drawn) }
  }).catch((_$, _e, next) => ({ deny: `mermaid failed: ${next.error.message ?? next.error.kind}` }))

  on('ui.render', { component: 'ToolResult', props: { tool: MERMAID_TOOL } }, async ($, e, next) => {
    if (e.props.isErrored) return next(e)
    const drawn = await readDrawn($, e.props.tool_use_id)
    if (drawn === undefined) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const view = await viewOf($, e)
    const index = shownDrawing(drawn.drawings, view, e.viewport)
    const drawing = drawn.drawings[index]
    if (drawing === undefined) return next(e)

    if (e.surface !== 'terminal') {
      return (
        <Box flexDirection="column">
          {drawn.caption ? <Text>{drawn.caption}</Text> : null}
          <Text dimColor>{drawing.png}</Text>
        </Box>
      )
    }

    const { Button, Image, Link } = $.ui.resolve(e)
    const id = e.props.tool_use_id
    const base64 = await pngOf($, drawing.png)
    if (base64 === undefined) return <Text color="red">{`${fileName(drawing.png)}: the drawn diagram is gone from the cache`}</Text>

    const { columns, rows } = diagramCells(drawing, availableBox(e.viewport))
    const other = drawn.drawings.length > 1 ? (index + 1) % drawn.drawings.length : undefined
    const otherWay = other === undefined ? undefined : drawn.drawings[other]?.orientation
    return (
      <Box flexDirection="column">
        {drawn.caption ? <Text>{drawn.caption}</Text> : null}
        {view.isHidden ? null : (
          <Image key={`mermaid:image:${id}:${index}`} source={{ png: base64 }} columns={columns} rows={rows} alt={drawn.caption ?? 'mermaid diagram'} />
        )}
        <Box flexDirection="row">
          <Link href={fileUrl(drawing.png)}>
            <Text underline color={LINK_COLOR}>
              {fileName(drawing.png)}
            </Text>
            <Text color={LINK_COLOR}> ↗</Text>
          </Link>
          <Box flexDirection="row" columnGap={1} marginLeft={2}>
            <Button
              key={`mermaid:hide:${id}`}
              label={view.isHidden ? 'Show' : 'Hide'}
              onPress={() => changeView($, e, current => ({ ...current, isHidden: !current.isHidden }))}
            />
            {other === undefined || otherWay === undefined ? null : (
              <Button
                key={`mermaid:turn:${id}`}
                label={capitalized(orientationWords(otherWay))}
                onPress={() => changeView($, e, current => ({ ...current, chosenDrawing: other }))}
              />
            )}
          </Box>
        </Box>
      </Box>
    )
  })
}

/** Whether merman-cli runs: its version line names it. */
async function mermanRuns($: EngineInterface, bin: string): Promise<boolean> {
  try {
    const { exitCode, stdout } = await $.process.run([bin, '--version'], { timeoutMs: CHECK_TIMEOUT_MS })
    return exitCode === 0 && /merman/i.test(stdout)
  } catch {
    return false
  }
}

/**
 * Registers the tool where merman-cli and sips both run: merman draws the
 * PNG, and sips fits it to the Image limit.
 */
export async function startMermaidTool($: EngineInterface, bin: string) {
  const [canFit, canDraw] = await Promise.all([hasSips($), mermanRuns($, bin)])
  if (!canFit || !canDraw) {
    const missing = canFit ? 'merman-cli does not run' : 'sips is not on this machine'
    $.ui.log(`sc-mods: ${missing}, so mermaid is not registered`, { to: 'debug' })
    return
  }
  try {
    await $.tool.register({ name: 'mermaid', description: TOOL_DESCRIPTION, inputSchema: INPUT_SCHEMA, isDeferred: false })
  } catch (error) {
    $.ui.log(`sc-mods: could not register mermaid: ${messageOf(error)}`, { to: 'debug' })
  }
}
