/**
 * Line endings become "\n". The rest is left alone, LINE#ID text included: it is
 * the content of the file, for example in the docs of this plugin.
 */
export function canonicalizeFileText(rawContent: string): { content: string } {
  return { content: rawContent.replace(/\r\n?/g, "\n") }
}
