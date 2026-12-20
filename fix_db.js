import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, deleteDoc, updateDoc } from 'firebase/firestore';
import fs from 'fs';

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
    const pSnap = await getDocs(collection(db, 'productos'));
    const productos = [];
    pSnap.forEach(d => productos.push({id: d.id, ...d.data()}));
    
    const ivanos = productos.filter(p => p.nombre === 'ZAPATILLA IVANO VARON');
    console.log("Found Ivanos:", ivanos.map(p => ({id: p.id, almacen: p.almacen})));
    
    if (ivanos.length > 1) {
        // Find the original (probably the one with tallas array, or older)
        const original = ivanos.find(p => p.almacen === '365e5709-fe84-4d87-9bc8-8f8303f27de1' || p.almacen === 'PRINCIPAL') || ivanos[0];
        const clone = ivanos.find(p => p.id !== original.id);
        
        console.log("Original ID:", original.id);
        console.log("Clone ID:", clone?.id);
        
        if (clone) {
            // Fix stock_almacen
            const sSnap = await getDocs(collection(db, 'stock_almacen'));
            let updatedStocks = 0;
            for (const d of sSnap.docs) {
                const s = d.data();
                if (s.productoId === clone.id) {
                    // Update to original ID! Note that variantId has clone ID in it!
                    const newVariantId = s.variantId.replace(clone.id, original.id);
                    await updateDoc(d.ref, {
                        productoId: original.id,
                        variantId: newVariantId
                    });
                    updatedStocks++;
                }
            }
            console.log("Updated stock entries:", updatedStocks);
            
            // Delete clone
            await deleteDoc(doc(db, 'productos', clone.id));
            console.log("Deleted clone product.");
        }
    }
    
    process.exit(0);
}

fix();
