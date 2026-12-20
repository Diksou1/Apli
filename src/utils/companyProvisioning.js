/**
 * Aprovisionamiento de una empresa recién registrada.
 *
 * Jerarquía que debe quedar armada desde el minuto cero:
 *
 *   Empresa
 *     └── Dueño            (sin tiendaId: ve todas las tiendas de SU empresa)
 *          └── Tienda 1    (la dirige el dueño, o un admin si él quiere)
 *               └── Vendedores
 *          └── Tienda 2    (admin obligatorio, se crea desde Inventarios > Tiendas)
 *               └── Vendedores
 *
 * El backend (PostgreSQL) crea la empresa y el usuario dueño, pero no escribe
 * nada en Firestore, que es donde viven tiendas, usuarios y permisos. Sin este
 * paso la empresa nace coja: sin tienda y sin dueño, y el aislamiento por
 * tienda no puede funcionar porque `AuthContext` lee el `tiendaId` desde
 * `companies/{companyId}/users/{userId}`.
 */

import { doc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../config/firebase'
import { getUserDoc, getCompanyInfoDoc } from './firebasePaths'
import { saveTienda } from './firebaseUtils'

/**
 * Crea el documento del dueño dentro de su empresa.
 * El id del documento debe ser el id del usuario en PostgreSQL, porque es el
 * que `AuthContext` usa para releer rol y tienda en cada arranque.
 */
export const provisionCompanyOwner = async ({ companyId, userId, email, name }) => {
  if (!companyId || !userId) throw new Error('Falta companyId o userId del dueño')

  await setDoc(
    getUserDoc(String(userId), companyId),
    {
      uid: String(userId),
      userId: String(userId),
      name: name || String(email || '').split('@')[0],
      email: email || '',
      roleId: 'owner',
      role: 'owner',
      admin: true,
      active: true,
      activo: true,
      // Sin tienda asignada: el dueño ve todas las tiendas de su empresa.
      tiendaId: '',
      companyId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    },
    { merge: true }
  )
}

/**
 * Deja constancia de la primera tienda en la ficha de la empresa, para que el
 * nombre que el usuario escribió al registrarse no dependa de un solo documento.
 */
const saveCompanyInfo = async ({ companyId, companyName, ruc, taxRegime, storeId, storeName }) => {
  const info = {
    firstStoreId: storeId,
    firstStoreName: storeName,
    updatedAt: serverTimestamp()
  }
  if (companyName) {
    info.name = companyName
    info.nombre = companyName
  }
  if (ruc) info.ruc = ruc
  if (taxRegime) info.taxRegime = taxRegime

  await setDoc(getCompanyInfoDoc(companyId), info, { merge: true })
}

/**
 * Arma en Firestore todo lo que el registro necesita: primera tienda, dueño y
 * ficha de empresa. Devuelve qué pasos fallaron para poder avisar al usuario
 * en lugar de dejar la empresa a medio crear en silencio.
 */
export const provisionNuevaEmpresa = async ({
  companyId,
  userId,
  ownerEmail,
  ownerName,
  companyName,
  ruc,
  taxRegime,
  storeName
}) => {
  const nombreTienda = String(storeName || '').trim() || 'Sede Principal'
  const fallos = []
  let storeId = null

  try {
    const tienda = await saveTienda({
      nombre: nombreTienda,
      direccion: nombreTienda,
      responsable: ownerName || 'Administrador',
      telefono: '',
      estado: 'Activo',
      tipo: 'tienda',
      notas: 'Tienda principal creada al registrar la empresa'
    }, companyId)
    storeId = tienda.id
  } catch (error) {
    console.error('Error al crear la tienda principal:', error)
    fallos.push(`la tienda "${nombreTienda}"`)
  }

  try {
    await provisionCompanyOwner({ companyId, userId, email: ownerEmail, name: ownerName })
  } catch (error) {
    console.error('Error al registrar al dueño en Firestore:', error)
    fallos.push('la cuenta del dueño')
  }

  try {
    await saveCompanyInfo({ companyId, companyName, ruc, taxRegime, storeId, storeName: nombreTienda })
  } catch (error) {
    console.error('Error al guardar la ficha de la empresa:', error)
    fallos.push('la ficha de la empresa')
  }

  return { storeId, storeName: nombreTienda, fallos }
}
