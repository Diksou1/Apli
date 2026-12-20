const fs = require('fs');

function patchAudio(path) {
  let a = fs.readFileSync(path, 'utf8');

  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV43) return\n  window.__apliPixAudioMsgV43 = true\n  for (var _av = 1; _av <= 42; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );

  // 1) Replace broad floating CSS with class-scoped only
  a = a.replace(
    /,\n      \/\* Chat flotante: anclado top\+bottom[\s\S]*?padding-bottom:8px!important;\}'/g,
    ",\n" +
      "      /* Solo chat FLOTANTE (nunca /reportes/ia) */\n" +
      "      '.apli-pix-float-panel{',\n" +
      "      'top:16px!important;bottom:16px!important;height:auto!important;max-height:none!important;',\n" +
      "      'display:flex!important;flex-direction:column!important;}',\n" +
      "      '.apli-pix-float-panel > .overflow-y-auto,',\n" +
      "      '.apli-pix-float-panel > .flex-1{',\n" +
      "      'flex:1 1 0%!important;min-height:0!important;max-height:none!important;overflow-y:auto!important;}',\n" +
      "      '.apli-pix-float-panel > .border-t{',\n" +
      "      'margin-top:auto!important;flex:0 0 auto!important;padding-top:8px!important;padding-bottom:8px!important;}',\n" +
      "      /* /reportes/ia: composer siempre al fondo tras audio */\n" +
      "      'html.apli-pix-pro .apli-pix-pro-root{display:flex!important;flex-direction:column!important;min-height:0!important;}',\n" +
      "      'html.apli-pix-pro #apli-pix-rescue-composer{',\n" +
      "      'flex:0 0 auto!important;margin-top:auto!important;order:9999!important;position:relative!important;',\n" +
      "      'top:auto!important;bottom:auto!important;width:100%!important;}'"
  );

  // Soften row collapse — keep avatar row from collapsing the scroll layout
  a = a.replace(
    "'.justify-end:has(+ .apli-pix-audio-wrap.is-user),',\n" +
      "      '.justify-start:has(+ .apli-pix-audio-wrap.is-bot),',\n" +
      "      '.justify-start[data-apli-await-audio=\"1\"]{margin-bottom:0!important;min-height:0!important;}'",
    "'.justify-end:has(+ .apli-pix-audio-wrap.is-user),',\n" +
      "      '.justify-start:has(+ .apli-pix-audio-wrap.is-bot),',\n" +
      "      '.justify-start[data-apli-await-audio=\"1\"]{margin-bottom:0!important;min-height:0!important;height:0!important;overflow:hidden!important;padding:0!important;border:0!important;}'"
  );

  // Fix wrap margin that clips under header
  a = a.replace(
    "'.apli-pix-audio-wrap{display:flex;width:100%;box-sizing:border-box;padding:0 12px 10px;margin-top:-4px;}'",
    "'.apli-pix-audio-wrap{display:flex;width:100%;box-sizing:border-box;padding:4px 12px 10px;margin-top:0;}'"
  );

  // 2) flush: only floating, mark class, never touch reportes/ia
  const flushSafe = `function flushFloatingChatFooter() {
    try {
      if (onReportesIa()) {
        repairReportesIaLayout()
        return
      }
      var panel = floatingPanel()
      if (!panel) return
      panel.classList.add('apli-pix-float-panel')
      panel.style.setProperty('top', '16px', 'important')
      panel.style.setProperty('bottom', '16px', 'important')
      panel.style.setProperty('height', 'auto', 'important')
      panel.style.setProperty('max-height', 'none', 'important')
      panel.style.setProperty('min-height', '0', 'important')
      panel.style.setProperty('display', 'flex', 'important')
      panel.style.setProperty('flex-direction', 'column', 'important')
      var kids = panel.children
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i]
        var cls = String(el.className || '')
        if (/\\bborder-t\\b/.test(cls)) {
          el.style.setProperty('margin-top', 'auto', 'important')
          el.style.setProperty('flex', '0 0 auto', 'important')
          el.style.setProperty('padding-top', '8px', 'important')
          el.style.setProperty('padding-bottom', '8px', 'important')
        } else if (/\\boverflow-y-auto\\b/.test(cls) || /\\bflex-1\\b/.test(cls)) {
          el.style.setProperty('flex', '1 1 0%', 'important')
          el.style.setProperty('min-height', '0', 'important')
          el.style.setProperty('max-height', 'none', 'important')
          el.style.setProperty('overflow-y', 'auto', 'important')
        }
      }
    } catch (eF) {}
  }

  function repairReportesIaLayout() {
    try {
      if (!onReportesIa()) return
      var root = document.querySelector('.apli-pix-pro-root')
      if (!root) return
      root.style.setProperty('display', 'flex', 'important')
      root.style.setProperty('flex-direction', 'column', 'important')
      root.style.setProperty('min-height', '0', 'important')
      // Rescue composer SIEMPRE al final del root (nunca dentro del scroll)
      var rescue = document.getElementById('apli-pix-rescue-composer')
      if (rescue) {
        if (rescue.parentElement !== root) root.appendChild(rescue)
        rescue.style.setProperty('display', 'block', 'important')
        rescue.style.setProperty('flex', '0 0 auto', 'important')
        rescue.style.setProperty('margin-top', 'auto', 'important')
        rescue.style.setProperty('order', '9999', 'important')
        rescue.style.setProperty('position', 'relative', 'important')
        rescue.style.setProperty('top', 'auto', 'important')
        rescue.style.setProperty('bottom', 'auto', 'important')
        rescue.style.setProperty('width', '100%', 'important')
      }
      // Mensajes: flex grow
      var kids = root.children
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i]
        if (el.id === 'apli-pix-rescue-composer') continue
        var cls = String(el.className || '')
        if (/overflow-y-auto|flex-1/.test(cls) && !/mt-auto/.test(cls)) {
          el.style.setProperty('flex', '1 1 0%', 'important')
          el.style.setProperty('min-height', '0', 'important')
          el.style.setProperty('overflow-y', 'auto', 'important')
        }
        if (/apli-pix-composer-foot|mt-auto/.test(cls) && el.id !== 'apli-pix-rescue-composer') {
          // pie nativo oculto por composer-fix
          el.style.setProperty('flex', '0 0 0px', 'important')
          el.style.setProperty('max-height', '0', 'important')
          el.style.setProperty('overflow', 'hidden', 'important')
        }
      }
      // WA bar host must stay inside rescue, not page
      var bar = document.getElementById('apli-pix-wa-rec')
      if (bar && rescue && bar.parentElement !== rescue) {
        try { rescue.insertBefore(bar, rescue.firstChild) } catch (eM) {}
      }
    } catch (eR) {}
  }`;

  if (a.includes('function flushFloatingChatFooter')) {
    a = a.replace(
      /function flushFloatingChatFooter\(\) \{[\s\S]*?\n  \}(?:\n\n  function repairReportesIaLayout\(\) \{[\s\S]*?\n  \})?/,
      flushSafe
    );
  }

  // findComposerRow: on reportes prefer #apli-pix-rescue-composer as host
  a = a.replace(
    `function findComposerRow() {
    var input = findChatInput()
    if (!input) return null
    // Footer con border-t (chat flotante / layouts viejos)
    var foot = input.closest('.border-t') || input.closest('[class*="border-t"]')
    if (foot) return foot`,
    `function findComposerRow() {
    var input = findChatInput()
    if (!input) return null
    // /reportes/ia: host = rescue composer (NUNCA el root de página)
    var rescueHost = input.closest('#apli-pix-rescue-composer')
    if (rescueHost) return rescueHost
    // Footer con border-t (chat flotante / layouts viejos)
    var foot = input.closest('.border-t') || input.closest('[class*="border-t"]')
    if (foot) {
      // No confundir un border-t del layout de página
      if (onReportesIa() && foot.classList && foot.classList.contains('apli-pix-pro-root')) return null
      if (onReportesIa() && foot.querySelector && foot.querySelector('.apli-pix-pro-root')) return null
      return foot
    }`
  );

  // After a2a send / tick, repair layout
  if (!a.includes('repairReportesIaLayout()')) {
    a = a.replace(
      'flushFloatingChatFooter()\n    // restoreAllAudioNow',
      'flushFloatingChatFooter()\n    repairReportesIaLayout()\n    // restoreAllAudioNow'
    );
  }

  fs.writeFileSync(path, a);
  console.log(
    'audio',
    'V43',
    a.includes('V43'),
    'float-panel',
    a.includes('apli-pix-float-panel'),
    'repair',
    a.includes('repairReportesIaLayout'),
    'no broad fixed.right-6 css',
    !a.includes("div.fixed.right-6.flex.flex-col.rounded-2xl.shadow-2xl{")
  );
}

patchAudio('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js');
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js'
);

// composer-fix: bump rescue stickiness
function patchComposer(path) {
  let c = fs.readFileSync(path, 'utf8');
  // bump version comment
  c = c.replace(/PIX composer fix v\d+/, 'PIX composer fix v20');
  c = c.replace(/composer-fix v\d+/, 'composer-fix v20');
  c = c.replace(/__apliPixComposerFixV\d+/g, '__apliPixComposerFixV20');

  // Strengthen rescue CSS
  if (!c.includes('order:9999')) {
    c = c.replace(
      "'#apli-pix-rescue-composer{',\n      'flex:0 0 auto;width:100%;box-sizing:border-box;padding:10px 12px 14px;',",
      "'#apli-pix-rescue-composer{',\n      'flex:0 0 auto!important;width:100%;box-sizing:border-box;padding:10px 12px 14px;',\n      'margin-top:auto!important;order:9999!important;position:relative!important;',"
    );
  }

  // After mountRescue, force append to root end
  if (!c.includes('/* rescue-tail */')) {
    c = c.replace(
      'if (el.parentElement !== root) root.appendChild(el)',
      "if (el.parentElement !== root || root.lastElementChild !== el) root.appendChild(el) /* rescue-tail */"
    );
  }

  fs.writeFileSync(path, c);
  console.log('composer', path.split('/').pop(), c.includes('order:9999'), c.includes('v20') || c.includes('V20'));
}

patchComposer('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js');
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-composer-fix.js'
);

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=43');
  h = h.replace(/pix-composer-fix\.js\?v=\d+/g, 'pix-composer-fix.js?v=20');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('v=43'), h.includes('composer-fix.js?v=20'));
}
