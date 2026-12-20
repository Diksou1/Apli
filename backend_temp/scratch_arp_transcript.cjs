const fs = require('fs');
const path = require('path');
const dir = 'C:/Users/Marihuana/.cursor/projects/c-Users-Marihuana-Downloads-Apli/agent-transcripts';
for (const sub of fs.readdirSync(dir)) {
  const f = path.join(dir, sub, sub + '.jsonl');
  if (!fs.existsSync(f)) continue;
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => {
    if (!/assembleDebug|assembleRelease|APLI\.apk|bundleRelease/.test(l)) return;
    let o; try { o = JSON.parse(l); } catch { return; }
    const c = (o.message && o.message.content) || [];
    for (const part of Array.isArray(c) ? c : []) {
      if (part.type === 'tool_use') {
        const cmd = JSON.stringify(part.input);
        if (/assemble|APLI\.apk|bundleRelease/.test(cmd)) console.log(sub.slice(0, 8), '#' + i, cmd.slice(0, 400));
      }
    }
  });
}
