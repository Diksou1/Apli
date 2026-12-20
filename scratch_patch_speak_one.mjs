import fs from 'fs'

const bundle = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js'
let s = fs.readFileSync(bundle, 'utf8')

const needle = 'const y=[...v,C];i(y),await f(y)}catch(S){console.error("Error al consultar IA:",S);'
const insert =
  'const y=[...v,C];i(y),await f(y);try{var __pixT=String(k||"");window.__apliPixLastAssistant=__pixT;if(typeof window.__apliPixOnAssistantReply==="function")window.__apliPixOnAssistantReply(__pixT)}catch(__pixE){}}catch(S){console.error("Error al consultar IA:",S);'

if (!s.includes(needle)) {
  console.error('MISS sendMessage hook')
  process.exit(1)
}
if (s.includes('__apliPixOnAssistantReply(__pixT)')) {
  console.log('bundle already patched')
} else {
  s = s.replace(needle, insert)
  fs.writeFileSync(bundle, s)
  console.log('OK: sendMessage → solo ese mensaje a __apliPixOnAssistantReply')
}
