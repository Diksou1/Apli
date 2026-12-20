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

async function runMigration() {
  console.log("🚀 Iniciando migración de IDs de tiendas para la empresa:", companyId);

  // 1. Obtener todas las tiendas de esta empresa
  const almacenesRef = collection(db, "almacenes");
  const almacenesQuery = query(almacenesRef, where("companyId", "==", companyId));
  const almacenesSnap = await getDocs(almacenesQuery);

  const stores = [];
  almacenesSnap.forEach(d => {
    stores.push({ id: d.id, ...d.data() });
  });

  console.log(`📦 Se encontraron ${stores.length} tiendas registradas.`);
  stores.forEach(s => {
    console.log(` - ID: ${s.id} | Nombre: ${s.nombre}`);
  });

  // Determinar la asignación de nuevos IDs
  // Queremos: 
  // Tienda Polos Apolos -> ...ba1
  // Pantalones Apolo -> ...ba2
  const migrations = [];

  for (const store of stores) {
    let targetId = null;
    const name = (store.nombre || "").toLowerCase();
    
    if (name.includes("polo")) {
      targetId = `${companyId}1`;
    } else if (name.includes("pantalon")) {
      targetId = `${companyId}2`;
    } else {
      // Por si hay algún otro almacén/tienda
      targetId = `${companyId}3`;
    }

    if (store.id === targetId) {
      console.log(`✅ La tienda "${store.nombre}" ya tiene el ID correcto: ${store.id}`);
    } else {
      migrations.push({
        oldId: store.id,
        newId: targetId,
        data: store
      });
    }
  }

  if (migrations.length === 0) {
    console.log("✨ No hay tiendas pendientes de migración.");
    return;
  }

  console.log(`\n🔄 Procesando ${migrations.length} migraciones de tiendas...`);

  for (const migration of migrations) {
    const { oldId, newId, data } = migration;
    console.log(`\nMigrando "${data.nombre}": [${oldId}] ➡️ [${newId}]`);

    // A. Crear nuevo documento con el nuevo ID
    const newDocRef = doc(db, "almacenes", newId);
    const cleanedData = { ...data };
    delete cleanedData.id; // Evitar duplicar el ID en los datos internos
    
    await setDoc(newDocRef, cleanedData);
    console.log(`   + Documento de tienda creado con ID: ${newId}`);

    // B. Migrar Colección: users (subcolección de companies)
    const usersRef = collection(db, "companies", companyId, "users");
    const usersSnap = await getDocs(usersRef);
    let migratedUsersCount = 0;
    
    for (const userDoc of usersSnap.docs) {
      const userData = userDoc.data();
      if (userData.tiendaId === oldId) {
        await updateDoc(userDoc.ref, { tiendaId: newId });
        migratedUsersCount++;
      }
    }
    console.log(`   + Migrados ${migratedUsersCount} usuarios de la tienda.`);

    // C. Migrar Colección: stock_almacen (colección raíz)
    const stockRef = collection(db, "stock_almacen");
    const stockQuery = query(stockRef, where("companyId", "==", companyId), where("almacenId", "==", oldId));
    const stockSnap = await getDocs(stockQuery);
    let migratedStockCount = 0;

    for (const stockDoc of stockSnap.docs) {
      await updateDoc(stockDoc.ref, { almacenId: newId });
      migratedStockCount++;
    }
    console.log(`   + Migrados ${migratedStockCount} registros de stock.`);

    // D. Migrar Colección: stockMovements (subcolección de companies)
    const movementsRef = collection(db, "companies", companyId, "stockMovements");
    const movementsSnap = await getDocs(movementsRef);
    let migratedMovementsCount = 0;

    for (const moveDoc of movementsSnap.docs) {
      const moveData = moveDoc.data();
      const updates = {};
      if (moveData.almacenId === oldId) updates.almacenId = newId;
      if (moveData.almacenOrigenId === oldId) updates.almacenOrigenId = newId;
      if (moveData.almacenDestinoId === oldId) updates.almacenDestinoId = newId;

      if (Object.keys(updates).length > 0) {
        await updateDoc(moveDoc.ref, updates);
        migratedMovementsCount++;
      }
    }
    console.log(`   + Migrados ${migratedMovementsCount} movimientos del Kardex.`);

    // E. Migrar Colección: orders (ventas) (subcolección de companies)
    const ordersRef = collection(db, "companies", companyId, "orders");
    const ordersSnap = await getDocs(ordersRef);
    let migratedOrdersCount = 0;

    for (const orderDoc of ordersSnap.docs) {
      const orderData = orderDoc.data();
      if (orderData.almacenId === oldId || orderData.tiendaId === oldId) {
        await updateDoc(orderDoc.ref, { 
          almacenId: newId,
          tiendaId: newId
        });
        migratedOrdersCount++;
      }
    }
    console.log(`   + Migradas ${migratedOrdersCount} ventas.`);

    // F. Migrar Colección: transfers (transferencias) (subcolección de companies)
    const transfersRef = collection(db, "companies", companyId, "transfers");
    const transfersSnap = await getDocs(transfersRef);
    let migratedTransfersCount = 0;

    for (const transferDoc of transfersSnap.docs) {
      const transferData = transferDoc.data();
      const updates = {};
      if (transferData.almacenOrigenId === oldId) updates.almacenOrigenId = newId;
      if (transferData.almacenDestinoId === oldId) updates.almacenDestinoId = newId;

      if (Object.keys(updates).length > 0) {
        await updateDoc(transferDoc.ref, updates);
        migratedTransfersCount++;
      }
    }
    console.log(`   + Migradas ${migratedTransfersCount} transferencias.`);

    // G. Eliminar el documento antiguo de la tienda
    const oldDocRef = doc(db, "almacenes", oldId);
    await deleteDoc(oldDocRef);
    console.log(`   - Documento antiguo con ID ${oldId} eliminado.`);
  }

  console.log("\n🎉 ¡MIGRACIÓN COMPLETADA CON ÉXITO! 🎉");
}

runMigration().catch(err => {
  console.error("❌ Error durante la migración:", err);
});
