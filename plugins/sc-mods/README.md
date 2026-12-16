# sc-mods

sc-mods is a Claude Code plugin that changes the terminal interface: it draws the [mermaid](https://mermaid.js.org) diagrams in Claude's replies as boxes and arrows, moves Claude's shell commands into a drawer above the prompt, and adds buttons to copy a reply and to jump between your prompts. Plugins that change the interface are called mods; see the [mods documentation](https://code.claude.com/docs/en/plugins/mods/overview).

![A Claude Code session with sc-mods: a mermaid flowchart drawn as boxes and arrows in a reply, a copy button under each reply, a Turn 2 line above the second prompt, and the tool drawer above the prompt listing three shell commands with one opened to show its output](docs/sc-mods.png)

## What it changes

| Feature | What you see |
|---|---|
| Mermaid diagrams | A mermaid code block in a reply is drawn as Unicode boxes and arrows. The model still sees the source. |
| Tool drawer | Claude's shell commands leave the conversation and list in a drawer above the prompt. Click a command to read its full output, which scrolls. |
| Prompt jump | `◀` and `▶` buttons scroll the conversation to your previous or next prompt. |
| Turn lines | A dashed `Turn N` line sits above each of your prompts after the first. |
| Copy a reply | A `⧉ copy` button under each reply copies its markdown. In the drawer, the same button copies an open command with its output. |
| File paths | A click on a file path in a reply opens the file in your editor in a new tmux window. |
| `show_image` tool | Claude can show picture files inline in the conversation. |
| `mermaid` tool | Claude can draw a mermaid diagram as a picture inline in the conversation. |

The [reference](docs/reference.md) describes each mod in full.

## Requirements

| Need | For |
|---|---|
| Claude Code in a terminal, in a version that supports mods | Every mod |
| Fullscreen layout (`/tui fullscreen`) | Prompt jump and file path clicks |
| macOS, or Linux with glibc, on arm64 or x86_64 | Mermaid drawing |
| `curl`, and `shasum` or `sha256sum` (on Linux also `xz`) | The one-time download of the diagram renderer |
| A [Nerd Font](https://www.nerdfonts.com) | The wrench icon in the tool drawer |
| tmux | File path clicks |
| macOS, and a terminal that draws pictures, such as Ghostty | The `show_image` and `mermaid` tools |

## Install

```bash
claude plugin marketplace add https://github.com/kylesnowschwartz/SimpleClaude
claude plugin install sc-mods@simpleclaude
```

Start a new session, or run `/reload-plugins` in an open one.

The plugin holds no diagram renderer. The first time a diagram needs drawing, the plugin downloads [merman](https://github.com/Latias94/merman), the program that draws the diagrams, for your machine from merman's GitHub releases, checks it against the sha256 pinned in [`bin/merman.pin`](bin/merman.pin), and keeps it in `${XDG_CACHE_HOME:-~/.cache}/sc-mods/`.

## Use

The mods work without a command. Ask Claude for a diagram in a mermaid code block, or for anything that runs shell commands, and look above the prompt.

| Action | Result |
|---|---|
| Click the `Tool Usage` line | Opens or closes the drawer |
| Click a command in the drawer | Shows the full command and its output in place of the list. The wheel scrolls a long output. Click the command's line again to go back. |
| Click `◀` or `▶` | Scrolls to the previous or next prompt, and lists that prompt's commands |
| Click `⧉ copy` | Copies the reply's markdown, or an open command with its output |
| `/tool-drawer off` | Puts shell commands back in the conversation. `/tool-drawer on` reverses it. The choice is kept for later sessions. |

## Settings

| Setting | What it does |
|---|---|
| `MERMAN_PATH` | Absolute path to a merman-cli to run instead of the downloaded one. With it set, nothing is downloaded. Set it at install with `--config MERMAN_PATH=/path/to/merman-cli`, or later with `/plugin configure`. |

## Permissions

**A mod runs with your permissions.** It runs inside Claude Code and can start programs as you.

- Programs it starts: merman-cli to draw diagrams; `find` and `grep` to read the session's own transcript file; `sips`, `cp`, `mkdir` and `rm` to prepare pictures; tmux and your editor for a clicked file path.
- Network: only the merman download.
- Files it writes: only under `${XDG_CACHE_HOME:-~/.cache}/sc-mods/`. Pictures there older than 30 days are deleted when a session starts.
- Files it shows: `show_image` reads only the files that Claude Code's permission rules or you allow.

Read [`hooks/register.ts`](hooks/register.ts) and [`bin/merman-cli`](bin/merman-cli) before you install it.

## Limits

- The mods are built for the terminal. The desktop app and the VS Code extension are untested.
- The drawer holds only the main conversation's shell commands, not a subagent's, and shows a command's output after the command ends.
- A diagram that merman cannot read, or that does not fit the terminal's width, stays as mermaid source.
- The `show_image` and `mermaid` tools need macOS `sips`. On other systems Claude does not see them.
- The drawer keeps the last 200 commands of a session and the last 2000 output lines of each.

The [reference](docs/reference.md#limitations) lists the rest, and has the development and test commands.
