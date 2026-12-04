import { readdir, readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { join, relative } from "node:path"

const root = fileURLToPath(new URL("../src/", import.meta.url))
const input = []
for await (const chunk of process.stdin) input.push(chunk)
const live = new Map(JSON.parse(Buffer.concat(input).toString("utf8")))
let count = 0
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const path = join(entry.parentPath, entry.name)
  const key = "Kit/" + relative(root, path).split("\\").join("/")
  if (live.get(key) !== await readFile(path, "utf8")) {
    console.error("Different or missing in Framer:", key)
    process.exitCode = 1
  }
  live.delete(key)
  count++
}
for (const key of live.keys()) {
  console.error("Only in Framer:", key)
  process.exitCode = 1
}
if (!process.exitCode) console.log(count, "Framer files match src/")
