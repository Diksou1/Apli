
import { query } from './dist/config/database.js';

async function debugMessenger() {
  try {
    const r = await query("SELECT key, value, company_id FROM settings WHERE key LIKE 'messenger_%'");
    console.log("=== Messenger Settings ===");
    const settings = {};
    r.rows.forEach(row => {
      settings[row.key] = row.value;
      const val = row.key.includes('token') ? (row.value ? row.value.substring(0, 10) + '...' : 'empty') : row.value;
      console.log(`[${row.company_id}] ${row.key}: ${val}`);
    });

    const token = settings['messenger_user_access_token'];
    const pageId = settings['messenger_facebook_page_id'];

    if (!token) {
      console.log("ERROR: No token found in settings");
      return;
    }

    console.log("\n--- Testing Token with Meta ---");
    try {
      const meResp = await fetch(`https://graph.facebook.com/v21.0/me?access_token=${token}`);
      const me = await meResp.json();
      if (meResp.ok) {
        console.log("Token is VALID. User ID:", me.id, "Name:", me.name);
      } else {
        console.log("Token is INVALID or EXPIRED:", JSON.stringify(me));
      }
    } catch (e) {
      console.log("Error testing token:", e.message);
    }

    if (pageId) {
      console.log("\n--- Testing Page Access & Subscription ---");
      try {
        const accountsResp = await fetch(`https://graph.facebook.com/v21.0/me/accounts?access_token=${token}`);
        const accounts = await accountsResp.json();
        if (!accountsResp.ok) {
           console.log("Error fetching accounts:", JSON.stringify(accounts));
        } else {
          const page = accounts.data.find(p => p.id === pageId);
          if (page) {
            console.log("Page found in accounts. Page Name:", page.name);
            const pageToken = page.access_token;
            
            const subsResp = await fetch(`https://graph.facebook.com/v21.0/${pageId}/subscribed_apps?access_token=${pageToken}`);
            const subs = await subsResp.json();
            console.log("Subscriptions:", JSON.stringify(subs.data, null, 2));

            // Check what fields are subscribed
            if (subs.data && subs.data.length > 0) {
              subs.data.forEach(sub => {
                console.log(`App: ${sub.name} (${sub.id}). Subscribed fields:`, sub.subscribed_fields);
              });
            } else {
              console.log("WARNING: No subscriptions found for this page! This is why messages are not arriving.");
            }
            
          } else {
            console.log("ERROR: Selected Page ID ("+pageId+") not found in user's accounts list. Available pages:");
            accounts.data.forEach(p => console.log(` - ${p.name} (${p.id})`));
          }
        }
      } catch (e) {
        console.log("Error checking page/subscriptions:", e.message);
      }
    }

  } catch (err) {
    console.error("General Error:", err);
  } finally {
    process.exit(0);
  }
}

debugMessenger();
