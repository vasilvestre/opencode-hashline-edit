/**
 * Line endings become "\n". The rest is left alone, LINE#ID text included: it is
 * the content of the file, for example in the docs of this plugin.
 */
export function canonicalizeFileText(rawContent) {
    return { content: rawContent.replace(/\r\n?/g, "\n") };
}
//# sourceMappingURL=file-text-canonicalization.js.map