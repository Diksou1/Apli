import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  getDocs, 
  doc, 
  setDoc, 
  deleteDoc, 
  updateDoc, 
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

async function fix() {
  console.log("🛠️ Iniciando corrección y separación de tiendas para:", companyId);

  // 1. Obtener los productos para saber qué ID corresponde a polos y cuál a pantalones
  console.log("\n📦 Cargando catálogo de productos...");
  const productsRef = collection(db, "companies", companyId, "products");
  const productsSnap = await getDocs(productsRef);
  const productsMap = {};
  
  productsSnap.forEach(d => {
    const data = d.data();
    productsMap[d.id] = {
      nombre: data.nombre || "",
      categoria: (data.nombre || "").toLowerCase().includes("pantalon") ? "pantalon" : "polo"
    };
    console.log(` - Producto [${d.id}]: ${data.nombre} (Clasificado como: ${productsMap[d.id].categoria})`);
  });

  // 2. Definir los datos de las dos tiendas
  const storePolosId = `${companyId}1`;
  const storePantalonesId = `${companyId}2`;

  const storePolosData = {
    companyId: companyId,
    nombre: "Tienda Polos Apolos",
    direccion: "Dirección Principal",
    responsable: "Carlos",
    telefono: "",
    estado: "Activo",
    tipo: "tienda",
    notas: "Tienda principal creada automáticamente durante el registro"
  };

  const storePantalonesData = {
    companyId: companyId,
    nombre: "Pantalones Apolo",
    direccion: "Dirección Principal de Pantalones",
    responsable: "Dikson",
    telefono: "",
    estado: "Activo",
    tipo: "tienda",
    notas: "Tienda secundaria de pantalones"
  };

  console.log("\n🏪 Re-creando las dos tiendas con sus IDs correctos...");
  await setDoc(doc(db, "almacenes", storePolosId), storePolosData);
  console.log(`   [OK] Tienda Polos Apolos re-creada en ID: ${storePolosId}`);
  
  await setDoc(doc(db, "almacenes", storePantalonesId), storePantalonesData);
  console.log(`   [OK] Tienda Pantalones Apolo creada en ID: ${storePantalonesId}`);

  // 3. Asignar los administradores a sus respectivas tiendas
  console.log("\n👥 Migrando cuentas de administradores...");
  const usersRef = collection(db, "companies", companyId, "users");
  const usersSnap = await getDocs(usersRef);

  for (const userDoc of usersSnap.docs) {
    const userData = userDoc.data();
    const email = (userData.email || "").toLowerCase();
    const name = (userData.name || userData.displayName || "").toLowerCase();

    if (email.includes("carlos") || name.includes("carlos")) {
      await updateDoc(userDoc.ref, { tiendaId: storePolosId });
      console.log(`   + Carlos (${userData.email}) asignado a: ${storePolosId} (Polos)`);
    } else if (email.includes("dikson") || name.includes("dikson")) {
      await updateDoc(userDoc.ref, { tiendaId: storePantalonesId });
      console.log(`   + Dikson (${userData.email}) asignado a: ${storePantalonesId} (Pantalones)`);
    }
  }

  // 4. Separar stock en stock_almacen
  console.log("\n📊 Corrigiendo stock de almacén por producto...");
  const stockRef = collection(db, "stock_almacen");
  const stockQuery = query(stockRef, where("companyId", "==", companyId));
  const stockSnap = await getDocs(stockQuery);

  for (const stockDoc of stockSnap.docs) {
    const stockData = stockDoc.data();
    const prodInfo = productsMap[stockData.productoId];
    
    if (prodInfo) {
      if (prodInfo.categoria === "pantalon") {
        await updateDoc(stockDoc.ref, { almacenId: storePantalonesId });
        console.log(`   + Stock del producto "${prodInfo.nombre}" asignado a: ${storePantalonesId} (Pantalones)`);
      } else {
        await updateDoc(stockDoc.ref, { almacenId: storePolosId });
        console.log(`   + Stock del producto "${prodInfo.nombre}" asignado a: ${storePolosId} (Polos)`);
      }
    }
  }

  console.log("\n🎉 ¡CORRECCIÓN COMPLETADA CON ÉXITO! 🎉");
}

fix().catch(console.error);
