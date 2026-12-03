/**
 * Finds the file paths in a reply's markdown and writes each as a markdown
 * link to a `file:` URL, so a click on it can open the file. Pure text work:
 * the caller says which paths are existing text files.
 */

/** Where relative and `~/` paths resolve, and which absolute paths are text files. */
export type LinkConditions = {
  cwd: string
  home: string
  isTextFile: (path: string) => boolean
}

/** The markdown with its file paths linked, and every confirmed `file:` href in it. */
export type LinkedText = { text: string; hrefs: string[] }

/** The file a `file:` href names, with the line the editor starts on, if any. */
export type LinkedFile = { path: string; line?: string }

// In order: a markdown link, an autolink, a URL, a code span, a bare path.
const TOKEN = new RegExp(
  [
    /\[[^\]\n]*\]\(([^)\s]+)\)/.source,
    /<[^>\s]+>/.source,
    /[a-zA-Z][\w+.-]*:\/\/[^\s)]+/.source,
    /(`+)([^`\n]+?)\2/.source,
    /(?<![\w/~.:@+-])((?:~\/|\/)?[\w.@+-]+(?:\/[\w.@+-]+)*)((?::\d+){1,2})?/.source,
  ].join('|'),
  'g',
)

// A code span's path may hold spaces and any character but a colon.
const PATH_WITH_LINE = /^([^:\s](?:[^:]*[^:\s])?)((?::\d+){1,2})?$/
const FENCE = /^ {0,3}(`{3,}|~{3,})/
const HAS_EXTENSION = /\.[A-Za-z0-9]+$/

/** The absolute path a written path names: `~/` under home, a relative one under cwd. */
export function resolvePath(written: string, cwd: string, home: string): string {
  const joined = written.startsWith('/') ? written : written.startsWith('~/') ? `${home}/${written.slice(2)}` : `${cwd}/${written}`
  const parts: string[] = []
  for (const part of joined.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return '/' + parts.join('/')
}

export function fileHref(path: string, line?: string): string {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `file://${encoded}${line ? `#L${line}` : ''}`
}

/** The file and line a `file:` href names; undefined for any other href or a malformed one. */
export function parseFileHref(href: string): LinkedFile | undefined {
  const match = /^file:\/\/(?:localhost)?(\/[^#?]*)(?:\?[^#]*)?(?:#L(\d+))?/.exec(href)
  if (!match?.[1]) return undefined
  try {
    const path = decodeURIComponent(match[1])
    return match[2] ? { path, line: match[2] } : { path }
  } catch {
    return undefined
  }
}

/** The file a written path names, when it is one the rules accept and the predicate confirms. */
function confirmedFile(written: string, conditions: LinkConditions): LinkedFile | undefined {
  const match = PATH_WITH_LINE.exec(written.trim())
  if (!match?.[1]) return undefined
  const [, pathPart, lineSuffix] = match
  const isRooted = pathPart.startsWith('/') || pathPart.startsWith('~/')
  if (!isRooted && !pathPart.includes('/') && !HAS_EXTENSION.test(pathPart)) return undefined

  const path = resolvePath(pathPart, conditions.cwd, conditions.home)
  if (!conditions.isTextFile(path)) return undefined
  const line = lineSuffix?.split(':')[1]
  return line ? { path, line } : { path }
}

function linkSegment(segment: string, conditions: LinkConditions, hrefs: string[]): string {
  return segment.replace(TOKEN, (token: string, linkHref?: string, _ticks?: string, codeSpan?: string, bare?: string, bareLine?: string) => {
    if (linkHref !== undefined) {
      const file = parseFileHref(linkHref)
      if (file && conditions.isTextFile(file.path)) hrefs.push(linkHref)
      return token
    }
    if (codeSpan !== undefined) {
      const file = confirmedFile(codeSpan, conditions)
      if (!file) return token
      const href = fileHref(file.path, file.line)
      hrefs.push(href)
      return `[${token}](${href})`
    }
    if (bare !== undefined) {
      // A sentence's full stop is not part of the path.
      const trimmed = bareLine ? bare : bare.replace(/\.+$/, '')
      const rest = token.slice(trimmed.length + (bareLine?.length ?? 0))
      const written = trimmed + (bareLine ?? '')
      const file = confirmedFile(written, conditions)
      if (!file) return token
      const href = fileHref(file.path, file.line)
      hrefs.push(href)
      return `[${written}](${href})${rest}`
    }
    return token
  })
}

/**
 * The markdown with each confirmed file path written as a link to its `file:`
 * URL, the line in a `#L<line>` fragment. Text in fenced code blocks, links,
 * autolinks and URLs stays as written.
 */
export function linkFilePaths(markdown: string, conditions: LinkConditions): LinkedText {
  const hrefs: string[] = []
  const lines = markdown.split('\n')
  const out: string[] = []
  let fence: string | undefined
  let prose: string[] = []
  const flush = () => {
    if (prose.length > 0) out.push(linkSegment(prose.join('\n'), conditions, hrefs))
    prose = []
  }

  for (const line of lines) {
    const marker = FENCE.exec(line)?.[1]
    if (fence !== undefined) {
      out.push(line)
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && /^(`+|~+)$/.test(line.trim())) fence = undefined
    } else if (marker) {
      flush()
      out.push(line)
      fence = marker
    } else {
      prose.push(line)
    }
  }
  flush()
  return { text: out.join('\n'), hrefs: [...new Set(hrefs)] }
}

/** Every absolute path the markdown's candidates name, for the caller to check. */
export function candidatePaths(markdown: string, cwd: string, home: string): string[] {
  const paths = new Set<string>()
  linkFilePaths(markdown, {
    cwd,
    home,
    isTextFile: path => {
      paths.add(path)
      return false
    },
  })
  return [...paths]
}
