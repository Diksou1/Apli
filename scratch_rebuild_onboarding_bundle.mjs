import fs from 'fs'
import { execSync } from 'child_process'

const backup =
  'C:/Users/Marihuana/Downloads/Apli/dist_backup_pre_react_facturacion_20260825-124329/assets/index-apli-main.js'
const targets = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

const patches = [
  'scratch_patch_quest_q1.mjs',
  'scratch_patch_deferred_onboarding.mjs',
  'scratch_patch_dist_purge.mjs',
  'scratch_patch_wipe_flag.mjs',
  'scratch_patch_ai_chats.mjs',
]

function check(p) {
  execSync(`node --check "${p}"`, { stdio: 'pipe' })
}

if (!fs.existsSync(backup)) {
  console.error('backup missing:', backup)
  process.exit(1)
}

for (const t of targets) {
  fs.mkdirSync(t.replace(/[/\\][^/\\]+$/, ''), { recursive: true })
  fs.copyFileSync(backup, t)
  console.log('restored', t)
  check(t)
}

for (const patch of patches) {
  const patchPath = `C:/Users/Marihuana/Downloads/Apli/${patch}`
  if (!fs.existsSync(patchPath)) {
    console.log('skip missing patch', patch)
    continue
  }
  console.log('\n---', patch, '---')
  execSync(`node "${patchPath}"`, { stdio: 'inherit', cwd: 'C:/Users/Marihuana/Downloads/Apli' })
  for (const t of targets) {
    check(t)
    console.log('syntax OK', t.split('/').pop())
  }
}

console.log('\nAll patches applied; syntax OK.')
