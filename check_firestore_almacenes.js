import { initializeApp } from "firebase/app";
import { getFirestore, collection, query, where, getDocs } from "firebase/firestore";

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

async function checkAlmacenes() {
  try {
    const companyId = "4c116e1a-748b-4cca-94b5-889c0ad71509";
    const almacenesRef = collection(db, "almacenes");
    const q = query(almacenesRef, where("companyId", "==", companyId));
    const querySnapshot = await getDocs(q);

    console.log("=== FIRESTORE ALMACENES ===");
    querySnapshot.forEach((doc) => {
      console.log({
        id: doc.id,
        ...doc.data()
      });
    });
  } catch (error) {
    console.error("Error fetching almacenes:", error);
  }
}

checkAlmacenes();
