import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, updateDoc, doc, query, where } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA",
  authDomain: "cubic-9dfb1.firebaseapp.com",
  projectId: "cubic-9dfb1",
  storageBucket: "cubic-9dfb1.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef123456"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const companyId = '365e5709-fe17-47a3-8455-3a5e699213ba';

async function fixRoles() {
  const usersRef = collection(db, 'companies', companyId, 'users');
  const emailsToFix = ['dikson_1@virtual-erp.pe', 'jeampier_123@virtual-erp.pe'];

  console.log(`Buscando usuarios para actualizar a admin...`);
  
  for (const email of emailsToFix) {
    const q1 = query(usersRef, where('email', '==', email));
    const snapshot = await getDocs(q1);
    
    if (snapshot.empty) {
      console.log(`No se encontró el usuario con email: ${email}`);
    } else {
      snapshot.forEach(async (userDoc) => {
        const userData = userDoc.data();
        console.log(`Encontrado ${email}. Rol actual: ${userData.roleId || userData.role}`);
        
        await updateDoc(userDoc.ref, {
          roleId: 'admin',
          role: 'admin'
        });
        
        console.log(`✅ Actualizado ${email} a Admin.`);
      });
    }
  }
}

fixRoles().then(() => {
  setTimeout(() => process.exit(0), 3000);
}).catch(console.error);
