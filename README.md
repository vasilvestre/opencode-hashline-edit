# @vasilvestre/opencode-hashline-edit

LINE#ID edit tool for OpenCode v2 — safe, hash-validated line-based file editing.

This project is not built by the OpenCode team and is not affiliated with it in any way.

Only OpenCode v2 is supported. OpenCode v1 is not.

## Features

- **LINE#ID addressing**: Each line identified by `line#hash` (e.g., `42#ZP`), configurable 2-4 chars
- **Context-aware hash validation**: Hash includes neighbor lines — prevents stale edits even with identical content
- **Four operations**: `replace` (single/range), `append`, `prepend`, `replace_text` (exact substring)
- **Atomic batching**: Multiple edits sorted bottom-up, applied atomically
- **Safety**: Overlap detection, no-op detection (3-strike loop guard), deduplication
- **Chained edits**: Fresh anchors returned after successful edit — no re-read needed
- **Formatters**: Auto-runs configured formatters after write
- **Scoped to editing agents**: Read-only agents get no anchors and no `hashline_edit` tool
- **OpenCode v2 native**: Uses `/api/fs/read` and `/api/experimental/fs/write`

## Installation

```bash
opencode plugin add @vasilvestre/opencode-hashline-edit
```

Or install the package yourself, then list it in `plugins` in `opencode.jsonc`:

```bash
npm install @vasilvestre/opencode-hashline-edit
```

## Usage

### As an OpenCode plugin (recommended — direct use)

Add it to your OpenCode config, the `hashline_edit` tool becomes available to the AI automatically:

```jsonc
// opencode.jsonc (project) or ~/.config/opencode/opencode.jsonc (global)
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@vasilvestre/opencode-hashline-edit"]
}
```

The AI will read files with `LINE#ID` anchors and call the tool on its own.

---

### As a library (embed in your own plugin)

The package exports the plugin definition as its default export. There is no `createHashlineEditTool` factory.

```typescript
import hashlineEdit from "@vasilvestre/opencode-hashline-edit"

export default hashlineEdit
```


## LINE#ID Format

When you read a file, each line comes back as `LINE#ID|content`:
```
1#ZP|const x = 1
2#AB|function foo() {
3#CD|  return x + 1
4#EF|}
```

The hash covers the line and its neighbors. It is 2 characters by default; pass `hashLength: 3` or `4` for longer hashes.
The tag never appears in the file on disk: the tool strips it before editing and writes the plain content back.

## Agent scope

Only sessions that can edit get anchors and the `hashline_edit` tool. The plugin listens to the `context` hook and marks a session read-only in two cases:

- The agent id is one of the built-in read-only agents: `explore`, `librarian`, `reviewer`, `preplanner`, `planner`, `architecture-consultant`, `multimodal-looker`.
- The session tool map exists and holds none of `edit`, `write`, `patch`.

For a read-only session, the plugin removes `hashline_edit` from the tool map and leaves the `read` output without anchors. Editing sessions keep the current behavior.

The plugin fails open. When the context event has no tool map, or the session id is unknown at read time, the session keeps anchors and the tool.

Two plugin options override the decision. Both accept an array of agent ids or a comma-separated string. `includeAgents` wins over `skipAgents` and over the built-in list.

```jsonc
{
  "plugins": [
    {
      "package": "@vasilvestre/opencode-hashline-edit",
      "options": {
        "skipAgents": ["build"],
        "includeAgents": ["planner"]
      }
    }
  ]
}
```

## Edit Examples

### Replace single line
```json
{ "op": "replace", "pos": "2#AB", "lines": "function bar() {" }
```

### Replace range
```json
{ "op": "replace", "pos": "2#AB", "end": "3#CD", "lines": ["function bar() {", "  return 42", "}"] }
```

### Append after line
```json
{ "op": "append", "pos": "4#EF", "lines": "// new comment" }
```

### Prepend before line
```json
{ "op": "prepend", "pos": "1#ZP", "lines": "// header comment" }
```

### Replace exact text (no anchors needed)
```json
{ "op": "replace_text", "oldText": "function foo()", "newText": "function bar()" }
```

### Delete file
```json
{ "delete": true, "edits": [] }
```

### Configure hash length (2-4 chars)
```json
{ "hashLength": 3, "edits": [...] }
```

## Safety Features

- **Context-aware hash validation**: Hash includes prev/next lines — identical lines in different contexts get different hashes
- **Overlap detection**: Rejects overlapping ranges
- **Deduplication**: Removes duplicate edits automatically
- **No-op detection**: Reports edits that produce no changes; 3 consecutive no-ops throws error
- **Bottom-up application**: Line numbers stay valid during batch edits
- **One edit at a time per file**: calls sent together on one file wait for each other, `edit` included
- **Calls of one message share one view of the file**: line numbers follow the edits of the calls before. A replaced line, or a change from elsewhere, is still refused
- **Line endings kept**: a CRLF file stays CRLF
- **Strict patch content**: Rejects diff markers or display prefixes

## Chained Edits

After a successful edit, the result includes fresh LINE#ID anchors around each change, and says how far the other lines moved:
```
Updated src/file.ts
--- Fresh Anchors ---
42#ZP|function bar() {
43#KT|  return 42
44#WS|}
... lines 45 to the end: same IDs, line numbers moved by +1
```
Use these fresh anchors directly in the next edit call without re-reading.

## API

### Configuration Options (via args)
- `hashLength`: 2-4 (default: 2) — characters per line hash

### Plugin options (in `opencode.jsonc`)

The plugin accepts a `log` option for opt-in JSONL metrics:

```jsonc
{
  "plugins": [
    {
      "package": "@vasilvestre/opencode-hashline-edit",
      "options": { "log": true }
    }
  ]
}
```

- Absent or empty: no file is written.
- `true` or `"1"`: append to `~/.local/share/opencode/plugin-metrics.jsonl`.
- Any other string: append to that path.
- The `OPENCODE_PLUGIN_LOG` environment variable sets the same value when the
  option is absent.

Each execute call appends one JSON line. The line holds no file contents and no
full file path:

```json
{"ts":"2026-12-15T10:00:00.000Z","plugin":"opencode-hashline-edit","event":"execute","outcome":"error","errorCode":"anchor_mismatch","editCount":1,"ops":["replace"],"formatterRan":false}
```

`errorCode` appears only when `outcome` is `"error"`. Its values are
`anchor_mismatch`, `anchor_format`, `missing_field`, `text_not_found`,
`overlap`, `noop`, `file_not_found`, and `other`. Logging never throws.

`rollout` gives the plugin to a share of sessions, to compare them with the rest:

```jsonc
"options": { "log": true, "rollout": 50 }
```

The other sessions see OpenCode without the plugin: no tool, no anchors, and the
original `edit`. The draw never changes during a session, and subagents and forks
follow the session they come from. Each session logs a `rollout` event with its group.

The plugin also accepts two agent scope options, described in the Agent scope section:

- `skipAgents`: agent ids treated as read-only even when they can edit.
- `includeAgents`: agent ids kept on the editing path, even when they match the built-in read-only list or appear in `skipAgents`.

## License

MIT License
