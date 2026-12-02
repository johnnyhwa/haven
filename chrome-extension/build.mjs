import { execFileSync } from 'node:child_process'
import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'

const root = import.meta.dirname
const outDir = resolve(root, 'dist')

execFileSync(process.execPath, [
  resolve(root, '../node_modules/typescript/bin/tsc'), '--project', resolve(root, 'tsconfig.json'),
], { stdio: 'inherit' })

for (const [index, name] of ['page', 'content', 'options', 'worker'].entries()) {
  await build({
    root,
    configFile: false,
    publicDir: false,
    build: {
      target: 'chrome120',
      outDir,
      emptyOutDir: index === 0,
      lib: { entry: resolve(root, `${name}.ts`), name: `haven_${name}`, formats: ['iife'], fileName: () => `${name}.js` },
    },
  })
}
for (const file of ['manifest.json', 'options.html']) {
  await copyFile(resolve(root, file), resolve(outDir, file))
}
await mkdir(resolve(outDir, 'icons'), { recursive: true })
for (const icon of ['32x32.png', '128x128.png']) {
  await copyFile(resolve(root, '../src-tauri/icons', icon), resolve(outDir, 'icons', icon))
}
