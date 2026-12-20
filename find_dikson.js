import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collectionGroup, 
  getDocs,
  collection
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

async function find() {
  console.log("🔍 Buscando a Dikson en la base de datos...");
  
  // Buscar en la colección raíz global "users" si existe
  try {
    const rootUsersSnap = await getDocs(collection(db, "users"));
    rootUsersSnap.forEach(d => {
      const data = d.data();
      if (JSON.stringify(data).toLowerCase().includes("dikson")) {
        console.log(`[users raíz] Encontrado:`, d.id, data);
      }
    });
  } catch (e) {
    console.log("No existe colección global users");
  }

  // Buscar en todas las subcolecciones "users"
  const usersGroup = collectionGroup(db, "users");
  const snap = await getDocs(usersGroup);
  snap.forEach(d => {
    const data = d.data();
    if (JSON.stringify(data).toLowerCase().includes("dikson")) {
      console.log(`[Subcolección users] Encontrado en ruta:`, d.ref.path, data);
    }
  });

  console.log("🔍 Búsqueda terminada.");
}

find().catch(console.error);
