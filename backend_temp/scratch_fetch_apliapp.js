const https = require('https');
https.get('https://apli-app.com/', (res) => {
  let d = '';
  res.on('data', (c) => (d += c));
  res.on('end', () => {
    const scripts = [];
    const re = /src="([^"]+)"/g;
    let m;
    while ((m = re.exec(d))) scripts.push(m[1]);
    console.log('status', res.statusCode);
    console.log(scripts.filter((s) => /assets|\.js/.test(s)).join('\n'));
    console.log('mentions apk', /apk|Descargar|experiencia óptima/i.test(d));
  });
}).on('error', (e) => console.error(e));
