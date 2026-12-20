/**
 * Patch production outboundWebhookService to always send companyId/IDST
 * so the ERP bot can resolve the store.
 */
import fs from 'fs';

const TARGET = '/app/dist/services/outboundWebhookService.js';
let src = fs.readFileSync(TARGET, 'utf8');

// Ensure resolveErpStoreId import exists
if (!src.includes("resolveErpStoreId")) {
  if (src.includes("from '../controllers/aiAutomationController.js'")) {
    src = src.replace(
      "from '../controllers/aiAutomationController.js';",
      "from '../controllers/aiAutomationController.js';\nimport { resolveErpStoreId } from './erpIdResolver.js';"
    );
  } else {
    throw new Error('Could not find import insertion point');
  }
}

// Prefer user.company_id fallback
if (!src.includes('user.company_id')) {
  src = src.replace(
    /const companyId = message\.company_id;/,
    "const companyId = message.company_id || user?.company_id;"
  );
  // user is declared after companyId in some versions — fix order if needed
  if (src.includes('const companyId = message.company_id || user?.company_id;') &&
      src.indexOf('const companyId = message.company_id || user?.company_id;') <
      src.indexOf('const user = await UserModel.findById')) {
    // Reorder: move companyId resolution after user fetch
    src = src.replace(
      /const slotId = message\.slot_id \|\| 'slot-1';\s*const companyId = message\.company_id \|\| user\?\.company_id;/,
      "const slotId = message.slot_id || 'slot-1';"
    );
    src = src.replace(
      /(const user = await UserModel\.findById\(message\.user_id\);\s*if \(!user\)\s*return;)/,
      "$1\n            const companyId = message.company_id || user.company_id;"
    );
  }
}

// Ensure payload includes companyId fields
if (!src.includes('companyId: erpStoreId') && !src.includes('companyId:')) {
  src = src.replace(
    /is_bot_enabled:\s*user\.is_bot_enabled,/,
    `is_bot_enabled: user.is_bot_enabled,\n                    companyId: (typeof erpStoreId !== 'undefined' ? erpStoreId : null) || companyId || null,\n                    company_id: (typeof erpStoreId !== 'undefined' ? erpStoreId : null) || companyId || null,\n                    crmCompanyId: companyId || null,`
  );
}

// Ensure erpStoreId is resolved
if (!src.includes('const erpStoreId = await resolveErpStoreId')) {
  src = src.replace(
    /(const companyId = message\.company_id \|\| user\.company_id;)/,
    `$1\n            const erpStoreId = await resolveErpStoreId(companyId, slotId);`
  );
  if (!src.includes('const erpStoreId = await resolveErpStoreId')) {
    src = src.replace(
      /(if \(!user\)\s*return;)/,
      `$1\n            const companyId = message.company_id || user.company_id;\n            const erpStoreId = await resolveErpStoreId(companyId, slotId);`
    );
  }
}

// Make sure payload uses erpStoreId if we added resolve
if (src.includes('erpStoreId') && !src.includes('companyId: erpStoreId') && !src.includes('companyId: (typeof erpStoreId')) {
  src = src.replace(
    /is_bot_enabled:\s*user\.is_bot_enabled,/,
    `is_bot_enabled: user.is_bot_enabled,\n                    companyId: erpStoreId || companyId || null,\n                    company_id: erpStoreId || companyId || null,\n                    crmCompanyId: companyId || null,`
  );
}

fs.writeFileSync(TARGET, src);
console.log('Patched outboundWebhookService.js with companyId/IDST');
