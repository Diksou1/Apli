/**
 * Utilidades para administración de empresas y usuarios
 * Requiere Firebase Functions desplegadas
 */

import { httpsCallable } from 'firebase/functions'
import { getFunctions } from 'firebase/functions'
import { app } from '../config/firebase'
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  query, 
  where,
  serverTimestamp 
} from 'firebase/firestore'
import { db } from '../config/firebase'
import { createOrUpdateCompany, getCompany, getAllCompanies } from './firebaseUtils'
import { getCurrentCompanyId, getUsersCollection, getUserDoc, getRolesCollection, getRoleDoc } from './firebasePaths'
import { scopeToCurrentCompany } from './tenantGuard'

const collectCompanyIds = (primaryId, companyObj = null) => {
  const ids = new Set()
  const add = (v) => {
    if (v != null && v !== '' && v !== '__sin_empresa__') ids.add(String(v))
  }
  add(primaryId)
  const mergeObj = (obj) => {
    if (!obj || typeof obj !== 'object') return
    for (const k of [
      'id', 'companyId', 'firestore_company_id', 'erp_company_id', 'iconos_company_id',
      'iconosCompanyId', 'neonCompanyId', 'crmCompanyId', 'neonId', 'crm_id', 'saasCompanyId'
    ]) {
      add(obj[k])
    }
  }
  mergeObj(companyObj)
  try {
    mergeObj(JSON.parse(localStorage.getItem('company') || 'null'))
  } catch { /* ignore */ }
  try {
    add(localStorage.getItem('cubic_companyId'))
  } catch { /* ignore */ }
  const resolved = getCurrentCompanyId()
  if (resolved && resolved !== '__sin_empresa__') add(resolved)
  return Array.from(ids)
}

const functions = getFunctions(app)

/**
 * Asignar custom claims a un usuario (companyId, admin)
 * @param {string} userId - ID del usuario en Firebase Auth
 * @param {string} companyId - ID de la empresa
 * @param {boolean} isAdmin - Si el usuario es administrador
 */
export const setUserClaims = async (userId, companyId, isAdmin = false) => {
  try {
    const setCustomClaims = httpsCallable(functions, 'setCustomClaims')
    const result = await setCustomClaims({ userId, companyId, isAdmin })
    return result.data
  } catch (error) {
    console.error('Error al asignar custom claims:', error)
    throw error
  }
}

/**
 * Obtener custom claims de un usuario
 * @param {string} userId - ID del usuario (opcional, si no se proporciona usa el usuario actual)
 */
export const getUserClaims = async (userId = null) => {
  try {
    const getUserClaimsFn = httpsCallable(functions, 'getUserClaims')
    const result = await getUserClaimsFn({ userId })
    return result.data
  } catch (error) {
    console.error('Error al obtener claims:', error)
    throw error
  }
}

/**
 * Crear un nuevo usuario y asignarle una empresa
 * @param {object} userData - Datos del usuario { email, password, companyId, role, isAdmin, displayName }
 * 
 * NOTA: La creación real del usuario en Firebase Auth debe hacerse desde:
 * 1. Una Cloud Function con Firebase Admin SDK, o
 * 2. Manualmente desde Firebase Console
 * 
 * Esta función crea el documento en Firestore. Cuando el usuario se cree en Firebase Auth,
 * se debe actualizar el documento con el UID correspondiente.
 */
export const createUserWithCompany = async (userData) => {
  try {
    const { email, password, companyId, role, isAdmin, displayName, activo, tiendaId } = userData
    
    // Verificar que la empresa existe
    const company = await getCompany(companyId)
    if (!company) {
      throw new Error(`La empresa ${companyId} no existe`)
    }
    
    // Intentar crear usuario usando Cloud Function si está disponible
    let userId = null
    try {
      const createUserFn = httpsCallable(functions, 'createUser')
      const result = await createUserFn({
        email,
        password,
        companyId,
        role: role || 'operativo',
        isAdmin: isAdmin || false,
        displayName: displayName || ''
      })
      
      if (result.data && result.data.uid) {
        userId = result.data.uid
        
        // Asignar custom claims
        if (userId) {
          await setUserClaims(userId, companyId, isAdmin || false)
        }
      }
    } catch (cloudFunctionError) {
      console.warn('Cloud Function no disponible, intentando creación directa vía cliente secundario...', cloudFunctionError)
      try {
        const { initializeApp } = await import('firebase/app')
        const { getAuth, createUserWithEmailAndPassword } = await import('firebase/auth')
        
        const firebaseConfig = {
          apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA",
          authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "cubic-9dfb1.firebaseapp.com",
          databaseURL: "https://cubic-9dfb1-default-rtdb.firebaseio.com",
          projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "cubic-9dfb1",
          storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "cubic-9dfb1.firebasestorage.app",
          messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "678007643078",
          appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:678007643078:web:3b4d11c097f35d7356f0c7"
        }
        
        const secondaryAppName = `SecondaryApp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
        const secondaryApp = initializeApp(firebaseConfig, secondaryAppName)
        const secondaryAuth = getAuth(secondaryApp)
        
        const userCred = await createUserWithEmailAndPassword(secondaryAuth, email, password)
        if (userCred && userCred.user) {
          userId = userCred.user.uid
          console.log('✅ Usuario creado exitosamente en Firebase Auth vía cliente secundario:', userId)
          await secondaryAuth.signOut()
        }
      } catch (authError) {
        console.error('❌ Error al crear el usuario en Firebase Auth directamente:', authError)
        if (authError.code === 'auth/email-already-in-use') {
          console.log('El correo ya está en uso en Firebase Auth.')
        } else {
          throw authError
        }
      }
    }
    
    // Crear documento de usuario en Firestore
    // Ahora usa: companies/{companyId}/users/{userId}
    const usersRef = getUsersCollection(companyId)
    const newUserRef = userId ? getUserDoc(userId, companyId) : doc(usersRef)
    
    await setDoc(newUserRef, {
      ...(userId && { uid: userId, userId: userId }),
      name: displayName || email.split('@')[0],
      email,
      roleId: role || 'operativo',
      active: activo !== undefined ? activo : true,
      tiendaId: tiendaId || '', // Tienda / Sucursal asignada
      password: password || '', // Se guarda la contraseña en Firestore como se requirió
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return {
      id: newUserRef.id,
      email,
      companyId,
      role: role || 'operativo',
      admin: isAdmin || false,
      uid: userId,
      tiendaId: tiendaId || ''
    }
  } catch (error) {
    console.error('Error al crear usuario:', error)
    throw error
  }
}

/**
 * Actualizar usuario existente
 */
export const updateUser = async (userId, userData) => {
  try {
    const { companyId, role, isAdmin, displayName, activo, tiendaId } = userData
    
    // Actualizar custom claims si se proporciona companyId o isAdmin
    if (companyId !== undefined || isAdmin !== undefined) {
      const uid = userData.uid || userId
      try {
        await setUserClaims(uid, companyId, isAdmin)
      } catch (claimsError) {
        console.warn('No se pudieron actualizar los custom claims:', claimsError)
      }
    }
    
    // Actualizar documento en Firestore
    // Necesitamos obtener el companyId del usuario actual si no se proporciona
    const currentCompanyId = companyId || getCurrentCompanyId()
    const userRef = getUserDoc(userId, currentCompanyId)
    const updateData = {
      updatedAt: serverTimestamp()
    }
    
    if (role !== undefined) updateData.roleId = role
    if (displayName !== undefined) updateData.name = displayName
    if (activo !== undefined) updateData.active = activo
    if (tiendaId !== undefined) updateData.tiendaId = tiendaId
    if (userData.password !== undefined && userData.password.trim() !== '') updateData.password = userData.password
    
    await setDoc(userRef, updateData, { merge: true })
    
    return { success: true }
  } catch (error) {
    console.error('Error al actualizar usuario:', error)
    throw error
  }
}

/**
 * Obtener todos los usuarios de una empresa
 * Ahora usa: companies/{companyId}/users
 */
export const getUsersByCompany = async (companyId) => {
  try {
    const usersRef = getUsersCollection(companyId)
    const querySnapshot = await getDocs(usersRef)
    
    const users = []
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      users.push({
        id: doc.id,
        userId: doc.id,
        email: data.email,
        name: data.name,
        roleId: data.roleId,
        active: data.active,
        companyId: companyId, // Agregar para compatibilidad
        ...data
      })
    })
    
    return users
  } catch (error) {
    console.error('Error al obtener usuarios:', error)
    throw error
  }
}

/**
 * Obtener todos los usuarios de la empresa activa.
 * La consulta interna usa collectionGroup (abarca todas las empresas), por eso
 * el resultado pasa obligatoriamente por el muro de aislamiento.
 */
export const getAllUsers = async () => {
  const users = await fetchUsersAcrossCompanies()
  return scopeToCurrentCompany(users)
}

const fetchUsersAcrossCompanies = async () => {
  try {
    console.log('getAllUsers: Iniciando consulta a Firestore usando collectionGroup...')
    const { collectionGroup } = await import('firebase/firestore')
    const usersRef = collectionGroup(db, 'users')
    const querySnapshot = await getDocs(usersRef)
    console.log('getAllUsers: QuerySnapshot obtenido vía collectionGroup, cantidad:', querySnapshot.size)
    
    const users = []
    const userIds = new Set()
    querySnapshot.forEach((doc) => {
      // Ignorar la colección raíz 'users'
      if (doc.ref.path.split('/').length <= 2) return;
      
      // Evitar duplicados si existen múltiples subcolecciones
      if (userIds.has(doc.id)) return;
      userIds.add(doc.id);

      const userData = doc.data()
      // Obtener el companyId desde el path de la subcolección: companies/{companyId}/users/{userId}
      const companyId = doc.ref.parent?.parent?.id || getCurrentCompanyId()
      
      users.push({
        id: doc.id,
        userId: doc.id,
        companyId: companyId,
        ...userData
      })
    })
    
    console.log('getAllUsers: Total de usuarios encontrados:', users.length)
    return users
  } catch (error) {
    console.error('Error al obtener todos los usuarios con collectionGroup, intentando loop por empresas...', error)
    try {
      const { getAllCompanies } = await import('./firebaseUtils')
      const companies = await getAllCompanies()
      const allUsers = []
      
      for (const comp of companies) {
        const companyId = comp.companyId || comp.id
        if (!companyId) continue
        try {
          const usersRef = getUsersCollection(companyId)
          const querySnapshot = await getDocs(usersRef)
          querySnapshot.forEach((doc) => {
            const userData = doc.data()
            allUsers.push({
              id: doc.id,
              userId: doc.id,
              companyId: companyId,
              ...userData
            })
          })
        } catch (err) {
          console.warn(`Error al obtener usuarios de la empresa ${companyId}:`, err)
        }
      }
      return allUsers
    } catch (fallbackError) {
      console.error('Error en fallback secundario de getAllUsers:', fallbackError)
      // Fallback final: retornar solo los de la empresa actual
      try {
        const companyId = getCurrentCompanyId()
        const usersRef = getUsersCollection(companyId)
        const querySnapshot = await getDocs(usersRef)
        const users = []
        querySnapshot.forEach((doc) => {
          const userData = doc.data()
          users.push({
            id: doc.id,
            userId: doc.id,
            companyId: companyId,
            ...userData
          })
        })
        return users
      } catch (finalError) {
        console.error('Error en fallback final de getAllUsers:', finalError)
        return []
      }
    }
  }
}

/**
 * Activar/desactivar empresa
 */
export const toggleCompanyStatus = async (companyId, activa) => {
  try {
    const company = await getCompany(companyId)
    if (!company) {
      throw new Error(`La empresa ${companyId} no existe`)
    }
    
    await createOrUpdateCompany({
      companyId,
      ...company,
      activa: activa
    })
    
    return { success: true }
  } catch (error) {
    console.error('Error al cambiar estado de empresa:', error)
    throw error
  }
}

export const deleteCompany = async (companyId, companyObj = null) => {
  const allIds = collectCompanyIds(companyId, companyObj)
  try {
    const u = JSON.parse(localStorage.getItem('user') || 'null')
    if (u?.company_id) allIds.push(String(u.company_id))
    if (u?.companyId) allIds.push(String(u.companyId))
  } catch { /* ignore */ }
  const uniqueIds = Array.from(new Set(allIds.filter(Boolean)))
  const resolved = getCurrentCompanyId()
  const primaryId =
    (resolved && resolved !== '__sin_empresa__' && uniqueIds.includes(resolved) ? resolved : null) ||
    uniqueIds[0]
  if (!primaryId) {
    throw new Error('No se pudo determinar el ID de la empresa para eliminar.')
  }
  const extraIds = uniqueIds.filter((id) => id !== primaryId)
  const authUids = new Set()
  try {
    const u = JSON.parse(localStorage.getItem('user') || 'null')
    if (u?.uid) authUids.add(String(u.uid))
    if (u?.firebaseUid) authUids.add(String(u.firebaseUid))
    if (u?.authUid) authUids.add(String(u.authUid))
    if (u?.id && String(u.id).length >= 20) authUids.add(String(u.id))
  } catch { /* ignore */ }

  const token = localStorage.getItem('token') || ''
  const API_URL =
    (typeof location !== 'undefined' &&
      (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
      ? '/api'
      : 'https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api')

  console.log('Purgando empresa ' + primaryId + ' (corte de acceso + limpieza total)')
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token

  const purgeRes = await fetch(API_URL + '/saas/company/purge-full', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      companyId: primaryId,
      extraIds,
      authUids: Array.from(authUids),
      wipeFirebase: true,
      token
    })
  })
  if (!purgeRes.ok) {
    const errText = await purgeRes.text()
    throw new Error('Fallo al purgar Neon/Auth/Firebase: ' + errText)
  }
  const purgeData = await purgeRes.json()
  console.log('✅ Purga total completada:', purgeData)
  return { success: true, purge: purgeData, ids: uniqueIds }
}

export const getCompanyStats = async (companyId) => {
  try {
    const [productos, ventas, clientes, usuarios] = await Promise.all([
      // Obtener productos
      import('./firebaseUtils').then(m => m.getProductos(companyId)),
      // Obtener ventas
      import('./firebaseUtils').then(m => m.getVentas(companyId)),
      // Obtener clientes
      import('./firebaseUtils').then(m => m.getClientes(companyId)),
      // Obtener usuarios
      getUsersByCompany(companyId)
    ])
    
    return {
      totalProductos: productos.length,
      totalVentas: ventas.length,
      totalClientes: clientes.length,
      totalUsuarios: usuarios.length,
      ventasTotal: ventas.reduce((sum, v) => sum + (v.total || 0), 0)
    }
  } catch (error) {
    console.error('Error al obtener estadísticas:', error)
    throw error
  }
}

/**
 * Eliminar un usuario
 */
export const deleteUser = async (userId, companyId = null) => {
  try {
    const currentCompanyId = companyId || getCurrentCompanyId()
    const userRef = getUserDoc(userId, currentCompanyId)
    await deleteDoc(userRef)
    return { success: true }
  } catch (error) {
    console.error('Error al eliminar usuario:', error)
    throw error
  }
}


