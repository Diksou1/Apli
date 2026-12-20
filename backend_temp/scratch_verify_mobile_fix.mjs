import https from 'https';

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    }).on('error', reject);
  });
}

const html = await get('https://apli-app.com/');
console.log('html status', html.status, 'v76?', html.body.includes('index-apli-main.js?v=76'));
const js = await get('https://apli-app.com/assets/index-apli-main.js?v=76');
console.log('js status', js.status, 'len', js.body.length);
console.log('old gate', js.body.includes('o&&!n&&e(!0)'));
console.log('hasSeen still', js.body.includes('hasSeenMobileAppPrompt'));
