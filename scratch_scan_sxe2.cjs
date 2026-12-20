const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const a = s.indexOf('function SXe(){')
const b = s.indexOf('function BolsaCobrosPage')
const body = s.substring(a, b)

function scan(code, label) {
  let depthB = 0,
    depthP = 0,
    depthS = 0
  let i = 0
  while (i < code.length) {
    const c = code[i]
    const n = code[i + 1]
    if (c === '"' || c === "'" || c === '`') {
      const q = c
      i++
      while (i < code.length) {
        if (code[i] === '\\') {
          i += 2
          continue
        }
        if (code[i] === q) {
          i++
          break
        }
        // template ${
        if (q === '`' && code[i] === '$' && code[i + 1] === '{') {
          i += 2
          let d = 1
          while (i < code.length && d > 0) {
            if (code[i] === '{') d++
            else if (code[i] === '}') d--
            else if (code[i] === '"' || code[i] === "'" || code[i] === '`') {
              const qq = code[i++]
              while (i < code.length) {
                if (code[i] === '\\') {
                  i += 2
                  continue
                }
                if (code[i] === qq) {
                  i++
                  break
                }
                i++
              }
              continue
            }
            i++
          }
          continue
        }
        i++
      }
      continue
    }
    if (c === '/' && n === '/') {
      i += 2
      while (i < code.length && code[i] !== '\n') i++
      continue
    }
    if (c === '/' && n === '*') {
      i += 2
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++
      i += 2
      continue
    }
    if (c === '{') depthB++
    else if (c === '}') depthB--
    else if (c === '(') depthP++
    else if (c === ')') depthP--
    else if (c === '[') depthS++
    else if (c === ']') depthS--
    i++
  }
  console.log(label, { depthB, depthP, depthS })
}

const ge = body.indexOf('Ge=async')
const ret = body.indexOf('return a.jsxs("div",{className:"max-w-xl mx-auto space-y-8')
scan(body.slice(0, ge), 'before Ge')
scan(body.slice(ge, ret), 'Ge only')
scan(body.slice(ret), 'return only')
scan(body, 'full')

// show chars around depth anomalies by tracking
let depthB = 0
let i = 0
const code = body
const events = []
while (i < code.length) {
  const c = code[i]
  if (c === '"' || c === "'" || c === '`') {
    const q = c
    i++
    while (i < code.length) {
      if (code[i] === '\\') {
        i += 2
        continue
      }
      if (code[i] === q) {
        i++
        break
      }
      i++
    }
    continue
  }
  if (c === '{') {
    depthB++
  } else if (c === '}') {
    depthB--
    if (depthB === 0 && i < code.length - 1) {
      events.push({ i, next: code.slice(i + 1, i + 30) })
    }
  }
  i++
}
console.log('hit depth0 before end:', events.slice(0, 5), 'count', events.length)
console.log('at end depth', depthB)
