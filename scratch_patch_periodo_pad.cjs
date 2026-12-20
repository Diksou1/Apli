const fs = require('fs')
const file = 'dist/assets/index-apli-main.js'
let s = fs.readFileSync(file, 'utf8')

const from1 =
  'className:"w-full px-3 md:px-4 py-2 text-sm md:text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent cursor-pointer bg-white",placeholder:"Seleccionar período",style:{width:"100%",boxSizing:"border-box"}'
const to1 =
  'className:"w-full pl-3 md:pl-4 py-2 text-sm md:text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent cursor-pointer bg-white",placeholder:"Seleccionar período",style:{width:"100%",boxSizing:"border-box",paddingRight:"2.75rem"}'

const from2 =
  'className:"w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer bg-white text-sm",placeholder:"Seleccionar período"'
const to2 =
  'className:"w-full pl-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer bg-white text-sm",placeholder:"Seleccionar período",style:{paddingRight:"2.75rem",boxSizing:"border-box"}'

const n1 = s.split(from1).length - 1
const n2 = s.split(from2).length - 1
if (n1 !== 1 || n2 !== 1) {
  console.error('ABORT matches', { n1, n2 })
  process.exit(1)
}
s = s.replace(from1, to1).replace(from2, to2)
fs.writeFileSync(file, s)
console.log('patched period input padding')
