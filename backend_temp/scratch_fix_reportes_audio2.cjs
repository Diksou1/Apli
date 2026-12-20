const fs = require('fs');

// --- audio: restore interval hooks ---
{
  const p = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js';
  let a = fs.readFileSync(p, 'utf8');
  if (!a.includes('flushFloatingChatFooter()\n    enhanceAudios()') && !a.includes('flushFloatingChatFooter()\r\n    enhanceAudios()')) {
    a = a.replace(
      /setInterval\(function \(\) \{\r?\n    scan\(\)\r?\n    a2aTick\(\)\r?\n    enhanceAudios\(\)/,
      "setInterval(function () {\n    scan()\n    a2aTick()\n    enhanceAudios()\n    flushFloatingChatFooter()"
    );
  }
  // also after initial a2aTick
  if (!a.includes('a2aTick()\n  flushFloatingChatFooter()') && !a.includes('a2aTick()\r\n  flushFloatingChatFooter()')) {
    a = a.replace(
      /enhanceAudios\(\)\r?\n  healCollapsedChat\(\)\r?\n  a2aTick\(\)/,
      'enhanceAudios()\n  healCollapsedChat()\n  a2aTick()\n  flushFloatingChatFooter()'
    );
  }
  fs.writeFileSync(p, a);
  fs.copyFileSync(p, 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js');
  console.log('interval has flush', a.includes('enhanceAudios()\n    flushFloatingChatFooter()') || a.includes('enhanceAudios()\r\n    flushFloatingChatFooter()'));
}

// --- composer: order + append ---
{
  const p = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js';
  let c = fs.readFileSync(p, 'utf8');
  // normalize line endings for replace then keep file as-is style
  const hadCRLF = c.includes('\r\n');
  let n = c.replace(/\r\n/g, '\n');

  n = n.replace(
    "'#apli-pix-rescue-composer{',\n      'flex:0 0 auto;width:100%;box-sizing:border-box;padding:10px 12px 14px;',\n      'background:transparent;z-index:5;position:relative;margin-top:auto!important;}'",
    "'#apli-pix-rescue-composer{',\n      'flex:0 0 auto!important;width:100%;box-sizing:border-box;padding:10px 12px 14px;',\n      'background:transparent;z-index:5;position:relative;margin-top:auto!important;order:9999!important;}'"
  );

  n = n.replace(
    'if (el.parentElement !== root) root.appendChild(el)',
    'if (el.parentElement !== root || root.lastElementChild !== el) root.appendChild(el)'
  );

  // fitRoot: don't overgrow
  n = n.replace(
    `function fitRoot(root) {
    var top = root.getBoundingClientRect().top
    var h = Math.floor(window.innerHeight - top - 2)
    if (h < 300) h = 300
    if (Math.abs(h - lastH) < 2 && root.style.height === h + 'px') return
    lastH = h
    root.style.setProperty('height', h + 'px', 'important')
    root.style.setProperty('max-height', h + 'px', 'important')
  }`,
    `function fitRoot(root) {
    var top = root.getBoundingClientRect().top
    var h = Math.floor(window.innerHeight - top - 8)
    if (h < 280) h = 280
    var cap = Math.floor(window.innerHeight * 0.92)
    if (h > cap) h = cap
    if (Math.abs(h - lastH) < 2 && root.style.height === h + 'px') return
    lastH = h
    root.style.setProperty('height', h + 'px', 'important')
    root.style.setProperty('max-height', h + 'px', 'important')
    root.style.setProperty('display', 'flex', 'important')
    root.style.setProperty('flex-direction', 'column', 'important')
  }`
  );

  if (hadCRLF) n = n.replace(/\n/g, '\r\n');
  fs.writeFileSync(p, n);
  fs.copyFileSync(p, 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-composer-fix.js');
  console.log('order9999', n.includes('order:9999'), 'fitRoot cap', n.includes('0.92'));
}
