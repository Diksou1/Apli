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

const userId = "c8fdb794-8784-4ea3-b6d2-b02f5d269af3";
const companyId = "365e5709-fe17-47a3-8455-3a5e699213ba";
const correctTiendaId = `${companyId}2`; // Pantalones Apolo

async function fix() {
  console.log(`🛠️ Corrigiendo tiendaId de Dikson en la base de datos...`);

  // 1. Actualizar en la colección raíz 'users'
  const rootUserRef = doc(db, "users", userId);
  await updateDoc(rootUserRef, { tiendaId: correctTiendaId });
  console.log(`   [OK] root/users/${userId} actualizado con tiendaId: ${correctTiendaId}`);

  // 2. Actualizar en la subcolección 'companies/{companyId}/users'
  const subUserRef = doc(db, "companies", companyId, "users", userId);
  try {
    await updateDoc(subUserRef, { tiendaId: correctTiendaId });
    console.log(`   [OK] companies/${companyId}/users/${userId} actualizado con tiendaId: ${correctTiendaId}`);
  } catch (e) {
    console.log(`   [INFO] No se encontró el usuario en la subcolección, omitiendo.`);
  }

  console.log("🎉 ¡Configuración de Dikson completada con éxito!");
}

fix().catch(console.error);
