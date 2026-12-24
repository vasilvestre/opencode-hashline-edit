import { describe, expect, it } from "vitest"
import { renderFreshAnchors } from "./changed-regions.js"
import { applyHashlineEditsWithReport } from "./edit-operations.js"
import { normalizeHashlineEdits } from "./normalize-edits.js"
import { computeContextHash } from "./validation.js"

const file = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`)
const at = (lines: string[], n: number) => `${n}#${computeContextHash(lines, n - 1)}`

function run(lines: string[], edits: any[]) {
  const report = applyHashlineEditsWithReport(lines.join("\n"), normalizeHashlineEdits(edits))
  const after = report.content.split("\n")
  return { after, shown: renderFreshAnchors(after, report.regions, 2) }
}

/** Every anchor of the new file, as a model would work it out from the result. */
function anchorsKnownAfter(before: string[], shown: string[]): Map<number, string> {
  const known = new Map<number, string>()
  for (const line of shown) {
    const note = /^\.\.\. lines (\d+)(?:-(\d+)| to the end): (?:anchors unchanged|same IDs, line numbers moved by ([+-]\d+))$/.exec(line)
    if (!note) {
      known.set(Number(line.split("#")[0]), line.split("|")[0].split("#")[1])
      continue
    }
    const moved = Number(note[3] ?? 0)
    const last = note[2] ? Number(note[2]) : before.length + moved
    for (let n = Number(note[1]); n <= last; n++) known.set(n, computeContextHash(before, n - moved - 1))
  }
  return known
}

describe("fresh anchors", () => {
  it("shows the change and its neighbours, not the file", () => {
    const lines = file(900)
    const { shown } = run(lines, [{ op: "replace", pos: at(lines, 400), lines: "new" }])
    expect(shown.map((l) => l.replace(/#../, ""))).toEqual([
      "398|line 398",
      "399|line 399",
      "400|new",
      "401|line 401",
      "402|line 402",
      "... lines 403 to the end: anchors unchanged",
    ])
  })

  it("says how far the lines below moved", () => {
    const lines = file(100)
    const { shown } = run(lines, [
      { op: "append", pos: at(lines, 10), lines: ["a", "b"] },
      { op: "replace", pos: at(lines, 50), lines: [] },
    ])
    expect(shown.filter((l) => l.startsWith("..."))).toEqual([
      "... lines 15-49: same IDs, line numbers moved by +2",
      "... lines 54 to the end: same IDs, line numbers moved by +1",
    ])
  })

  it("lets the model work out every anchor of the new file", () => {
    const random = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let seed = 1; seed <= 300; seed++) {
      const next = random(seed)
      const lines = file(5 + Math.floor(next() * 60))
      const edits: any[] = []
      for (let n = 1; n <= lines.length; n++) {
        if (next() > 0.15) continue
        const added = Array.from({ length: Math.floor(next() * 4) }, (_, i) => `new ${n}.${i}`)
        const op = ["replace", "append", "prepend"][Math.floor(next() * 3)]
        edits.push({ op, pos: at(lines, n), lines: op === "replace" || added.length ? added : ["x"] })
      }
      if (!edits.length || edits.length === lines.length) continue
      const { after, shown } = run(lines, edits)
      const known = anchorsKnownAfter(lines, shown)
      const first = Math.min(...known.keys())
      after.forEach((_, i) => {
        const expected = computeContextHash(after, i)
        // Lines above the first change are not mentioned: nothing moved there.
        const actual = i + 1 < first ? computeContextHash(lines, i) : known.get(i + 1)
        expect(actual, `seed ${seed}, line ${i + 1}`).toBe(expected)
      })
    }
  })
})

describe("replacing one line", () => {
  it("deletes it when lines is empty", () => {
    const lines = file(4)
    expect(run(lines, [{ op: "replace", pos: at(lines, 2), lines: [] }]).after).toEqual(["line 1", "line 3", "line 4"])
  })

  it("keeps an empty line when lines is an empty string", () => {
    const lines = file(3)
    expect(run(lines, [{ op: "replace", pos: at(lines, 2), lines: "" }]).after).toEqual(["line 1", "", "line 3"])
  })
})

it("reports every wrong anchor of a batch at once", () => {
  const lines = file(50)
  const edits = [10, 30].map((n) => ({ op: "replace", pos: `${n}#${at(lines, n + 1).split("#")[1]}`, lines: "x" }))
  expect(() => run(lines, edits)).toThrow(/line (10|30): [^]*line (10|30): [^]*\n10#[^]*\n30#/)
})
