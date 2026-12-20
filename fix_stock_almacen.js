import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection,
  collectionGroup,
  query,
  where,
  getDocs,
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

async function fix() {
  console.log("Buscando productos en todos los companies...");
  
  const productosRef = collectionGroup(db, "products");
  const snapshot = await getDocs(productosRef);
  
  let targetProduct = null;
  snapshot.forEach(docSnap => {
    const data = docSnap.data();
    if (data.nombre && data.nombre.toUpperCase().includes("IVANO")) {
      targetProduct = { id: docSnap.id, ref: docSnap.ref, ...data };
    }
  });

  if (!targetProduct) {
    console.log("Producto no encontrado en ninguna empresa.");
    return;
  }
  
  const productoId = targetProduct.id;
  const companyId = targetProduct.companyId;
  console.log("Producto encontrado:", targetProduct.nombre);
  console.log("Producto ID:", productoId, "Company ID:", companyId);
  
  // Actualizar también el producto.stock y stockInicial si están mal
  await updateDoc(targetProduct.ref, {
    stock: 245,
    stockInicial: "245"
  });
  console.log("Producto actualizado en companies/.../products.");

  const stockRef = collection(db, "stock_almacen");
  const qStock = query(stockRef, where("productoId", "==", productoId));
  const stockSnapshot = await getDocs(qStock);
  
  if (stockSnapshot.empty) {
    console.log("No se encontraron registros en stock_almacen para este producto.");
    return;
  }
  
  let found = false;
  for (const docSnap of stockSnapshot.docs) {
    const data = docSnap.data();
    if (parseFloat(data.cantidad) === 250 || parseInt(data.cantidad) === 250 || parseFloat(data.cantidad) === 260) {
      console.log(`Encontrado stock de ${data.cantidad} en almacén ${data.almacenId}. Actualizando a 245...`);
      await updateDoc(docSnap.ref, { cantidad: 245 });
      console.log(`✅ Stock_almacen actualizado exitosamente.`);
      found = true;
    }
  }
  
  if (!found) {
    console.log("No se encontró ningún almacén con stock incorrecto para este producto.");
    console.log("Registros actuales en stock_almacen:");
    stockSnapshot.forEach(d => console.log(d.data()));
  }
  process.exit(0);
}

fix().catch(console.error);
