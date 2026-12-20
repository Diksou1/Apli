const fs = require('fs')
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')

function showBalance(label, start, len) {
  const chunk = s.slice(start, start + len)
  let n = 0
  let curly = 0
  for (let i = 0; i < chunk.length; i++) {
    const c = chunk[i]
    if (c === '(') n++
    if (c === ')') n--
    if (c === '{') curly++
    if (c === '}') curly--
    if (n < 0 || curly < 0) {
      console.log(label, 'went negative at', i, JSON.stringify(chunk.slice(Math.max(0, i - 40), i + 20)), 'paren', n, 'curly', curly)
      return
    }
  }
  console.log(label, 'end paren', n, 'curly', curly)
}

const i = s.indexOf('saas/company/purge-full')
const fetchAt = s.lastIndexOf('fetch(', i)
console.log('fetchAt', fetchAt, 'purge at', i)
console.log(s.slice(fetchAt, fetchAt + 30))
showBalance('fetch+800', fetchAt, 800)

const k = s.indexOf('await pbe(Ie)')
showBalance('ee+400', k - 80, 450)
console.log('ee ctx', JSON.stringify(s.slice(k - 80, k + 280)))

// Try to locate unexpected ) by wrapping in Function
try {
  Function(s)
  console.log('Function parse OK')
} catch (e) {
  console.log('Function err', e.message)
}
