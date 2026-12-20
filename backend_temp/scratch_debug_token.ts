
import axios from 'axios';
import { pool } from './src/config/database.js';

async function debugToken() {
  try {
    const companyId = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b';
    const res = await pool.query("SELECT * FROM settings WHERE company_id = $1 AND key = 'instagram_user_access_token'", [companyId]);
    const token = res.rows[0]?.value;
    
    if (!token) {
      console.error('No token found');
      return;
    }

    const GRAPH = 'https://graph.facebook.com/v21.0';
    // Debug token requires app access token or the token itself
    const debugRes = await axios.get(`${GRAPH}/debug_token`, { 
      params: { 
        input_token: token,
        access_token: token 
      } 
    });
    console.log('Token Info:', JSON.stringify(debugRes.data, null, 2));

  } catch (error) {
    console.error('Debug failed:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

debugToken();
