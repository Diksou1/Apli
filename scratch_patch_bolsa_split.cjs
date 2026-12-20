const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')
  if (s.includes('children:"Frecuencia de Cobros"')) {
    console.log('SKIP', file)
    return
  }

  const cxe = 'a.jsx(CXe,{method:r,values:Y,onChange:ee}),'
  const freqStart =
    'a.jsxs("div",{className:"space-y-4",children:[a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Cómo se cobra — frecuencia"}'
  const genStart = 'a.jsxs("button",{type:"button",onClick:Ae,disabled:N||g'

  const iCxe = s.indexOf(cxe)
  const iFreq = s.indexOf(freqStart, iCxe)
  const iGen = s.indexOf(genStart, iFreq)
  if (iCxe < 0 || iFreq < 0 || iGen < 0) throw new Error('anchors missing: ' + file)

  // freq includes trailing comma
  const freqBlock = s.substring(iFreq, iGen)
  if (!freqBlock.endsWith(',')) throw new Error('freq should end with comma')

  // 1) Remove freq from form
  s = s.slice(0, iFreq) + s.slice(iGen)

  // 2) Update frequency labels inside extracted block for the standalone section
  let freqInner = freqBlock.replace(
    'children:"Cómo se cobra — frecuencia"',
    'children:"Frecuencia"'
  )
  // remove trailing comma for use inside new card children (we'll add commas properly)
  if (freqInner.endsWith(',')) freqInner = freqInner.slice(0, -1)

  // 3) Change outer return opening to two-card layout
  const openOld =
    'return a.jsx("div",{className:"p-8 rounded-2xl shadow-lg border bg-white border-gray-100 text-gray-800",children:a.jsxs("div",{className:"max-w-xl mx-auto space-y-6",children:['
  const openNew =
    'return a.jsxs("div",{className:"max-w-xl mx-auto space-y-8 text-gray-800",children:[a.jsxs("div",{className:"p-8 rounded-2xl shadow-lg border bg-white border-gray-100 space-y-6",children:['
  if (!s.includes(openOld)) throw new Error('open missing after freq remove')
  s = s.replace(openOld, openNew)

  // 4) Close first card and append second card before final function end of SXe
  // After openNew change, the closing that was `]})})}` for max-w + outer jsx
  // Now we have: jsxs outer space-y-8 > [ jsxs card1 > [ ... ]  NEED ]}), card2 ]})
  //
  // Original end of SXe (unique with PIX message):
  const closeOld =
    'También quedó guardado para que PIX lo envíe al registrar ventas o cuando el cliente pida datos de pago."})]})]})]})})}'
  // Original parse of closeOld:
  // "..."})  - p
  // ]}) - result jsxs
  // ]}) - form
  // ]}) - max-w-xl  
  // }) - outer card
  // }

  // New: after form+result inside card1:
  // "..."}) ]}) ]})  - p, result, form
  // ]}) - close card1
  // , card2
  // ]}) - close outer space-y-8
  // }

  const card2 =
    'a.jsxs("div",{className:"p-8 rounded-2xl shadow-lg border bg-white border-gray-100 space-y-6",children:[a.jsxs("div",{className:"text-center space-y-2",children:[a.jsx("h2",{className:"text-2xl font-bold text-[#4e1cab]",children:"Frecuencia de Cobros"}),a.jsx("p",{className:"text-gray-600",children:"Define con qué frecuencia y modalidad se cobran tus clientes. Se aplica al generar o actualizar una bolsa."})]}),' +
    freqInner +
    ']})'

  const closeNew =
    'También quedó guardado para que PIX lo envíe al registrar ventas o cuando el cliente pida datos de pago."})]})]})]}),' +
    card2 +
    ']})}'

  if (!s.includes(closeOld)) {
    // debug
    const i = s.indexOf('También quedó guardado')
    console.log(JSON.stringify(s.substring(i, i + 200)))
    throw new Error('close missing')
  }
  s = s.replace(closeOld, closeNew)

  fs.writeFileSync(file, s)
  console.log('OK', file)
}

for (const f of files) patch(path.join(process.cwd(), f))

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=67')
  fs.writeFileSync(f, h)
}
console.log('v=67')
