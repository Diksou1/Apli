/**
 * Patch production api.js to expose /arp-payment before authMiddleware.
 * Runs inside the production container during image build.
 */
import fs from 'fs';

const API = '/app/dist/routes/api.js';
let src = fs.readFileSync(API, 'utf8');

if (!src.includes("handleArpPaymentRegister")) {
  // Add import near other controller imports
  if (src.includes("handleYapePayment")) {
    src = src.replace(
      /import \{ handleYapePayment \} from '[^']+';/,
      (m) => `${m}\nimport { handleArpPaymentRegister } from '../controllers/arpPaymentController.js';`
    );
  } else {
    src = src.replace(
      /import \{ authMiddleware \} from/,
      `import { handleArpPaymentRegister } from '../controllers/arpPaymentController.js';\nimport { authMiddleware } from`
    );
  }
}

if (!src.includes("router.post('/arp-payment'")) {
  // Prefer inserting right after yape routes; else before authMiddleware
  if (src.includes("router.post('/yape-event'")) {
    src = src.replace(
      /router\.post\('\/yape-event',\s*handleYapePayment\);/,
      (m) => `${m}\nrouter.post('/arp-payment', handleArpPaymentRegister);\nrouter.post('/arp/payments/register', handleArpPaymentRegister);`
    );
  } else if (src.includes('router.use(authMiddleware)')) {
    src = src.replace(
      'router.use(authMiddleware)',
      `router.post('/arp-payment', handleArpPaymentRegister);\nrouter.post('/arp/payments/register', handleArpPaymentRegister);\nrouter.use(authMiddleware)`
    );
  } else {
    throw new Error('Could not find insertion point for arp-payment route');
  }
}

fs.writeFileSync(API, src);
console.log('Patched /app/dist/routes/api.js with /arp-payment');
