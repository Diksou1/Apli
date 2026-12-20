import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, query, where } from "firebase/firestore";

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
  const prodRef = collection(db, "companies", companyId, "productos");
  const prodSnap = await getDocs(prodRef);
  let targetId = null;
  prodSnap.forEach(d => {
    const data = d.data();
    if (data.nombre && data.nombre.includes("ZAPATILLA")) {
      console.log("Producto:", d.id, data.nombre);
      targetId = d.id;
    }
  });

  if (targetId) {
    const stockRef = collection(db, "stock_almacen");
    const stockQuery = query(stockRef, where("companyId", "==", companyId), where("productoId", "==", targetId));
    const stockSnap = await getDocs(stockQuery);
    
    console.log("--- STOCK POR ALMACEN ---");
    let total = 0;
    stockSnap.forEach(d => {
      const data = d.data();
      console.log(`Almacen: ${data.almacenId}, Cantidad: ${data.cantidad}`);
      total += data.cantidad;
    });
    console.log("Total General:", total);
    
    const almacenesRef = collection(db, "companies", companyId, "almacenes");
    const almacenesSnap = await getDocs(almacenesRef);
    console.log("--- ALMACENES ---");
    almacenesSnap.forEach(d => {
      console.log(d.id, d.data().nombre);
    });
  }
}

check().catch(console.error);
