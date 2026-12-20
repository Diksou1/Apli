import axios from 'axios';

const firebaseApiKey = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA';
const erpCompanyId = 'f50af455-c87d-4927-884d-1b020ea37edb';
const projectId = 'cubic-9dfb1';

async function testSync() {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${erpCompanyId}/products?key=${firebaseApiKey}`;
  
  try {
    const response = await axios.get(url);
    const documents = response.data.documents || [];
    console.log(`Found ${documents.length} products.`);
    if (documents.length > 0) {
      console.log('Full Document [0]:', JSON.stringify(documents[0], null, 2));
    }
  } catch (error) {
    console.log('Error:', error.message);
  }
}

testSync();
