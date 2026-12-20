
import axios from 'axios';
import { pool } from './src/config/database.js';

async function subscribeDirect() {
  try {
    const companyId = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b';
    const res = await pool.query("SELECT * FROM settings WHERE company_id = $1 AND key = 'instagram_user_access_token'", [companyId]);
    const token = res.rows[0]?.value;
    
    const GRAPH = 'https://graph.facebook.com/v21.0';

    console.log('Subscribing app to page using token...');
    const subRes = await axios.post(`${GRAPH}/me/subscribed_apps`, {
      subscribed_fields: 'messages,messaging_postbacks,instagram_manage_messages,instagram_manage_comments'
    }, { params: { access_token: token } });
    
    console.log('Subscription Result:', subRes.data);

    const checkRes = await axios.get(`${GRAPH}/me/subscribed_apps`, { params: { access_token: token } });
    console.log('Active Subscriptions:', JSON.stringify(checkRes.data, null, 2));

  } catch (error) {
    console.error('Failed:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

subscribeDirect();
