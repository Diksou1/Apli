import fs from 'fs'
const p = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js'
let s = fs.readFileSync(p, 'utf8')

const a = 'r&&r()},e);return()=>clearTimeout(u)}},[i,t,e,r]);const c=i>=t.length'
const b = 'r&&(i%8===0||i+1>=t.length)&&r(!0)},e);return()=>clearTimeout(u)}},[i,t,e,r]);const c=i>=t.length'
if (!s.includes(a)) {
  console.log('MISS typewriter hook')
  process.exit(1)
}
s = s.replace(a, b)
console.log('ok typewriter throttle + auto scroll')

const c1 = 'className:"text-sm leading-relaxed whitespace-pre-line inline"'
const c2 = 'className:"text-sm leading-relaxed whitespace-pre-line break-words max-w-full"'
if (s.includes(c1)) {
  s = s.split(c1).join(c2)
  console.log('ok break-words class')
} else console.log('class miss')

const d1 = 'overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200'
const d2 = 'overflow-y-auto overflow-x-hidden p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200'
const before = s.split(d1).length - 1
s = s.split(d1).join(d2)
console.log('overflow replacements', before)

// Also default scroll helper to auto when called from typewriter: h=(b=!1) -> keep but typewriter now passes !0
fs.writeFileSync(p, s)
console.log('patched bundle ok')
