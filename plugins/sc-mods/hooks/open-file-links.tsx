import type { EngineInterface, On, RenderElement, RenderNode } from 'claude-code'
import { candidatePaths, linkFilePaths, parseFileHref, type LinkedFile } from './file-links'

// A text file holds no NUL byte in its first SAMPLE_BYTES.
const SAMPLE_BYTES = 8192
// Enough for every path of a long session; replies redraw often.
const MAX_CHECKED_PATHS = 500

/** Whether each path is a text file, checked or under way; past MAX_CHECKED_PATHS the oldest goes. */
const checkedPaths = new Map<string, Promise<boolean>>()

async function checkTextFile($: EngineInterface, path: string): Promise<boolean> {
  try {
    const stat = await $.fs.stat(path)
    if (stat.kind !== 'file') return false
    if (stat.size === 0) return true
    const { base64 } = (await $.fs.read(path, { as: 'bytes', length: SAMPLE_BYTES })) as { base64: string }
    return !atob(base64).includes("\0")
  } catch {
    return false
  }
}

function isTextFile($: EngineInterface, path: string): Promise<boolean> {
  const known = checkedPaths.get(path)
  if (known) return known
  const check = checkTextFile($, path)
  checkedPaths.set(path, check)
  if (checkedPaths.size > MAX_CHECKED_PATHS) {
    // A Map iterates in insertion order, so its first key is the oldest.
    const [oldest] = checkedPaths.keys()
    if (oldest !== undefined) checkedPaths.delete(oldest)
  }
  return check
}

/** Whether `next(e)` answered the engine's own drawing, not a tree a hook beneath drew. */
const isEngineDrawing = (drawn: RenderNode) => typeof drawn === 'object' && drawn !== null && drawn.type === 'engine'

/** A Markdown leaf whose links the surface opens: one no plugin answers presses for. */
const isPlainMarkdown = (node: RenderElement): node is Extract<RenderElement, { type: 'Markdown' }> =>
  node.type === 'Markdown' && !('press' in node)

/**
 * The tree with each plain Markdown leaf passed to `relink`. Every other node,
 * and a Markdown whose links another plugin answers, stays as it is.
 */
function relinkTree(node: RenderNode, relink: (text: string) => RenderNode | undefined): RenderNode {
  if (typeof node !== 'object' || node === null) return node
  if (isPlainMarkdown(node)) return relink(node.props.text) ?? node
  const children = (node as { children?: RenderNode[] }).children
  if (!Array.isArray(children)) return node
  return { ...node, children: children.map(child => relinkTree(child, relink)) } as RenderElement
}

const lastLine = (text: string) => text.trim().split('\n').pop() || 'no reason given'

/**
 * Opens the file in the terminal editor ($VISUAL, $EDITOR, else nvim) in a new
 * tmux window after the window of `pane`, on the file's line when it has one.
 */
export async function openInEditor($: EngineInterface, file: LinkedFile, pane: string) {
  const editor = (await $.env.get('VISUAL')) || (await $.env.get('EDITOR')) || 'nvim'
  // `sh -c` splits an editor setting that carries flags; the path stays one argument.
  const command = file.line
    ? ['sh', '-c', `exec ${editor} "+$2" "$1"`, 'sh', file.path, file.line]
    : ['sh', '-c', `exec ${editor} "$1"`, 'sh', file.path]
  const dir = file.path.slice(0, file.path.lastIndexOf('/')) || '/'

  let reason: string
  try {
    // `new-window -t` takes a window, so the pane's window is looked up first.
    const lookup = await $.process.run(['tmux', 'display-message', '-p', '-t', pane, '#{window_id}'])
    const window = lookup.stdout.trim()
    if (lookup.exitCode === 0 && window) {
      const opened = await $.process.run(['tmux', 'new-window', '-a', '-t', window, '-c', dir, ...command])
      if (opened.exitCode === 0) return
      reason = lastLine(opened.stderr)
    } else {
      reason = lookup.exitCode === 0 ? 'tmux did not name the window' : lastLine(lookup.stderr)
    }
  } catch (error) {
    reason = error instanceof Error ? error.message : String(error)
  }
  $.ui.toast(`Could not open ${file.path}: tmux said "${reason}"`)
}

/**
 * Makes the file paths in Claude's replies clickable in the fullscreen
 * terminal inside tmux: a plain click on one opens the file in the terminal
 * editor in a new tmux window, at the line when the path ends in `:<line>`.
 *
 * Register it beneath any hook that rewrites the reply's text, so it links
 * the text those hooks pass on. A tree a hook beneath drew is kept, with
 * each of its plain Markdown blocks drawn again with its paths linked.
 */
export function registerFileLinks(on: On) {
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isSummary) return next(e)
    // A host that does not answer the lookup is treated as outside tmux.
    const pane = await $.env.get('TMUX_PANE').catch(() => undefined)
    if (!pane) return next(e)

    const drawn = await next(e)
    const [cwd, home] = await Promise.all([$.session.cwd(), $.env.get('HOME')])
    const { Box, Markdown, Text } = $.ui.resolve(e)

    /** The markdown drawn with its file paths pressable; undefined when it names no text file. */
    const linkedMarkdown = async (markdown: string, key?: string) => {
      const paths = candidatePaths(markdown, cwd, home ?? '')
      const textFiles = new Set<string>()
      await Promise.all(paths.map(async path => (await isTextFile($, path)) && textFiles.add(path)))
      const linked = linkFilePaths(markdown, { cwd, home: home ?? '', isTextFile: path => textFiles.has(path) })
      if (linked.hrefs.length === 0) return undefined
      return (
        <Markdown
          key={key}
          text={linked.text}
          pressableLinks={linked.hrefs}
          onLinkPress={link => {
            const file = parseFileHref(link.href)
            return file ? openInEditor($, file, pane) : undefined
          }}
        />
      )
    }

    // A hook beneath that drew its own tree (cc-stretch draws each reply) keeps it;
    // only its plain Markdown blocks are drawn again with their paths linked.
    if (!isEngineDrawing(drawn)) {
      const texts: string[] = []
      relinkTree(drawn, text => (texts.push(text), undefined))
      if (texts.length === 0) return drawn
      const drawnAgain = new Map<string, RenderNode | undefined>()
      await Promise.all(texts.map(async (text, i) => drawnAgain.set(text, await linkedMarkdown(text, `file-links:${e.requestId}:${i}`))))
      return relinkTree(drawn, text => drawnAgain.get(text))
    }

    const markdown = await linkedMarkdown(e.props.text, `file-links:${e.requestId}`)
    if (!markdown) return drawn
    return (
      <Box flexDirection="row">
        <Text>{e.props.isFirstOfReply ? '⏺ ' : '  '}</Text>
        <Box flexDirection="column" flexShrink={1}>
          {markdown}
        </Box>
      </Box>
    )
  })
}
