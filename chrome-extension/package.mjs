import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { isIP } from 'node:net'
import { join } from 'node:path'

const root = import.meta.dirname
const dist = join(root, 'dist')
const release = join(root, 'release')
const icons = ['icons/32x32.png', 'icons/128x128.png']
const files = ['manifest.json', 'page.js', 'content.js', 'options.html', 'options.js', 'worker.js', ...icons]

async function unpackedFiles(directory, prefix = '') {
  const entries = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = `${prefix}${entry.name}`
    if (entry.isDirectory()) entries.push(...await unpackedFiles(join(directory, entry.name), `${name}/`))
    else if (entry.isFile()) entries.push(name)
    else throw new Error(`Unexpected build entry: ${name}`)
  }
  return entries
}

function audit(name, bytes) {
  if (name.endsWith('.png')) return
  const text = bytes.toString('utf8')
  const hostLiteral = /\b(?:https?|wss?):\/\/[a-z\d[.-]/i
  const internalPaths = /netease|\/o[aA]WebV4\/|\/leave\/(?:acm-html|pc\/my\/attendance)|#\/myAttendance/i
  const v4 = [...text.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)].some(([address]) => isIP(address) === 4)
  const v6 = [...text.matchAll(/(?<![\w:])[a-f0-9:]*:[a-f0-9:]+(?![\w:])/gi)].some(([address]) => isIP(address) === 6)
  assert.ok(!hostLiteral.test(text) && !internalPaths.test(text) && !v4 && !v6,
    `Refusing to package a static host, IP address or internal route in ${name}`)
}

execFileSync(process.execPath, [join(root, 'build.mjs')], { stdio: 'inherit' })
assert.deepEqual((await unpackedFiles(dist)).sort(), [...files].sort())
const manifest = JSON.parse(await readFile(join(dist, 'manifest.json'), 'utf8'))
assert.equal(manifest.content_scripts, undefined)
assert.equal(manifest.host_permissions, undefined)
assert.deepEqual(manifest.optional_host_permissions, ['https://*/*'])
assert.match(manifest.version, /^\d+\.\d+\.\d+$/)

for (const file of files) audit(file, await readFile(join(dist, file)))

await mkdir(release, { recursive: true })
const staging = await mkdtemp(join(release, '.haven-'))
try {
  const name = `haven-chrome-${manifest.version}.zip`
  const archive = join(staging, name)
  execFileSync('zip', ['-X', '-q', archive, ...files], { cwd: dist })
  const listed = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split('\n')
  assert.deepEqual(listed.sort(), [...files].sort())
  for (const file of files) {
    const bytes = execFileSync('unzip', ['-p', archive, file])
    audit(file, bytes)
    const original = icons.includes(file) ? join(root, '../src-tauri', file) : join(dist, file)
    assert.deepEqual(bytes, await readFile(original), `Archive entry differs: ${file}`)
  }
  const digest = createHash('sha256').update(await readFile(archive)).digest('hex')
  await rename(archive, join(release, name))
  await writeFile(join(release, `${name}.sha256`), `${digest}  ${name}\n`)
  console.log(`Verified ${files.length} files, no preset hosts or internal addresses: ${join(release, name)}`)
  console.log(`SHA-256: ${digest}`)
} finally {
  await rm(staging, { recursive: true, force: true })
}
