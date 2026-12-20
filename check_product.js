import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  doc,
  getDoc,
  collection,
  getDocs
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA",
  authDomain: "iconos-sistema-erp.firebaseapp.com",
  projectId: "iconos-sistema-erp",
  storageBucket: "iconos-sistema-erp.appspot.com",
  messagingSenderId: "36725801323",
  appId: "1:36725801323:web:0b7f89b90eb1f1a58a69e7",
  measurementId: "G-F65C62J0S0"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function checkProduct() {
  // company ID was undefined in last script run... wait, we found the product under undefined?
  // Let's search all companies again
  const compRef = collection(db, "companies");
  const compSnap = await getDocs(compRef);
  
  for (const c of compSnap.docs) {
    const pRef = collection(db, `companies/${c.id}/products`);
    const pSnap = await getDocs(pRef);
    for (const p of pSnap.docs) {
      if (p.data().nombre === "ZAPATILLA IVANO VARON") {
        console.log("Producto encontrado!");
        console.log("Tallas:", JSON.stringify(p.data().tallas));
        console.log("Colores:", JSON.stringify(p.data().colores));
        console.log("VariantesStock:", JSON.stringify(p.data().variantesStock));
        return;
      }
    }
  }
  console.log("Producto no encontrado");
}

checkProduct().catch(console.error);
