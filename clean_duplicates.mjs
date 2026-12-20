import { initializeApp } from "firebase/app";
import { getFirestore, doc, collection, getDocs, deleteDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA",
  authDomain: "cubic-9dfb1.firebaseapp.com",
  databaseURL: "https://cubic-9dfb1-default-rtdb.firebaseio.com",
  projectId: "cubic-9dfb1",
  storageBucket: "cubic-9dfb1.firebasestorage.app",
  messagingSenderId: "678007643078",
  appId: "1:678007643078:web:3b4d11c097f35d7356f0c7"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const companyId = "365e5709-fe17-47a3-8455-3a5e699213ba";

const validUids = {
  "dikson_1@virtual-erp.pe": "kBQ9CrTxZgffzDK0XR8gDsSVg0H2",
  "jeampier_123@virtual-erp.pe": "WCc5wP5yvHMH6h9oytLVwA75aMn2",
  "carlos_2026@virtual-erp.pe": "KEEP_ALL",
  "Apolo@25": "KEEP_ALL" // just in case
};

async function cleanDuplicates() {
  try {
    console.log(`Buscando duplicados en la empresa ${companyId}...`);
    const usersSnap = await getDocs(collection(db, "companies", companyId, "users"));
    
    let deletedCount = 0;

    for (const userDoc of usersSnap.docs) {
      const data = userDoc.data();
      const email = data.email || data.correo; // assuming email field
      
      if (email === "dikson_1@virtual-erp.pe" || email === "jeampier_123@virtual-erp.pe") {
        const validUid = validUids[email];
        // If the document ID doesn't match the valid UID, delete it
        if (userDoc.id !== validUid) {
           console.log(`🗑️ Eliminando duplicado de ${email}: ID de documento = ${userDoc.id}`);
           await deleteDoc(doc(db, "companies", companyId, "users", userDoc.id));
           // Also delete from global users collection if it exists
           try { await deleteDoc(doc(db, "users", userDoc.id)); } catch(e){}
           deletedCount++;
        } else {
           console.log(`✅ Manteniendo documento correcto de ${email}: ID = ${userDoc.id}`);
        }
      }
    }

    console.log(`🎉 Se eliminaron ${deletedCount} documentos duplicados u huérfanos.`);
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}

cleanDuplicates();
