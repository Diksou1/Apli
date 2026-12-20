import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
console.log('hook', s.includes('__apliGenPdfCotiz'))
console.log('async download', s.includes('c=async()=>{var u;try{const m=window.__apliGenPdfCotiz'))
const i = s.indexOf('window.__apliGenPdfCotiz')
console.log('idx window hook in bundle', i)
const j = s.indexOf('descargada como PDF')
console.log('around download', s.slice(j - 280, j + 80))
