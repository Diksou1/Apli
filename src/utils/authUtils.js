import { signInWithEmailAndPassword } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { auth, db } from '../config/firebase'

/** Usuario corto (ej. Dikson@25) → dikson_25@virtual-erp.pe */
export const normalizeVirtualEmail = (input) => {
  const raw = String(input || '').trim()
  if (!raw) return ''
  if (raw.includes('@') && raw.includes('.')) {
    return raw.toLowerCase().trim()
  }
  return `${raw.replace(/@/g, '_').toLowerCase().trim()}@virtual-erp.pe`
}

export const syncFirebaseAuth = async (email, password) => {
  const normalized = normalizeVirtualEmail(email)
  if (!normalized || !password) return false
  try {
    if (auth.currentUser?.email === normalized) return true
    await signInWithEmailAndPassword(auth, normalized, password)
    return true
  } catch (err) {
    console.warn('syncFirebaseAuth: no se pudo iniciar sesión en Firebase Auth', err?.code || err)
    return false
  }
}

export const loginViaFirebaseFallback = async (email, password) => {
  const normalized = normalizeVirtualEmail(email)
  const cred = await signInWithEmailAndPassword(auth, normalized, password)
  const token = await cred.user.getIdToken()

  const companiesSnap = await getDocs(collection(db, 'companies'))
  let userDoc = null
  let companyId = null

  for (const company of companiesSnap.docs) {
    const usersRef = collection(db, `companies/${company.id}/users`)
    const q = query(usersRef, where('email', '==', normalized))
    const snap = await getDocs(q)
    if (!snap.empty) {
      userDoc = snap.docs[0]
      companyId = company.id
      break
    }
  }

  if (!userDoc) {
    throw new Error('Usuario autenticado pero no se encontraron sus datos en el sistema.')
  }

  if (!companyId) {
    throw new Error('El usuario no tiene una empresa asignada.')
  }

  const companySnap = await getDoc(doc(db, 'companies', companyId))
  if (!companySnap.exists()) {
    throw new Error('No se encontró la empresa del usuario.')
  }

  return {
    token,
    user: { id: userDoc.id, companyId, ...userDoc.data() },
    company: { id: companySnap.id, ...companySnap.data() },
  }
}
