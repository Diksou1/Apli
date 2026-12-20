const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const a = s.indexOf('function SXe(){')
const b = s.indexOf('function BolsaCobrosPage')
const body = s.substring(a, b)

function scan(code) {
  let depthB = 0,
    depthP = 0,
    depthS = 0
  let i = 0
  const stack = []
  while (i < code.length) {
    const c = code[i]
    const n = code[i + 1]
    // strings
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
    if (c === '/' && n === '/') {
      i += 2
      while (i < code.length && code[i] !== '\n') i++
      continue
    }
    if (c === '{') {
      depthB++
      stack.push('{')
    } else if (c === '}') {
      depthB--
      stack.pop()
      if (depthB < 0) return { err: 'extra }', i, around: code.slice(i - 40, i + 40) }
    } else if (c === '(') {
      depthP++
      stack.push('(')
    } else if (c === ')') {
      depthP--
      stack.pop()
      if (depthP < 0) return { err: 'extra )', i, around: code.slice(i - 40, i + 40) }
    } else if (c === '[') {
      depthS++
      stack.push('[')
    } else if (c === ']') {
      depthS--
      stack.pop()
      if (depthS < 0) return { err: 'extra ]', i, around: code.slice(i - 40, i + 40) }
    }
    i++
  }
  return { depthB, depthP, depthS, stackTop: stack.slice(-10) }
}

const r = scan(body)
console.log(r)
if (r.around) console.log(JSON.stringify(r.around))

// show last 80 chars raw
console.log('TAIL', JSON.stringify(body.slice(-80)))
