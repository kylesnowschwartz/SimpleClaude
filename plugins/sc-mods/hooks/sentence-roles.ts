// A plain sentence in parts: what each word or phrase tells the reader, found
// by local rules in priority order, with no model and no network.

/** What a part of a sentence tells the reader. */
export type SentenceRole =
  | 'plain'
  | 'heading'
  | 'path'
  | 'symbol'
  | 'command'
  | 'metric'
  | 'focus'
  | 'action'
  | 'pivot'
  | 'risk'
  | 'question'

/** One part of a sentence and what it tells the reader. */
export type SentenceSpan = { text: string; role: SentenceRole }

type ClaimedRange = { start: number; end: number; role: SentenceRole }
type WordBudget = { count: number }

const STOPWORDS = new Set<string>([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'so', 'as', 'at', 'by', 'for',
  'from', 'in', 'into', 'of', 'on', 'to', 'up', 'out', 'off', 'over', 'under',
  'with', 'about', 'after', 'before', 'between', 'during', 'through', 'without',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should',
  'may', 'might', 'must', 'not', 'no', 'nor', 'yes',
  'i', 'me', 'my', 'we', 'us', 'our', 'you', 'your', 'he', 'him', 'his',
  'she', 'her', 'it', 'its', 'they', 'them', 'their',
  'this', 'that', 'these', 'those', 'here', 'there', 'where', 'when', 'why',
  'how', 'what', 'which', 'who', 'whom', 'whose',
  'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such',
  'than', 'then', 'too', 'very', 'just', 'also', 'only', 'still', 'even',
  'now', 'well', 'back', 'way', 'much', 'many', 'same', 'own', 'already',
  'really', 'quite', 'rather', 'enough', 'around', 'while', 'since', 'until',
  'either', 'neither', 'whether', 'though', 'although', 'because', 'however',
  'get', 'gets', 'got', 'make', 'makes', 'made', 'use', 'uses', 'used', 'using',
  'need', 'needs', 'want', 'wants', 'see', 'sees', 'look', 'looks', 'think',
  'know', 'take', 'takes', 'give', 'gives', 'go', 'goes', 'going', 'come',
  'comes', 'let', 'lets', 'put', 'puts', 'say', 'says', 'said', 'try', 'tries',
  'trying', 'work', 'works', 'working', 'thing', 'things', 'something',
  'anything', 'nothing', 'everything', 'maybe', 'probably', 'like', 'new',
  'old', 'good', 'bad', 'one', 'two', 'three', 'part', 'case', 'point', 'time',
  'line', 'lines', 'file', 'files', 'code', 'text', 'value', 'values', 'state',
])

const ACTION_VERBS = new Set<string>([
  'save', 'saving', 'saved',
  'restore', 'restoring', 'restored',
  'promote', 'promoting', 'promoted',
  'demote', 'demoting',
  'replace', 'replacing', 'replaced',
  'wrap', 'wrapping', 'unwrap',
  'mount', 'unmount', 'remount',
  'render', 'rendering', 'rerender',
  'invalidate', 'invalidating',
  'flush', 'flushing',
  'trim', 'trimming', 'cap', 'capping', 'clamp', 'clamping',
  'merge', 'merging', 'split', 'splitting',
  'parse', 'parsing', 'normalize', 'normalizing', 'validate', 'validating',
  'serialize', 'persist', 'persisting', 'persisted',
  'cache', 'caching', 'enqueue', 'enqueuing', 'debounce', 'throttle',
  'abort', 'cancel', 'clear', 'reset', 'rebuild', 'reconstruct',
  'sync', 'swap', 'swapping', 'toggle', 'toggling',
  'expand', 'collapse', 'focus', 'scroll',
  'attach', 'detach', 'inject', 'extract',
  'compute', 'score', 'filter', 'sort', 'dedupe', 'deduplicate',
  'refactor', 'migrate', 'patch', 'fix', 'fixing',
  'guard', 'check', 'verify', 'test', 'inspect',
  'read', 'write', 'edit', 'update', 'delete', 'remove', 'add', 'create',
  'wire', 'bind', 'hook', 'emit', 'dispatch', 'handle', 'route',
  'preserve', 'keep', 'drop', 'skip', 'avoid', 'prevent',
  'defer', 'schedule', 'trigger', 'notify', 'track', 'capture', 'pass',
])

const CONNECTOR_WORDS = new Set<string>([
  'the', 'a', 'an', 'it', 'its', 'this', 'that', 'to', 'into', 'on', 'in',
  'from', 'for', 'with', 'of',
])

const URL_RE = /https?:\/\/[^\s)>"'`]+/g
const HEADING_RE = /\*\*[^*\n]+?\*\*/g
const BACKTICK_RE = /`[^`\n]+`/g
// Dotted chains such as `a.b.c`, and a name followed by `(`.
const DOTTED_OR_CALL_RE =
  /(?<![A-Za-z0-9_./~-])(?:[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)+|[A-Za-z_$][A-Za-z0-9_$]*(?=\())/g
const SLASH_CMD_RE =
  /(?<![A-Za-z0-9_./~:-])\/[a-z][a-z0-9-]{1,32}(?![A-Za-z0-9_/-]|\.[A-Za-z0-9])/g
const TOOL_CMD_RE =
  /(?<![A-Za-z0-9_./~-])(?:bash|read|edit|write|grep|find|ls|rg|tsc|git|npm|Agent|codemode|ask_user|SendMessage)(?![A-Za-z0-9_/-]|\.[A-Za-z0-9_]|\()/g
// A path in linear time: no nested quantifiers that overlap.
const PATH_RE =
  /(?<![A-Za-z0-9_:@/-])(?:~\/|\.\.?\/|\/[A-Za-z0-9_.-]+\/|[A-Za-z0-9_.-]+\/)[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\/?(?![A-Za-z0-9_./-])/g
const BARE_FILE_RE =
  /(?<![A-Za-z0-9_./~-])[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|yml|yaml|toml|sh|css|html|py|go|rs|sql|txt)(?![A-Za-z0-9_.-])/g
// camelCase, PascalCase with a second capital, and snake_case names.
const TECH_IDENT_RE =
  /(?<![A-Za-z0-9_./~-])(?:[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*|[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+)(?![A-Za-z0-9_])/g
// Timings, ratios, percentages, and a number with a unit or a counted noun.
const METRIC_RE =
  /(?<![A-Za-z0-9_./~-])\d+(?:,\d{3})*(?:\.\d+)?(?:\/\d+(?:,\d{3})*(?:\.\d+)?|%|(?:ms|us|µs|ns|s|m|h|fps|hz|khz|mhz|ghz|kb|mb|gb|tb|b|px|em|rem|ch|cols|rows|k|M|x)\b|\s+(?:ms|seconds?|sec|minutes?|min|hours?|hrs?|days?|bytes?|lines?|files?|words?|tokens?|spans?|items?|tests?|passes?|failures?|errors?|warnings?|roles?|panels?|slots?|tabs?|columns?|cols|rows|chars?|characters?|entries?|chunks?|blocks?|languages?|collapsed|expanded|active|pending|queued|cached|remaining|hidden|matched|skipped|passed|failed)\b)(?![A-Za-z0-9_./-])/gi
// Words that turn the line of thought, phrases before single words.
const PIVOT_RE =
  /\b(?:A better pattern|Instead of|only if|Rather than|On the other hand|In other words|Wait|Because|However|Actually|Otherwise|Therefore|Unless|First,|Next,|Finally,|Note:)(?![A-Za-z0-9_])/gi
// Failure and cost phrases, then single failure words.
const RISK_MULTI_RE =
  /\b(?:permanently mutates|never reopens|hundreds of milliseconds|burn tokens|infinite loop|race condition|memory leak|silently drops|silently fails|breaks silently|never terminates|hangs forever|out of sync|stale state|data loss|still broken|still fails)\b/gi
const RISK_SINGLE_RE =
  /\b(?:(?:permanently|silently|never|accidentally)\s+)?(?:regression|regressions|ignores|ignored|breaks|broken|fails|failed|failure|bug|bugs|error|errors|conflict|conflicts|stuck|blocker|blockers|missing|crash|crashes|corrupts|corrupted|overflow|timeout|deadlock|clobbers|clobbering|leaks|mutates)\b/gi
// Guesses and doubt.
const QUESTION_RE =
  /\b(?:if we|not sure|might be|could be|may be|maybe|might|probably|possibly|assuming|hypothesis|hypothesize|unclear|unknown|whether|wonder|wondering|suspect|suspecting|likely|unlikely|presumably|perhaps|unsure)(?![A-Za-z0-9_])/gi

function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

function isRangeFree(mask: Uint8Array, start: number, end: number): boolean {
  if (start < 0 || end > mask.length || start >= end) return false
  for (let i = start; i < end; i++) {
    if (mask[i] !== 0) return false
  }
  return true
}

function claimRange(mask: Uint8Array, ranges: ClaimedRange[], start: number, end: number, role: SentenceRole): boolean {
  if (!isRangeFree(mask, start, end)) return false
  for (let i = start; i < end; i++) mask[i] = 1
  ranges.push({ start, end, role })
  return true
}

/** `pos` moved past a balanced argument list such as `(true)` or `(a, b(1))`, or left as is. */
function extendBalancedParens(line: string, pos: number, maxLen = 48): number {
  if (line[pos] !== '(') return pos
  let depth = 0
  const limit = Math.min(line.length, pos + maxLen)
  for (let i = pos; i < limit; i++) {
    const ch = line[i]
    if (ch === '\n') return pos
    if (ch === '(') depth++
    else if (ch === ')') {
      depth--
      if (depth === 0) return i + 1
    }
  }
  return pos
}

/** Marks URLs so no later rule cuts one into paths or risks. */
function protectUrls(line: string, mask: Uint8Array): void {
  URL_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = URL_RE.exec(line)) !== null) {
    const end = m.index + m[0].length
    for (let i = m.index; i < end; i++) {
      if (mask[i] === 0) mask[i] = 2
    }
  }
}

/** Claims each match of `re` as `role`, within `maxWords` when given. */
function claimMatches(line: string, re: RegExp, role: SentenceRole, mask: Uint8Array, ranges: ClaimedRange[], used: WordBudget, maxWords?: number): void {
  re.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(line)) !== null) {
    const w = countWords(m[0])
    if (maxWords !== undefined && used.count + w > maxWords) continue
    if (claimRange(mask, ranges, m.index, m.index + m[0].length, role)) used.count += w
  }
}

function claimHeadings(line: string, mask: Uint8Array, ranges: ClaimedRange[]): void {
  HEADING_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = HEADING_RE.exec(line)) !== null) claimRange(mask, ranges, m.index, m.index + m[0].length, 'heading')
}

function claimBackticks(line: string, mask: Uint8Array, ranges: ClaimedRange[]): void {
  BACKTICK_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = BACKTICK_RE.exec(line)) !== null) claimRange(mask, ranges, m.index, m.index + m[0].length, 'symbol')
}

function claimPaths(line: string, mask: Uint8Array, ranges: ClaimedRange[], used: WordBudget): void {
  PATH_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = PATH_RE.exec(line)) !== null) {
    // A number ratio such as 35/35 is no path.
    if (/^\d+(?:\/\d+)+$/.test(m[0])) continue
    if (claimRange(mask, ranges, m.index, m.index + m[0].length, 'path')) used.count += countWords(m[0])
  }
  claimMatches(line, BARE_FILE_RE, 'path', mask, ranges, used)
}

function claimCommands(line: string, mask: Uint8Array, ranges: ClaimedRange[], maxToolWords: number, used: WordBudget): void {
  // Slash commands take no budget; tool names do.
  claimMatches(line, SLASH_CMD_RE, 'command', mask, ranges, used)
  claimMatches(line, TOOL_CMD_RE, 'command', mask, ranges, used, maxToolWords)
}

function claimSymbols(line: string, mask: Uint8Array, ranges: ClaimedRange[], used: WordBudget): void {
  DOTTED_OR_CALL_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = DOTTED_OR_CALL_RE.exec(line)) !== null) {
    const start = m.index
    let end = start + m[0].length
    // Chained calls and members such as a.b(1).c(2).
    while (end < line.length) {
      if (line[end] === '(') {
        const afterParen = extendBalancedParens(line, end)
        if (afterParen === end) break
        end = afterParen
      } else if (line[end] === '.' && /[A-Za-z_$]/.test(line[end + 1] ?? '')) {
        let j = end + 1
        while (j < line.length && /[A-Za-z0-9_$]/.test(line[j]!)) j++
        end = j
      } else {
        break
      }
    }
    // A plain word before an unbalanced `(` is no symbol.
    if (end === start + m[0].length && !m[0].includes('.')) continue
    if (claimRange(mask, ranges, start, end, 'symbol')) used.count += countWords(line.slice(start, end))
  }
  claimMatches(line, TECH_IDENT_RE, 'symbol', mask, ranges, used)
}

type WordToken = { text: string; lower: string; start: number; end: number; score: number; isAction: boolean }

/** How much a word tells the reader, and whether it is an action verb. */
function scoreWord(word: string, lower: string): { score: number; isAction: boolean } {
  if (word.length <= 1) return { score: 0, isAction: false }
  if (ACTION_VERBS.has(lower)) return { score: 2.6, isAction: true }
  if (STOPWORDS.has(lower)) return { score: 0, isAction: false }
  let score = 0
  if (word.includes('-') && word.length >= 5) score += 2.8
  else if (/^[A-Z]{2,6}$/.test(word)) score += 2.6
  else if (/\d/.test(word)) score += 1.6
  else if (word.length >= 9) score += 2.4
  else if (word.length >= 6) score += 1.6 + (word.length - 6) * 0.2
  else if (word.length >= 4) score += 1.1
  else score += 0.4
  return { score, isAction: false }
}

type SalienceCandidate = { start: number; end: number; role: 'focus' | 'action'; score: number; wordCount: number }

/** Claims the highest-scoring action phrases and key-term runs left free, within `budget` words in all. */
function claimSalienceChunks(line: string, mask: Uint8Array, ranges: ClaimedRange[], budget: number, used: WordBudget): void {
  if (used.count >= budget) return
  const tokens: WordToken[] = []
  const tokenRe = /[A-Za-z0-9][A-Za-z0-9'-]*/g
  let m: RegExpExecArray | null
  while ((m = tokenRe.exec(line)) !== null) {
    const start = m.index
    const end = start + m[0].length
    if (!isRangeFree(mask, start, end)) continue
    const text = m[0]
    const lower = text.toLowerCase()
    tokens.push({ text, lower, start, end, ...scoreWord(text, lower) })
  }
  if (tokens.length === 0) return

  const candidates: SalienceCandidate[] = []
  const isAdjacent = (a: WordToken, b: WordToken) => line.slice(a.end, b.start) === ' '

  let i = 0
  while (i < tokens.length) {
    const tok = tokens[i]!
    // An action verb and a short object, 1 to 3 words: "restore it", "save prevExpanded".
    if (tok.isAction) {
      let endIdx = i
      let totalScore = tok.score
      if (i + 1 < tokens.length && isAdjacent(tok, tokens[i + 1]!)) {
        const next = tokens[i + 1]!
        if (next.lower === 'it' || next.lower === 'them') {
          endIdx = i + 1
          totalScore += 1.0
        } else if (CONNECTOR_WORDS.has(next.lower)) {
          if (i + 2 < tokens.length && isAdjacent(next, tokens[i + 2]!) && tokens[i + 2]!.score >= 1.1) {
            endIdx = i + 2
            totalScore += tokens[i + 2]!.score
          }
        } else if (next.score >= 1.1) {
          endIdx = i + 1
          totalScore += next.score
          if (i + 2 < tokens.length && isAdjacent(next, tokens[i + 2]!) && tokens[i + 2]!.score >= 1.4 && !tokens[i + 2]!.isAction) {
            endIdx = i + 2
            totalScore += tokens[i + 2]!.score
          }
        }
      }
      const wordCount = endIdx - i + 1
      candidates.push({ start: tok.start, end: tokens[endIdx]!.end, role: 'action', score: totalScore + (wordCount > 1 ? 0.8 : 0), wordCount })
      i = endIdx + 1
      continue
    }
    // Adjacent key words, 1 to 3: "named slots", "phrase chunking".
    if (tok.score >= 1.1) {
      let endIdx = i
      let totalScore = tok.score
      while (
        endIdx + 1 < tokens.length &&
        endIdx - i + 1 < 3 &&
        isAdjacent(tokens[endIdx]!, tokens[endIdx + 1]!) &&
        tokens[endIdx + 1]!.score >= 1.1 &&
        !tokens[endIdx + 1]!.isAction
      ) {
        endIdx++
        totalScore += tokens[endIdx]!.score
      }
      const wordCount = endIdx - i + 1
      // A single word counts only when it scores high.
      if (wordCount >= 2 || tok.score >= 2.1) {
        candidates.push({ start: tok.start, end: tokens[endIdx]!.end, role: 'focus', score: totalScore / Math.sqrt(wordCount) + (wordCount >= 2 ? 0.5 : 0), wordCount })
      }
      i = endIdx + 1
      continue
    }
    i++
  }

  candidates.sort((a, b) => b.score - a.score || a.start - b.start)
  for (const cand of candidates) {
    if (used.count + cand.wordCount > budget) continue
    if (claimRange(mask, ranges, cand.start, cand.end, cand.role)) used.count += cand.wordCount
    if (used.count >= budget) break
  }
}

/** The line in spans, every character in one, neighbours of one role joined. */
function spansOf(line: string, ranges: ClaimedRange[]): SentenceSpan[] {
  if (line.length === 0) return []
  if (ranges.length === 0) return [{ role: 'plain', text: line }]
  ranges.sort((a, b) => a.start - b.start)
  const out: SentenceSpan[] = []
  const push = (role: SentenceRole, text: string) => {
    if (!text) return
    const prev = out.at(-1)
    if (prev && prev.role === role) prev.text += text
    else out.push({ role, text })
  }
  let cursor = 0
  for (const r of ranges) {
    if (r.start < cursor) continue
    if (r.start > cursor) push('plain', line.slice(cursor, r.start))
    push(r.role, line.slice(r.start, r.end))
    cursor = r.end
  }
  if (cursor < line.length) push('plain', line.slice(cursor))
  return out
}

/**
 * The line in spans by what each part tells the reader, their texts joined
 * giving the line back. Rules claim parts in this order, each only from what
 * is left: `**headings**`, backtick code, paths and file names, slash
 * commands and tool names, dotted, call and camelCase names, numbers with
 * units, turning words, failure words, doubt words, then the highest-scoring
 * action phrases and key terms. Tool names, numbers, turning, failure and
 * doubt words stop once about a third of the words are claimed, and action
 * phrases and key terms once about a quarter are. A line
 * holding ANSI escapes is one plain span.
 */
export function sentenceRoles(line: string): SentenceSpan[] {
  if (line.length === 0) return []
  if (line.includes('\x1b[')) return [{ role: 'plain', text: line }]

  const mask = new Uint8Array(line.length)
  const ranges: ClaimedRange[] = []
  const totalWords = countWords(line)
  const maxSalienceBudget = totalWords <= 4 ? Math.min(2, totalWords) : Math.max(2, Math.floor(totalWords * 0.28))
  const maxHardBudget = totalWords <= 4 ? totalWords : Math.max(3, Math.floor(totalWords * 0.35))

  protectUrls(line, mask)
  claimHeadings(line, mask, ranges)
  claimBackticks(line, mask, ranges)
  const used: WordBudget = { count: ranges.reduce((sum, r) => sum + countWords(line.slice(r.start, r.end)), 0) }
  claimPaths(line, mask, ranges, used)
  claimCommands(line, mask, ranges, maxHardBudget, used)
  claimSymbols(line, mask, ranges, used)
  claimMatches(line, METRIC_RE, 'metric', mask, ranges, used, maxHardBudget)
  claimMatches(line, PIVOT_RE, 'pivot', mask, ranges, used, maxHardBudget)
  claimMatches(line, RISK_MULTI_RE, 'risk', mask, ranges, used, maxHardBudget)
  claimMatches(line, RISK_SINGLE_RE, 'risk', mask, ranges, used, maxHardBudget)
  claimMatches(line, QUESTION_RE, 'question', mask, ranges, used, maxHardBudget)
  claimSalienceChunks(line, mask, ranges, maxSalienceBudget, used)
  return spansOf(line, ranges)
}
