import fs from 'fs'

const target = 'C:/Users/Marihuana/Downloads/Apli/src/utils/adminUtils.js'
const frag = 'C:/Users/Marihuana/Downloads/Apli/scratch_deleteCompany_fragment.js'
let s = fs.readFileSync(target, 'utf8')
const replacement = fs.readFileSync(frag, 'utf8')
const start = s.indexOf('export const deleteCompany = async')
const end = s.indexOf('export const getCompanyStats')
if (start < 0 || end < 0) {
  console.error('markers not found', start, end)
  process.exit(1)
}
s = s.slice(0, start) + replacement + s.slice(end)
fs.writeFileSync(target, s)
console.log('adminUtils deleteCompany replaced OK')
