
import axios from 'axios';
import { pool } from './src/config/database.js';

async function checkMe() {
  try {
    const companyId = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b';
    const res = await pool.query("SELECT * FROM settings WHERE company_id = $1 AND key = 'instagram_user_access_token'", [companyId]);
    const token = res.rows[0]?.value;
    
    const GRAPH = 'https://graph.facebook.com/v21.0';
    const meRes = await axios.get(`${GRAPH}/me`, { params: { access_token: token, fields: 'id,name' } });
    console.log('Me:', meRes.data);
    
    const accountsRes = await axios.get(`${GRAPH}/me/accounts`, { params: { access_token: token } });
    console.log('Accounts:', accountsRes.data);

  } catch (error) {
    console.error('Failed:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

checkMe();
