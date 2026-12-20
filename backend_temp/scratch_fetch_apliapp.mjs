import https from 'https';
import fs from 'fs';

https.get('https://apli-app.com/', (res) => {
  let d = '';
  res.on('data', (c) => (d += c));
  res.on('end', () => {
    fs.writeFileSync(new URL('./scratch_apliapp.html', import.meta.url), d);
    const scripts = [];
    const re = /src="([^"]+)"/g;
    let m;
    while ((m = re.exec(d))) scripts.push(m[1]);
    console.log('status', res.statusCode);
    console.log(scripts.join('\n'));
  });
}).on('error', (e) => console.error(e));
