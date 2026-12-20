
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, updateDoc, getDocs, collection, query, where } from 'firebase/firestore';

const firebaseConfig = {
  databaseURL: 'https://cubic-9dfb1-default-rtdb.firebaseio.com',
  projectId: 'cubic-9dfb1',
  storageBucket: 'cubic-9dfb1.firebasestorage.app',
  appId: '1:678007643078:web:3b4d11c097f35d7356f0c7'
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function run() {
  try {
    const q = query(collection(db, 'users'), where('email', '==', 'jeampier_123@virtual-erp.pe'));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const docRef = snapshot.docs[0].ref;
      await updateDoc(docRef, { roleId: 'admin', role: 'admin' });
      console.log('Fixed Jeampier globally!');
    } else {
      console.log('Jeampier not found globally');
    }
  } catch(e) {
    console.error(e);
  }
}
run();

