
import axios from 'axios';
import { pool } from './src/config/database.js';

async function subscribe() {
  try {
    const companyId = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b';
    const res = await pool.query("SELECT * FROM settings WHERE company_id = $1 AND key IN ('instagram_user_access_token', 'instagram_facebook_page_id')", [companyId]);
    const settings = Object.fromEntries(res.rows.map(r => [r.key, r.value]));
    
    const userToken = settings.instagram_user_access_token;
    const pageId = settings.instagram_facebook_page_id;
    
    const GRAPH = 'https://graph.facebook.com/v21.0';

    // 1. Get Page Access Token correctly
    console.log('Fetching accounts for token...');
    const accountsRes = await axios.get(`${GRAPH}/me/accounts`, { 
      params: { access_token: userToken, fields: 'id,name,access_token' } 
    });
    
    const pages = accountsRes.data.data || [];
    const targetPage = pages.find(p => p.id === pageId) || pages[0];
    
    if (!targetPage) {
      console.error('No pages found');
      return;
    }

    console.log('Target Page:', targetPage.name, targetPage.id);
    const pageToken = targetPage.access_token;

    // 2. Subscribe
    const subRes = await axios.post(`${GRAPH}/${targetPage.id}/subscribed_apps`, {
      subscribed_fields: 'messages,messaging_postbacks,instagram_manage_messages,instagram_manage_comments'
    }, { params: { access_token: pageToken } });
    
    console.log('Subscription Result:', subRes.data);

    // 3. Verify
    const checkRes = await axios.get(`${GRAPH}/${targetPage.id}/subscribed_apps`, { params: { access_token: pageToken } });
    console.log('Active Subscriptions:', JSON.stringify(checkRes.data, null, 2));

  } catch (error) {
    console.error('Operation failed:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

subscribe();
