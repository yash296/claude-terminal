# claude-terminal

An Electron-based code viewer that wraps the `claude` CLI in a built-in terminal, with affordances for sending file paths, code selections, and dropped images into the conversation without leaving the keyboard.

## What it does

- Opens a local project folder (single root)
- Browses files in a tree, views them in Monaco (read-only)
- Hosts an interactive terminal pinned to the project root with `claude` auto-launched
- Lets you stage references — code selections, dropped images, file mentions — and send them to the terminal in one batch
- Stores everything locally; no network calls outside of what `claude` itself does

## Stack

- **Electron 31** + **electron-vite** build pipeline
- **React 18** + **TypeScript** (renderer)
- **Monaco Editor** for code viewing (locally bundled, not CDN)
- **xterm.js** + **node-pty** for the terminal
- **electron-store** for persistence
- **Tailwind CSS** for styling

## Getting started

```bash
npm install      # also runs postinstall: electron-builder app-deps + node-pty permission fix
npm run dev      # Electron with renderer HMR
npm run build    # production build to ./out
npm start        # preview the built bundle
```

Requires the `claude` CLI on `PATH` for full functionality. If it's not found, the terminal still works — a banner appears with an install link.

## Features in detail

### 1. Project + file tree
- Title bar **Open Folder** button (or the button in the empty sidebar) opens a system picker
- Tree lazily reads each directory on expand; ignores `node_modules`, `.git`, `dist`, `out`, `.next`, etc.
- Last opened project, recent projects list, open tabs, and active file are persisted per-project via electron-store

### 2. Editor pane
- Monaco read-only with language inferred from extension
- Tabs for each open file across the top; click ⨯ to close
- Image files (`.png`, `.jpg`, `.svg`, …) render as previews instead of code

### 3. Selection → terminal
- Selecting any range in the editor shows a floating **Add to terminal** popover anchored to the selection
- Click it to stage a chip containing:
  ```
  From relative/path.ts:start-end:
  ```language
  <selected code>
  ```
  ```
- Multiple selections from different files can be queued before sending

### 4. Terminal
- `node-pty` shell (zsh on macOS) launched at project root
- Auto-types `claude\r` ~400 ms after spawn so you land in a Claude session
- xterm.js renders output with full ANSI/256-color support
- Banner warns if `claude` isn't on `PATH`

### 5. Image drag-and-drop
Three sources supported:
- **From Finder** — uses the file's existing path, references as `@relative/path.png`
- **From browser / inline data** — saves base64 to `<project>/.claude-terminal/dropped/<timestamp>-<name>` and references the saved path
- **Clipboard paste** (Cmd+V anywhere in the app) — same save path as browser drops

Each dropped image becomes a staged chip; multiple drops accumulate.

### 6. Staging area
- Chips appear above the terminal showing kind (🖼 image / ⧉ code / ✎ text), label, and per-chip remove (×)
- **Send (N)** button writes all staged payloads to the terminal at once, separated by blank lines, ending with a newline
- **Clear** drops the queue without sending

### 7. Persistence (electron-store)
- `recentProjects` — last 10 opened roots
- `lastProject` — auto-reopens on launch
- Per-project: `openFiles`, `activeFile`
- `layout` — left pane width, bottom pane height

## Project structure

```
src/
  main/                 Electron main process
    index.ts            Window creation, app lifecycle
    ipc.ts              IPC handlers (fs, dialog, store, pty, claude detect)
    pty.ts              node-pty session manager
    claudeCli.ts        which claude + --version detection
    store.ts            electron-store wrapper
  preload/
    index.ts            contextBridge API
    index.d.ts          Window.api type augmentation
  renderer/
    index.html          CSP + entry
    src/
      App.tsx           Top-level composition
      main.tsx          React root + Monaco bootstrap
      state/AppContext  Global state (project, tabs, staging, layout)
      components/       FileTree, EditorPane, TerminalPane, Splitter, DropZone
      lib/              monaco-setup (local bundle + workers), refs (formatting/lang map)
      styles.css        Tailwind + app chrome
  shared/types.ts       Types shared across main/preload/renderer
scripts/
  fix-node-pty-permissions.cjs   Restores spawn-helper executable bit after install
```

## Known gotchas (fixed, but worth knowing)

- **node-pty `posix_spawnp failed`** — node-pty's prebuild ships `spawn-helper` without the executable bit when extracted from the npm tarball. The `postinstall` script restores `0755` so the shell can launch. If you ever see this error, re-run `npm run postinstall`.
- **Monaco "Loading…" forever** — `@monaco-editor/react` defaults to CDN, which the renderer CSP blocks. [src/renderer/src/lib/monaco-setup.ts](src/renderer/src/lib/monaco-setup.ts) wires it to the local `monaco-editor` package + Vite `?worker` imports for language workers.
- **Image `<img src="file://…">` in dev** — works in the packaged build (renderer loaded from `file://`) but may be blocked under Vite's dev HTTP origin. Not currently piped through IPC.

## Current limitations

- Editor is read-only — no save / edit flow
- Single terminal session (`'main'`); no tabs or splits yet
- No fuzzy file open, no project-wide search, no diff viewer
- Only image MIME types and filesystem-path drops are handled; non-image browser drops are ignored
- Single-folder workspaces only
