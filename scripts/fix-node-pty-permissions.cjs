// node-pty 1.x ships prebuilt `spawn-helper` binaries that lose the executable
// bit when extracted from the npm tarball, causing posix_spawnp to fail at
// runtime. Restore the bit on every install.
const { chmodSync, existsSync } = require('fs')
const { join } = require('path')

const root = join(__dirname, '..', 'node_modules', 'node-pty', 'prebuilds')
const targets = [
  'darwin-arm64/spawn-helper',
  'darwin-x64/spawn-helper',
  'linux-arm64/spawn-helper',
  'linux-x64/spawn-helper'
]

for (const t of targets) {
  const p = join(root, t)
  if (existsSync(p)) {
    try {
      chmodSync(p, 0o755)
      console.log(`[fix-node-pty] chmod +x ${t}`)
    } catch (e) {
      console.warn(`[fix-node-pty] failed to chmod ${t}:`, e.message)
    }
  }
}
