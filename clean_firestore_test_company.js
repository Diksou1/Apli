import { initializeApp } from "firebase/app";
import { getFirestore, collection, query, where, getDocs, deleteDoc, doc } from "firebase/firestore";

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

async function cleanFirestore() {
  try {
    const companyId = "fb802e8e-a12d-4b7c-8a39-be4f6484b783";
    
    console.log("--- CLEANING STORES FROM FIRESTORE ---");
    const almacenesRef = collection(db, "almacenes");
    const qAlmacenes = query(almacenesRef, where("companyId", "==", companyId));
    const snapAlmacenes = await getDocs(qAlmacenes);
    for (const d of snapAlmacenes.docs) {
      await deleteDoc(doc(db, "almacenes", d.id));
      console.log(`Deleted store: ${d.id}`);
    }

    console.log("\n--- CLEANING USERS FROM FIRESTORE ---");
    const userIds = [
      "8a7fcb93-0fbd-4d3c-aa17-9787ee92c9cf",
      "7d256a91-788a-462d-96b7-30165bee4b94"
    ];
    for (const uid of userIds) {
      await deleteDoc(doc(db, "users", uid));
      console.log(`Deleted user from /users/${uid}`);
    }

    console.log("\n--- CLEANING COMPANY DOC FROM FIRESTORE ---");
    await deleteDoc(doc(db, "companies", companyId));
    console.log(`Deleted company: ${companyId}`);

    console.log("\n✅ Firestore clean up completed successfully.");
  } catch (error) {
    console.error("Error cleaning Firestore:", error);
  }
}

cleanFirestore();
