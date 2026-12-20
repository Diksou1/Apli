import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  getDocs, 
  query, 
  where 
} from "firebase/firestore";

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

async function check() {
  console.log("=== DIAGNÓSTICO DE ALMACENES ===");
  const almacenesRef = collection(db, "almacenes");
  const almacenesQuery = query(almacenesRef, where("companyId", "==", companyId));
  const almacenesSnap = await getDocs(almacenesQuery);
  almacenesSnap.forEach(d => {
    console.log(`Tienda ID: ${d.id}`, d.data());
  });

  console.log("\n=== DIAGNÓSTICO DE STOCK_ALMACEN ===");
  const stockRef = collection(db, "stock_almacen");
  const stockQuery = query(stockRef, where("companyId", "==", companyId));
  const stockSnap = await getDocs(stockQuery);
  stockSnap.forEach(d => {
    console.log(`Stock Doc ID: ${d.id}`, d.data());
  });

  console.log("\n=== DIAGNÓSTICO DE USUARIOS ===");
  const usersRef = collection(db, "companies", companyId, "users");
  const usersSnap = await getDocs(usersRef);
  usersSnap.forEach(d => {
    console.log(`Usuario ID: ${d.id}`, d.data());
  });
}

check().catch(console.error);
