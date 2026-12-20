import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  doc, 
  updateDoc 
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

const userId = "KoyNz2iGo1Njc54c05FdtmvgbYe2";
const companyId = "365e5709-fe17-47a3-8455-3a5e699213ba";
const correctTiendaId = `${companyId}1`; // Tienda Polos Apolos

async function fix() {
  console.log(`🛠️ Corrigiendo tiendaId de Carlos en la base de datos...`);

  // 1. Actualizar en la colección raíz 'users'
  const rootUserRef = doc(db, "users", userId);
  try {
    await updateDoc(rootUserRef, { tiendaId: correctTiendaId });
    console.log(`   [OK] root/users/${userId} actualizado con tiendaId: ${correctTiendaId}`);
  } catch (e) {
    console.log(`   [INFO] No se encontró el usuario en la colección raíz users.`);
  }

  console.log("🎉 ¡Configuración de Carlos completada!");
}

fix().catch(console.error);
