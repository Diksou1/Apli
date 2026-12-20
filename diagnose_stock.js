import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, query, where } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA",
  authDomain: "cubic-9dfb1.firebaseapp.com",
  projectId: "cubic-9dfb1",
  storageBucket: "cubic-9dfb1.firebasestorage.app",
  messagingSenderId: "678007643078",
  appId: "1:678007643078:web:3b4d11c097f35d7356f0c7"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const companyId = "365e5709-fe17-47a3-8455-3a5e699213ba";

async function check() {
  // 1. Lista todos los almacenes
  console.log("=== ALMACENES ===");
  const almacenesRef = collection(db, "almacenes");
  const almacenesSnap = await getDocs(query(almacenesRef, where("companyId", "==", companyId)));
  const almacenes = [];
  almacenesSnap.forEach(d => {
    console.log(`ID: ${d.id} | Nombre: ${d.data().nombre}`);
    almacenes.push({ id: d.id, ...d.data() });
  });

  // 2. Todos los registros de stock_almacen para la zapatilla
  console.log("\n=== STOCK DE ZAPATILLA (todos los almacenes) ===");
  const stockRef = collection(db, "stock_almacen");
  const stockSnap = await getDocs(query(stockRef, where("companyId", "==", companyId)));
  stockSnap.forEach(d => {
    const data = d.data();
    // Solo mostrar los de la zapatilla
    if (data.productoId === "ebwouP6QTC5D6oyjigRs") {
      const almacenNombre = almacenes.find(a => a.id === data.almacenId)?.nombre || "DESCONOCIDO";
      console.log(`AlmacenId: ${data.almacenId} (${almacenNombre}) | variantId: ${data.variantId} | cantidad: ${data.cantidad}`);
    }
  });

  // 3. Usuarios y su tiendaId
  console.log("\n=== USUARIOS Y SU TIENDA ===");
  const usersRef = collection(db, "users");
  const usersSnap = await getDocs(query(usersRef, where("companyId", "==", companyId)));
  usersSnap.forEach(d => {
    const data = d.data();
    console.log(`Email: ${data.email} | tiendaId: ${data.tiendaId}`);
  });
}

check().catch(console.error);
