import https from 'https'
import fs from 'fs'

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8'), headers: res.headers }))
    }).on('error', reject)
  })
}

const page = await get('https://apli-app.com/reportes/ia')
console.log('page status', page.status, 'len', page.body.length)
const scripts = [...page.body.matchAll(/src="([^"]+)"/g)].map((m) => m[1])
console.log('scripts:', scripts.filter((s) => /pix|index|assets|main/i.test(s)).join('\n'))
console.log('inline hits', [...new Set(page.body.match(/apli-pix-pro-root|ai_chats|pix-audio-msg|pix-composer|toLocaleTimeString/g) || [])])

// Fetch live audio script and check syntax
const audio = await get('https://apli-app.com/assets/pix-audio-msg.js?v=34')
console.log('audio status', audio.status, 'len', audio.body.length)
try {
  new Function(audio.body)
  console.log('audio syntax OK')
} catch (e) {
  console.log('audio SYNTAX FAIL', e.message)
}

const composer = await get('https://apli-app.com/assets/pix-composer-fix.js')
console.log('composer status', composer.status, 'len', composer.body.length)
try {
  new Function(composer.body)
  console.log('composer syntax OK')
} catch (e) {
  console.log('composer SYNTAX FAIL', e.message)
}

// Find main bundle that has apli-pix-pro-root
for (const s of scripts) {
  if (!/assets\/index|apli-main|chunk/i.test(s)) continue
  const url = s.startsWith('http') ? s : 'https://apli-app.com' + (s.startsWith('/') ? s : '/' + s)
  const r = await get(url)
  const has = r.body.includes('apli-pix-pro-root') || r.body.includes('ai_chats')
  console.log('bundle', s, 'len', r.body.length, 'hasRoot/ai', has)
  if (has) {
    fs.writeFileSync('C:/Users/Marihuana/Downloads/Apli/backend_temp/_pix_bundle_snip.txt', '')
    // Extract around ai_chats and toLocaleTimeString near PIX
    const needles = ['ai_chats', 'toLocaleTimeString', 'apli-pix-pro-root', 'isAudio', 'format:"audio"', 'messages.map']
    for (const n of needles) {
      let idx = 0
      let count = 0
      while ((idx = r.body.indexOf(n, idx)) !== -1 && count < 3) {
        console.log('---', n, 'at', idx, '---')
        console.log(r.body.slice(Math.max(0, idx - 200), idx + 300).replace(/\n/g, ' '))
        idx += n.length
        count++
      }
    }
    fs.writeFileSync('C:/Users/Marihuana/Downloads/Apli/backend_temp/_pix_live_bundle.js', r.body.slice(0, 2e6))
  }
}
