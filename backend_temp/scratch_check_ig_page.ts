
import axios from 'axios';

const pageToken = 'EAAajS27OtpMBRcZA3d334TszOjgmAcHeGn0o5qZBw9sks811ZAe2XYeHOk65z7CJqUXoApvQadsJECu5XZBW1WsERvVHFAHDjJmZAxZAhegQb2GAMn2Q8rNS4dYdcWuU2hHKEsGCw6NBsOxXh8I5jHj7sckFoa6OunBZC12jzTSrCvebTWYs8hbEMGNNv2XZBkyDjJSQWLmGkLBEKHo3i23kYfPsb3Vqf4qsJLQ4q7DdxZAH6';
const pageId = '714463765088903';

async function check() {
  try {
    const res = await axios.get(`https://graph.facebook.com/${pageId}?fields=instagram_business_account&access_token=${pageToken}`);
    console.log('IG Business Account:', JSON.stringify(res.data, null, 2));

    const resSub = await axios.get(`https://graph.facebook.com/${pageId}/subscribed_apps?access_token=${pageToken}`);
    console.log('Subscribed Apps:', JSON.stringify(resSub.data, null, 2));
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

check();
