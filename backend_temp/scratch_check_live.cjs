(async () => {
  const base = 'https://apli-app.com';
  const html = await (await fetch(base + '/reportes/ia?cb=' + Date.now())).text();
  const cf = html.match(/pix-composer-fix\.js\?v=[^'"]+/);
  const am = html.match(/pix-audio-msg\.js\?v=[^'"]+/);
  console.log('html refs', cf && cf[0], am && am[0]);
  const c = await (await fetch(base + '/assets/' + cf[0] + '&cb=' + Date.now())).text();
  console.log('composer v21', c.includes('composer-fix v21'), 'keepalive 500', c.includes('}, 500)'));
  const a = await (await fetch(base + '/assets/' + am[0] + '&cb=' + Date.now())).text();
  console.log('audio V44', a.includes('__apliPixAudioMsgV44'), 'isChatContainer', a.includes('isChatContainer'));
})();
