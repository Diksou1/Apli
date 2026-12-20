
import axios from 'axios';

async function check() {
  try {
    const appId = '1868394237179539';
    const appToken = '1868394237179539|2493037996c5c0836365440751996fbe';
    const res = await axios.get(`https://graph.facebook.com/v22.0/${appId}?fields=link,name,category,app_type&access_token=${appToken}`);
    console.log('App Info:', JSON.stringify(res.data, null, 2));
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

check();
