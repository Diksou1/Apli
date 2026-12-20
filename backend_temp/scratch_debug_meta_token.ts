
import axios from 'axios';

const token = 'EAAajS27OtpMBRVPKeskJHIh6eJzy7BPZCg15U2MSj1cSJFaPurFHNFXHWKNdAunEY0AU5vG19pBlr9A9BTOABO5wf6G2ppHSUEqCL1VYBqRHdGWteYan1I0hhBiysoHcGWm5AlbGPij4sZB7BZAOrmB1evmEgZBZCQuJQNm3fZBZCgPwbJf94WdDiIpcM8yj6xL18W15bAYHbIivBRvOpWeSOlfmLnTSZB2ZC1jvY9krfsPFVyuyP5DxF5VFCpVxsINzpTBX8Wrwu9Wn7ZC7p4';

async function check() {
  try {
    const res = await axios.get(`https://graph.facebook.com/me/permissions?access_token=${token}`);
    console.log('Permissions:', JSON.stringify(res.data, null, 2));
    
    const resMe = await axios.get(`https://graph.facebook.com/me?fields=id,name&access_token=${token}`);
    console.log('Me:', JSON.stringify(resMe.data, null, 2));

    const resAccounts = await axios.get(`https://graph.facebook.com/me/accounts?access_token=${token}`);
    console.log('Accounts (Pages):', JSON.stringify(resAccounts.data, null, 2));
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

check();
