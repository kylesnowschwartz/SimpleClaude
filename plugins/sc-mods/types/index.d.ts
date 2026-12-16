/** The view's place among the prompts, as the band shows it: `Turn 2/5`, or '' with none known. */
export type PromptPosition = string

/** How large a `show_image` row draws its pictures. */
export type ImageSize = 'small' | 'medium' | 'large'

/** How one picture of a `show_image` row is drawn: hidden, and the size picked with its size button, or '' for the call's size. */
export type PictureView = { isHidden: boolean; size: ImageSize | '' }

/** Each picture's view in one `show_image` row, keyed by its tool_use_id, by the picture's index; a picture not in it is shown at the call's size. */
export type PictureViews = Record<string, PictureView>

/**
 * How one `mermaid` row is drawn: hidden, and the drawing the person picked
 * with the direction button, by its index in the call's record, or -1 for the
 * drawing that fits the view best.
 */
export type DiagramView = { isHidden: boolean; chosenDrawing: number }

/**
 * Where a call the tool drawer holds stands: still running, finished, ended
 * in an error, declined at the permission dialog (or refused by a hook), or
 * interrupted by Esc or an abort, or moved to the background (ctrl+b,
 * `run_in_background`, or its timeout), where it runs on.
 */
export type HeldCallStatus = 'running' | 'done' | 'error' | 'declined' | 'interrupted' | 'background'

/**
 * One shell command the tool drawer holds in place of its transcript rows.
 * `promptId` is the person's prompt the call ran under, or '' when none was
 * known. `output` is the last lines of stdout then stderr (or the error
 * text), each cut to a length; `outputLineCount` counts every line the call
 * printed. `backgroundTaskId` names the background task a call moved to, or
 * is ''. `durationMs` is 0 while it runs, and -1 for a call read back from
 * the conversation, whose timing is not stored. `description` is the first
 * line of the call's plain-language description, or '' when it has none; a
 * collapsed card shows it in place of the command, and an opened call still
 * shows the full command.
 */
export type HeldCall = {
  id: string
  promptId: string
  command: string
  description: string
  status: HeldCallStatus
  startedAt: number
  durationMs: number
  output: string[]
  outputLineCount: number
  backgroundTaskId: string
}

/** Which calls the drawer lists: those of the prompt the arrows are on, or every one. */
export type DrawerScope = 'turn' | 'all'

/**
 * How the tool drawer shows. `isOn` false gives every row back to the
 * transcript and hides the drawer; `isSetByHand` is true once the person has
 * opened or closed it, so a new prompt's first call leaves it as it is.
 * `opened` is the id of the call whose command and output show in place of
 * the list, or '' for the list; `top` is the first of that call's rows in view.
 */
export type DrawerView = { isOn: boolean; isOpen: boolean; isSetByHand: boolean; scope: DrawerScope; opened: string; top: number }

declare module 'claude-code' {
  interface PluginState {
    'sc-mods': {
      promptPosition: PromptPosition
      pictureViews: StateFamily<PictureViews>
      diagramViews: StateFamily<DiagramView>
      heldCalls: Shaped<HeldCall[]>
      drawerView: Shaped<DrawerView>
      drawerClock: number
      otherBandRows: number
    }
  }
}
