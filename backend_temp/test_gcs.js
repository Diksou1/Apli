import { Storage } from '@google-cloud/storage';

const BUCKET_NAME = "iconos-crm-media";
const storage = new Storage();

async function testGCS() {
  try {
    const bucket = storage.bucket(BUCKET_NAME);
    const [exists] = await bucket.exists();
    console.log(`Bucket ${BUCKET_NAME} exists: ${exists}`);
    
    if (exists) {
        const [files] = await bucket.getFiles({ maxResults: 1 });
        console.log(`Found ${files.length} files. First: ${files[0]?.name}`);
    }
  } catch (e) {
    console.error('GCS TEST ERROR:', e);
  } finally {
    process.exit();
  }
}

testGCS();
