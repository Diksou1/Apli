import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, deleteDoc, updateDoc } from 'firebase/firestore';

const firebaseConfig = {
    apiKey: "dummy",
    authDomain: "cubic-9dfb1.firebaseapp.com",
    projectId: "cubic-9dfb1",
    storageBucket: "cubic-9dfb1.firebasestorage.app",
    messagingSenderId: "dummy",
    appId: "dummy"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function fix() {
    const companiesSnap = await getDocs(collection(db, 'companies'));
    for (const companyDoc of companiesSnap.docs) {
        const companyId = companyDoc.id;
        console.log("Checking company:", companyId);
        
        const pSnap = await getDocs(collection(db, `companies/${companyId}/products`));
        const productos = [];
        pSnap.forEach(d => productos.push({id: d.id, ...d.data()}));
        
        const ivanos = productos.filter(p => p.nombre === 'ZAPATILLA IVANO VARON');
        console.log("Found Ivanos:", ivanos.map(p => ({id: p.id, almacen: p.almacen})));
        
        if (ivanos.length > 1) {
            // Find the original (probably the one with tallas array, or older)
            // If one has "Tienda Polos Apolos" as almacen, that's the clone!
            const clone = ivanos.find(p => p.almacen === 'Tienda Polos Apolos' || p.almacen !== 'PRINCIPAL');
            const original = ivanos.find(p => p.id !== clone?.id);
            
            if (clone && original) {
                console.log("Original ID:", original.id);
                console.log("Clone ID:", clone.id);
                
                // Fix stock_almacen
                const sSnap = await getDocs(collection(db, `companies/${companyId}/stock_almacen`));
                if (sSnap.empty) {
                    console.log("Wait, stock_almacen might be top-level? No, companies/companyId/stock_almacen");
                }
                let updatedStocks = 0;
                for (const d of sSnap.docs) {
                    const s = d.data();
                    if (s.productoId === clone.id) {
                        const newVariantId = s.variantId.replace(clone.id, original.id);
                        await updateDoc(d.ref, {
                            productoId: original.id,
                            variantId: newVariantId
                        });
                        updatedStocks++;
                    }
                }
                console.log("Updated stock entries in new structure:", updatedStocks);
                
                // If top-level stock_almacen exists? (just in case)
                const sSnapOld = await getDocs(collection(db, 'stock_almacen'));
                for (const d of sSnapOld.docs) {
                    const s = d.data();
                    if (s.productoId === clone.id) {
                        const newVariantId = s.variantId.replace(clone.id, original.id);
                        await updateDoc(d.ref, {
                            productoId: original.id,
                            variantId: newVariantId
                        });
                        updatedStocks++;
                    }
                }
                console.log("Updated stock entries in old structure:", updatedStocks);
                
                // Delete clone
                await deleteDoc(doc(db, `companies/${companyId}/products`, clone.id));
                // Delete clone from old structure too if it exists
                await deleteDoc(doc(db, 'productos', clone.id)).catch(()=>null);
                console.log("Deleted clone product.");
            }
        }
    }
    
    process.exit(0);
}

fix();
