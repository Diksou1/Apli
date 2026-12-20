
import axios from 'axios';
import { pool } from './src/config/database.js';

async function fixSubscription() {
  try {
    // Get settings for the company
    const companyId = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b';
    const res = await pool.query("SELECT * FROM settings WHERE company_id = $1 AND key IN ('instagram_user_access_token', 'instagram_facebook_page_id')", [companyId]);
    const settings = Object.fromEntries(res.rows.map(r => [r.key, r.value]));
    
    const userToken = settings.instagram_user_access_token;
    const pageId = settings.instagram_facebook_page_id;
    
    if (!userToken || !pageId) {
      console.error('Missing token or pageId', { userToken: !!userToken, pageId: !!pageId });
      return;
    }

    console.log('Using Page ID:', pageId);

    // 1. Get Page Access Token
    const GRAPH = 'https://graph.facebook.com/v21.0';
    const accountsRes = await axios.get(`${GRAPH}/me/accounts`, { params: { access_token: userToken } });
    const pages = accountsRes.data.data || [];
    const targetPage = pages.find(p => p.id === pageId);
    
    if (!targetPage) {
      console.error('Page not found in user accounts. Pages found:', pages.map(p => p.id));
      return;
    }

    const pageToken = targetPage.access_token;
    console.log('Obtained Page Access Token');

    // 2. Subscribe App to Page
    const subRes = await axios.post(`${GRAPH}/${pageId}/subscribed_apps`, {
      subscribed_fields: 'messages,messaging_postbacks,instagram_manage_messages,instagram_manage_comments'
    }, { params: { access_token: pageToken } });
    
    console.log('Subscription Result:', subRes.data);

    // 3. Check if it's already subscribed
    const checkRes = await axios.get(`${GRAPH}/${pageId}/subscribed_apps`, { params: { access_token: pageToken } });
    console.log('Current Subscriptions:', checkRes.data);

  } catch (error) {
    console.error('Fix failed:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

fixSubscription();
