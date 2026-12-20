import fs from 'fs'
import zlib from 'zlib'

function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    const o = y * (w * 3 + 1)
    raw[o] = 0
    for (let x = 0; x < w; x++) {
      raw[o + 1 + x * 3] = rgb[0]
      raw[o + 2 + x * 3] = rgb[1]
      raw[o + 3 + x * 3] = rgb[2]
    }
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const chunk = (type, data) => {
    const t = Buffer.from(type)
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(zlib.crc32(Buffer.concat([t, data])) >>> 0)
    return Buffer.concat([len, t, data, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const idat = zlib.deflateSync(raw)
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]).toString('base64')
}

const src = fs.readFileSync(new URL('./deploy-arp-fix/completeVision.js', import.meta.url), 'utf8')
function keys(name) {
  const block = src.split(name + ': splitKeys(')[1].split('),')[0]
  return [...block.matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const groq = keys('groq')
const gemini = keys('gemini')
const b64 = png(48, 48, [120, 40, 180])
const dataUrl = 'data:image/png;base64,' + b64

async function groqHit(model) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + groq[0], 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Di solo el color dominante, una palabra.' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      }],
      temperature: 0.1,
      max_tokens: 40,
    }),
  })
  const body = await res.text()
  console.log('groq', model, res.status, body.slice(0, 280))
}

async function geminiOpenAI(model) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + gemini[1], 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Di solo el color dominante, una palabra.' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      }],
      max_tokens: 40,
    }),
  })
  const body = await res.text()
  console.log('gemini-openai', model, res.status, body.slice(0, 280))
}

await groqHit('qwen/qwen3.8-27b')
await groqHit('meta-llama/llama-4-scout-17b-16e-instruct')
await geminiOpenAI('gemini-3.8-flash')
await geminiOpenAI('gemini-2.0-flash')
