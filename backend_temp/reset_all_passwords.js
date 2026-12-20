import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin
const serviceAccount = JSON.parse(fs.readFileSync(path.join(__dirname, 'serviceAccountKey.json'), 'utf-8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function resetAllPasswords() {
  try {
    const defaultPassword = 'Cubic2026';
    let updatedCount = 0;
    
    console.log('Fetching all users from Firebase Auth...');
    const listUsersResult = await admin.auth().listUsers(1000);
    const authUsers = listUsersResult.users;
    
    console.log('Fetching all users from Firestore collectionGroup...');
    const usersSnapshot = await db.collectionGroup('users').get();
    
    for (const authUser of authUsers) {
      const uid = authUser.uid;
      const email = authUser.email;
      
      try {
        // 1. Update in Firebase Auth
        await admin.auth().updateUser(uid, {
          password: defaultPassword
        });
        
        // 2. Update in Firestore
        // Filter in memory since collectionGroup where() requires index
        const matchingDocs = usersSnapshot.docs.filter(doc => doc.data().email === email);
        
        if (matchingDocs.length > 0) {
            for (const doc of matchingDocs) {
                await doc.ref.update({
                  password: defaultPassword
                });
            }
        } else {
            console.log(`⚠️ Firestore user document not found for ${email}`);
        }
        
        console.log(`✅ Updated password for ${email || uid}`);
        updatedCount++;
      } catch (err) {
        console.error(`❌ Error updating ${email}:`, err.message);
      }
    }
    
    // Also try checking any users in Firestore that weren't in Auth
    console.log('Checking for users in Firestore without Auth...');
    for (const doc of usersSnapshot.docs) {
        const data = doc.data();
        if (data.email && !authUsers.some(au => au.email === data.email)) {
            console.log(`Updating Firestore-only user: ${data.email}`);
            await doc.ref.update({
                password: defaultPassword
            });
        }
    }
    
    console.log(`\n🎉 Success! Updated ${updatedCount} users to default password.`);
  } catch (error) {
    console.error('Fatal Error:', error);
  } finally {
    process.exit(0);
  }
}

resetAllPasswords();
