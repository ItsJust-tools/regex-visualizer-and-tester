# Regex Visualizer & Tester

Type a regular expression, watch it match against your text in real time, inspect capture
groups, and share the whole session via URL. A live regex testing suite for developers.

**Live:** [regex-visualizer-and-tester.itsjust.tools](https://regex-visualizer-and-tester.itsjust.tools)

## Features

- 100% client-side — patterns and text never leave your browser
- Instant live output: every keystroke re-runs the pattern and highlights all matches in the
  input text
- Colorized pattern breakdown (groups, quantifiers, anchors, character classes, escapes) and
  numbered-group annotation
- Capture group table (numeric `$1…$n` plus named groups `(?<name>…)`)
- Flag toggles for all JavaScript flags: `d g i m s u v y` (invalid flags are rejected with a
  readable error)
- 8 sample presets (email, ISO dates, URLs, phone numbers, hex colors, multiline, lookahead…)
- Matches / Groups view switch, clear/reset, save-to-history (20 entries, newest first)
- Copy matches to the clipboard, undo/redo, `.itsjust.json` import/export, image/PDF export
- Shareable URL state (compressed `?state=…` parameter)
- Full-space responsive canvas layout in the ItsJust ToolShell with 44×44 px touch targets

## Keyboard shortcuts

| Key | Action                  |
| --- | ----------------------- |
| `M` | Matches view            |
| `G` | Groups view             |
| `F` | Focus the pattern input |
| `C` | Copy all matches        |
| `U` | Undo                    |
| `R` | Redo                    |

Shortcuts are inactive while you are typing in an input field and never intercept
`Ctrl`/`⌘`/`Alt` combinations. The `?` overlay (via `Ctrl/⌘+/`) documents all shell shortcuts.

## Development

```bash
npm install
npm run build -w @itsjust/core
npm run dev
npm test
npm run build
```

## Deployment

```bash
docker build -t itsjust-regex-visualizer-and-tester .
docker run -p 3000:3000 itsjust-regex-visualizer-and-tester
```

## License

MIT
