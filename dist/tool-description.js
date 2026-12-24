/**
 * Hashline edit tool description
 */
export const HASHLINE_EDIT_DESCRIPTION = `Edit a file by LINE#ID anchors. The \`read\` tool is wrapped: every line comes back as \`LINE#ID|content\`, where ID is a 2-char hash of the line. Use those tags as anchors. The tool verifies each hash before writing, so a stale anchor is rejected instead of silently overwriting changed content. A successful edit returns fresh anchors around each change, and how far the other line numbers moved, so you can chain edits without re-reading.

Put all the changes you plan for a file in one call. Every anchor refers to the file as you last read it, so no edit shifts the lines of another. Edits run atomically:
- replace: {op:"replace", pos:"42#ZP", end:"45#WS"?, lines:"new"|["a","b"]}, or lines:[] to delete
- append: {op:"append", pos:"20#EF"?, lines:"…"} after pos, or at end of file
- prepend: {op:"prepend", pos:"5#GH"?, lines:"…"} before pos, or at start of file
- replace_text: {op:"replace_text", oldText:"exact unique text", newText:"…"}

Also: \`delete:true\` with no edits deletes the file, \`rename:"path"\` moves it, \`hashLength:2-4\` (default 2). Overlapping edits are rejected, and 3 consecutive no-ops throw.`;
//# sourceMappingURL=tool-description.js.map