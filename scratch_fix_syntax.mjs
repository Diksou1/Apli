import fs from 'fs'
import { execSync } from 'child_process'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  const before = s
  s = s.replace('2. Email: `+C.email+`', '2. Email: ${C.email}')
  s = s.replace('3. Password: `+C.password+`', '3. Password: ${C.password}')
  if (s === before) {
    console.log('no change', p)
  } else {
    fs.writeFileSync(p, s)
    console.log('fixed backticks', p)
  }
  try {
    execSync(`node --check "${p}"`, { stdio: 'pipe' })
    console.log('syntax OK', p)
  } catch (e) {
    console.error('syntax FAIL', p)
    console.error(String(e.stderr || e.stdout || e.message).slice(0, 500))
  }
}
