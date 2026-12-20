import fs from 'fs'

function refs(label, path) {
  const s = fs.readFileSync(path, 'utf8')
  const es = [...s.matchAll(/index\.es-[A-Za-z0-9]+\.js/g)].map((x) => x[0])
  const pur = [...s.matchAll(/purify[^"' ]+\.js/g)].map((x) => x[0])
  const html2 = [...s.matchAll(/html2canvas[^"' ]+\.js/g)].map((x) => x[0])
  console.log(label, {
    es: [...new Set(es)],
    purify: [...new Set(pur)],
    html2canvas: [...new Set(html2)],
  })
}

refs('PUB', 'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js')
refs('DIST', 'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js')
