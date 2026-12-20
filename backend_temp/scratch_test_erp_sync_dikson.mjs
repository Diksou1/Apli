import axios from 'axios';

const firebaseApiKey = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA';
const companyId = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b';
const projectId = 'cubic-9dfb1';

async function testSync() {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${companyId}/products?key=${firebaseApiKey}`;
  
  try {
    const response = await axios.get(url);
    const documents = response.data.documents || [];
    console.log(`Found ${documents.length} products for company ${companyId}.`);
  } catch (error) {
    console.log('Error:', error.message);
    if (error.response) {
      console.log('Status:', error.response.status);
    }
  }
}

testSync();
