import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  getDocs, 
  doc, 
  query, 
  orderBy,
  where,
  getDoc,
  setDoc,
  serverTimestamp,
  runTransaction,
  writeBatch,
  onSnapshot,
  increment
} from 'firebase/firestore'
import { db, storage } from '../config/firebase'
import { ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage'
import { isPlatformOwner } from './tenantGuard'
import {
  getCurrentCompanyId,
  getCompanyDoc,
  getCompanyInfoDoc,
  getUsersCollection,
  getUserDoc,
  getRolesCollection,
  getRoleDoc,
  getProductsCollection,
  getProductDoc,
  getProductVariantsCollection,
  getProductVariantDoc,
  getContactsCollection,
  getContactDoc,
  getLeadsCollection,
  getLeadDoc,
  getOpportunitiesCollection,
  getOpportunityDoc,
  getActivitiesCollection,
  getActivityDoc,
  getQuotesCollection,
  getQuoteDoc,
  getOrdersCollection,
  getOrderDoc,
  getInvoicesCollection,
  getInvoiceDoc,
  getPaymentsCollection,
  getPaymentDoc,
  getSuppliersCollection,
  getSupplierDoc,
  getPurchaseRequestsCollection,
  getPurchaseRequestDoc,
  getPurchaseOrdersCollection,
  getPurchaseOrderDoc,
  getReceiptsCollection,
  getReceiptDoc,
  getSupplierEvaluationsCollection,
  getSupplierEvaluationDoc,
  getStockMovementsCollection,
  getStockMovementDoc,
  getWarehousesCollection,
  getWarehouseDoc,
  getTransfersCollection,
  getTransferDoc,
  getShipmentsCollection,
  getShipmentDoc,
  getWorkOrdersCollection,
  getWorkOrderDoc,
  getBomsCollection,
  getBomDoc,
  getRoutesCollection,
  getRouteDoc,
  getCostsCollection,
  getCostDoc,
  getQualityChecksCollection,
  getQualityCheckDoc,
  getEmployeesCollection,
  getEmployeeDoc,
  getAttendanceCollection,
  getAttendanceDoc,
  getPayrollCollection,
  getPayrollDoc,
  getRecruitmentCollection,
  getRecruitmentDoc,
  getEvaluationsCollection,
  getEvaluationDoc,
  getProjectsCollection,
  getProjectDoc,
  getTasksCollection,
  getTaskDoc,
  getResourcesCollection,
  getResourceDoc,
  getProjectCostsCollection,
  getProjectCostDoc,
  getDocumentsCollection,
  getDocumentDoc,
  getVersionsCollection,
  getVersionDoc,
  getApprovalFlowsCollection,
  getApprovalFlowDoc
} from './firebasePaths'

// ========== FUNCIONES PARA COMPANIES ==========

/**
 * Crear o actualizar una empresa en Firestore
 * Ahora usa la estructura: companies/{companyId}/info/main
 */
export const createOrUpdateCompany = async (companyData) => {
  try {
    const { companyId, ...data } = companyData
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    // Crear el documento de la empresa si no existe
    const companyRef = getCompanyDoc(companyIdToUse)
    await setDoc(companyRef, {
      companyId: companyIdToUse,
      createdAt: serverTimestamp()
    }, { merge: true })
    
    // Guardar la información en companies/{companyId}/info/main
    const infoRef = getCompanyInfoDoc(companyIdToUse)
    const infoSnap = await getDoc(infoRef)
    const exists = infoSnap.exists()
    
    const updateObj = {
      updatedAt: serverTimestamp()
    }
    
    // Si no existe, establecer valores por defecto iniciales
    if (!exists) {
      updateObj.name = data.nombre || data.name || ''
      updateObj.nombre = data.nombre || data.name || ''
      updateObj.razonSocial = data.razonSocial || data.nombre || data.name || ''
      updateObj.ruc = data.ruc || ''
      updateObj.country = data.country || data.pais || ''
      updateObj.pais = data.country || data.pais || ''
      updateObj.currency = data.currency || data.moneda || 'PEN'
      updateObj.moneda = data.currency || data.moneda || 'PEN'
      updateObj.createdAt = data.createdAt || serverTimestamp()
    } else {
      // Si ya existe, solo actualizar los campos que se pasaron y no son undefined
      if (data.nombre !== undefined) {
        updateObj.nombre = data.nombre
        updateObj.name = data.nombre
        if (!data.razonSocial) {
          updateObj.razonSocial = data.nombre
        }
      } else if (data.name !== undefined) {
        updateObj.nombre = data.name
        updateObj.name = data.name
        if (!data.razonSocial) {
          updateObj.razonSocial = data.name
        }
      }
      if (data.razonSocial !== undefined) {
        updateObj.razonSocial = data.razonSocial
      }
      
      if (data.ruc !== undefined) updateObj.ruc = data.ruc
      
      if (data.country !== undefined) {
        updateObj.country = data.country
        updateObj.pais = data.country
      } else if (data.pais !== undefined) {
        updateObj.country = data.pais
        updateObj.pais = data.pais
      }
      
      if (data.currency !== undefined) {
        updateObj.currency = data.currency
        updateObj.moneda = data.currency
      } else if (data.moneda !== undefined) {
        updateObj.currency = data.moneda
        updateObj.moneda = data.moneda
      }
      
      if (data.createdAt !== undefined) updateObj.createdAt = data.createdAt
    }
    
    // Copiar el resto de las propiedades que estén en data y no sean undefined
    Object.keys(data).forEach(key => {
      if (data[key] !== undefined && ![
        'nombre', 'name', 'ruc', 'country', 'pais', 'currency', 'moneda', 'createdAt'
      ].includes(key)) {
        updateObj[key] = data[key]
      }
    })
    
    await setDoc(infoRef, updateObj, { merge: true })
    
    return { id: companyIdToUse, companyId: companyIdToUse, ...data }
  } catch (error) {
    console.error('Error al crear/actualizar empresa:', error)
    throw error
  }
}

/**
 * Obtener una empresa por su companyId
 * Ahora lee desde companies/{companyId}/info/main
 */
export const getCompany = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const infoRef = getCompanyInfoDoc(companyIdToUse)
    const infoSnap = await getDoc(infoRef)
    
    if (infoSnap.exists()) {
      const data = infoSnap.data()
      return {
        id: companyIdToUse,
        companyId: companyIdToUse,
        nombre: data.name || data.nombre || '',
        name: data.name || data.nombre || '',
        ruc: data.ruc || '',
        country: data.country || data.pais || '',
        currency: data.currency || data.moneda || 'PEN',
        razonSocial: data.razonSocial || data.name || data.nombre || '',
        ...data
      }
    }
    return null
  } catch (error) {
    console.error('Error al obtener empresa:', error)
    throw error
  }
}

/**
 * Obtener empresas visibles para el usuario actual.
 * Un usuario normal (aunque sea dueño/admin de su empresa) solo ve la suya;
 * únicamente el dueño de la plataforma recibe el listado completo.
 */
export const getAllCompanies = async () => {
  if (!isPlatformOwner()) {
    const companyId = getCurrentCompanyId()
    if (!companyId) return []
    const own = await getCompany(companyId)
    return own ? [own] : []
  }

  try {
    const companiesRef = collection(db, 'companies')
    const querySnapshot = await getDocs(companiesRef)
    
    const companies = []
    for (const docSnap of querySnapshot.docs) {
      const companyId = docSnap.id
      const infoRef = getCompanyInfoDoc(companyId)
      const infoSnap = await getDoc(infoRef)
      
      if (infoSnap.exists()) {
        const data = infoSnap.data()
        companies.push({
          id: companyId,
          companyId: companyId,
          nombre: data.name || data.nombre || '',
          name: data.name || data.nombre || '',
          ruc: data.ruc || '',
          country: data.country || data.pais || '',
          currency: data.currency || data.moneda || 'PEN',
          razonSocial: data.razonSocial || data.name || data.nombre || '',
          ...data
        })
      }
    }
    
    return companies
  } catch (error) {
    console.error('Error al obtener empresas:', error)
    throw error
  }
}

// ========== FUNCIONES PARA PRODUCTOS ==========

/**
 * Obtiene todas las variantes de un producto
 */
export const getProductVariants = async (productoId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const variantsRef = getProductVariantsCollection(companyIdToUse)
    const q = query(variantsRef, where("productoId", "==", productoId))
    const querySnapshot = await getDocs(q)
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }))
  } catch (error) {
    console.error("Error al obtener variantes:", error)
    return []
  }
}

/**
 * Obtiene una variante específica por su ID
 */
export const getProductVariantById = async (variantId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const variantRef = getProductVariantDoc(variantId, companyIdToUse)
    const docSnap = await getDoc(variantRef)
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() }
    }
    return null
  } catch (error) {
    console.error("Error al obtener variante:", error)
    return null
  }
}

/**
 * Guarda o actualiza una variante usando un ID determinístico (prodId_TALLA_COLOR)
 */
export const saveProductVariant = async (data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    // Generar ID determinístico
    const tallaPart = data.talla ? `T${data.talla.replace(/\s+/g, '')}` : 'N'
    const colorPart = data.color ? `C${data.color.replace(/\s+/g, '')}` : 'N'
    const variantId = `${data.productoId}_${tallaPart}_${colorPart}`

    const variantRef = getProductVariantDoc(variantId, companyIdToUse)
    const variantData = {
      ...data,
      id: variantId,
      companyId: companyIdToUse,
      updatedAt: serverTimestamp()
    }

    const docSnap = await getDoc(variantRef)
    if (!docSnap.exists()) {
      variantData.createdAt = serverTimestamp()
    }

    await setDoc(variantRef, variantData, { merge: true })
    return { id: variantId, ...variantData }
  } catch (error) {
    console.error("Error al guardar variante:", error)
    throw error
  }
}

/**
 * Obtener todos los productos desde Firebase
 * Ahora usa la estructura: companies/{companyId}/inventory/products
 */
export const getProductos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const productosRef = getProductsCollection(companyIdToUse)
    let querySnapshot
    
    // Intentar ordenar por createdAt
    try {
      const q = query(productosRef, orderBy('createdAt', 'desc'))
      querySnapshot = await getDocs(q)
    } catch (orderError) {
      // Si falla el orderBy, obtener todos sin ordenar
      console.warn('No se pudo ordenar por createdAt, obteniendo sin orden:', orderError)
      querySnapshot = await getDocs(productosRef)
    }
    
    const productos = []
    querySnapshot.forEach((doc) => {
      productos.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return productos
  } catch (error) {
    console.error('Error al obtener productos:', error)
    throw error
  }
}

/**
 * Escucha productos en tiempo real (Platos y Bebidas / catálogo).
 */
export const listenToProductos = (companyId, callback) => {
  const companyIdToUse = companyId || getCurrentCompanyId()
  if (!companyIdToUse) return () => {}

  const productosRef = getProductsCollection(companyIdToUse)
  const mapSnap = (snapshot) => {
    const productos = []
    snapshot.forEach((d) => productos.push({ id: d.id, ...d.data() }))
    callback(productos)
  }

  // Sin orderBy para evitar fallos de índice; el UI puede ordenar localmente
  return onSnapshot(productosRef, mapSnap, (error) => {
    console.error('Error listening to productos:', error)
  })
}

const normalizeNombreProductoKey = (nombre) =>
  String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')

/** Lanza si ya existe otro producto con el mismo nombre (case/acentos ignorados). */
const assertNombreProductoUnico = async (nombre, companyIdToUse, excludeId = null) => {
  const key = normalizeNombreProductoKey(nombre)
  if (!key) return
  const productosRef = getProductsCollection(companyIdToUse)
  const snap = await getDocs(productosRef)
  const dup = snap.docs.find((d) => {
    if (excludeId && d.id === excludeId) return false
    return normalizeNombreProductoKey(d.data()?.nombre) === key
  })
  if (dup) {
    throw new Error('Ya existe un producto con ese nombre. Usa un nombre distinto.')
  }
}

/**
 * Firestore no admite undefined ni arrays anidados dentro de arrays.
 * Deja solo datos JSON-seguros (objetos planos / primitivos).
 */
const sanitizeFirestoreValue = (value, depth = 0) => {
  if (depth > 12) return null
  if (value === undefined) return undefined
  if (value === null) return null
  const t = typeof value
  if (t === 'string' || t === 'boolean') return value
  if (t === 'number') return Number.isFinite(value) ? value : 0
  if (t === 'function') return undefined
  if (value instanceof Date) return value
  // Timestamps / FieldValue de Firebase
  if (value && t === 'object') {
    if (typeof value.toDate === 'function') return value
    if (value._methodName || value.isEqual) return value
    if (typeof File !== 'undefined' && value instanceof File) return undefined
    if (typeof Blob !== 'undefined' && value instanceof Blob) return undefined
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (Array.isArray(item)) {
          // Nested array ilegal → aplanar a strings
          return item.map((x) => (x == null ? '' : String(x))).join(',')
        }
        return sanitizeFirestoreValue(item, depth + 1)
      })
      .filter((item) => item !== undefined)
  }
  if (t === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue
      const sv = sanitizeFirestoreValue(v, depth + 1)
      if (sv !== undefined) out[k] = sv
    }
    return out
  }
  return String(value)
}

const sanitizeTallasColores = (productoData) => {
  if (!productoData || typeof productoData !== 'object') return productoData
  const data = { ...productoData }
  if (Array.isArray(data.tallas)) {
    data.tallas = data.tallas.map((t) => {
      if (typeof t === 'string') return { nombre: t, seleccionado: true }
      return {
        nombre: String(t?.nombre || t || ''),
        seleccionado: !!t?.seleccionado,
      }
    }).filter((t) => t.nombre)
  }
  if (Array.isArray(data.colores)) {
    data.colores = data.colores.map((c) => {
      if (typeof c === 'string') return { nombre: c, hex: '#000000', seleccionado: true }
      return {
        nombre: String(c?.nombre || c?.color || c || ''),
        hex: String(c?.hex || '#000000'),
        seleccionado: !!c?.seleccionado,
      }
    }).filter((c) => c.nombre)
  }
  if (Array.isArray(data.presentaciones)) {
    data.presentaciones = data.presentaciones.map((p) => ({
      presentacion: String(p?.presentacion || 'Unidad'),
      cantidad: parseFloat(p?.cantidad) || 0,
      precioUnitario: p?.precioUnitario === '' || p?.precioUnitario == null
        ? 0
        : (parseFloat(p.precioUnitario) || 0),
      precioVenta: parseFloat(p?.precioVenta) || 0,
    }))
  }
  if (Array.isArray(data.imagenes)) {
    data.imagenes = data.imagenes.map((img) => ({
      id: img?.id ?? null,
      preview: typeof img?.preview === 'string' ? img.preview : '',
      nombre: String(img?.nombre || ''),
    }))
  }
  if (Array.isArray(data.variantesStock)) {
    data.variantesStock = data.variantesStock.map((v) => ({
      talla: v?.talla != null ? String(v.talla) : null,
      color: v?.color != null ? String(v.color) : null,
      presentacion: v?.presentacion != null ? String(v.presentacion) : null,
      cantidad: parseFloat(v?.cantidad) || 0,
    }))
  }
  if (data.variantesConfigPorTienda && typeof data.variantesConfigPorTienda === 'object') {
    const cfg = {}
    for (const [tid, val] of Object.entries(data.variantesConfigPorTienda)) {
      if (!val || typeof val !== 'object') continue
      cfg[tid] = {
        tallas: Array.isArray(val.tallas)
          ? val.tallas.map((t) => (
            typeof t === 'string'
              ? { nombre: t, seleccionado: true }
              : { nombre: String(t?.nombre || ''), seleccionado: !!t?.seleccionado }
          )).filter((t) => t.nombre)
          : [],
        colores: Array.isArray(val.colores)
          ? val.colores.map((c) => (
            typeof c === 'string'
              ? { nombre: c, hex: '#000000', seleccionado: true }
              : {
                  nombre: String(c?.nombre || c?.color || ''),
                  hex: String(c?.hex || '#000000'),
                  seleccionado: !!c?.seleccionado,
                }
          )).filter((c) => c.nombre)
          : [],
      }
    }
    data.variantesConfigPorTienda = cfg
  }
  return data
}

/**
 * Sube data-URL / blobs a Storage. Firestore no admite PNG base64 grandes en arrays
 * (falla con "Property array contains an invalid nested entity").
 */
const uploadProductoImagenes = async (imagenes, companyId) => {
  const list = Array.isArray(imagenes) ? imagenes : []
  const out = []
  for (const img of list) {
    let preview = typeof img?.preview === 'string' ? img.preview : ''
    const nombre = String(img?.nombre || '')
    const id = img?.id != null ? String(img.id) : String(Date.now())
    if (!preview && !nombre) continue
    if (preview.startsWith('data:')) {
      try {
        const blob = await (await fetch(preview)).blob()
        const ext = ((blob.type || 'image/png').split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png'
        const path = `product_images/${companyId}/${Date.now()}_${id}.${ext}`
        const task = await uploadBytesResumable(storageRef(storage, path), blob)
        preview = await getDownloadURL(task.ref)
      } catch (err) {
        console.error('Error al subir imagen de producto a Storage:', err)
        continue
      }
    }
    if (preview.startsWith('data:')) continue
    out.push({ id, preview, nombre })
  }
  return out
}

/**
 * Guardar un nuevo producto en Firebase
 * Ahora usa la estructura: companies/{companyId}/inventory/products
 */
export const saveProducto = async (producto, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    // Remover el id temporal si existe, Firebase generará uno nuevo
    const { id, companyId: _, ...productoData } = producto
    
    let cleanedData = Object.fromEntries(
      Object.entries(productoData).filter(([_, v]) => v !== undefined)
    )
    cleanedData = sanitizeTallasColores(cleanedData)
    cleanedData.imagenes = await uploadProductoImagenes(cleanedData.imagenes, companyIdToUse)
    cleanedData = sanitizeFirestoreValue(cleanedData)

    await assertNombreProductoUnico(cleanedData.nombre, companyIdToUse, null)
    
    // Asegurar que los arrays estén definidos
    if (!cleanedData.presentaciones) cleanedData.presentaciones = []
    if (!cleanedData.tallas) cleanedData.tallas = []
    if (!cleanedData.colores) cleanedData.colores = []
    if (!cleanedData.imagenes) cleanedData.imagenes = []
    if (!cleanedData.precioHistorial) cleanedData.precioHistorial = []
    
    // Obtener el número de productos existentes para generar el ID secuencial
    const productosRef = getProductsCollection(companyIdToUse)
    let numeroProducto = 1
    
    try {
      // Obtener todos los productos de esta empresa para contar
      const querySnapshot = await getDocs(productosRef)
      const productosExistentes = []
      querySnapshot.forEach((doc) => {
        productosExistentes.push(doc.data())
      })
      
      // Encontrar el número más alto y sumar 1
      const numerosExistentes = productosExistentes
        .map(p => p.numeroProducto)
        .filter(n => n !== undefined && n !== null)
        .map(n => typeof n === 'number' ? n : parseInt(n))
        .filter(n => !isNaN(n))
      
      if (numerosExistentes.length > 0) {
        numeroProducto = Math.max(...numerosExistentes) + 1
      }
    } catch (countError) {
      console.warn('Error al contar productos, usando número 1:', countError)
      numeroProducto = 1
    }
    
    // Agregar el número de producto secuencial
    cleanedData.numeroProducto = numeroProducto
    
    const docRef = await addDoc(productosRef, {
      ...cleanedData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...cleanedData }
  } catch (error) {
    console.error('Error al guardar producto:', error)
    console.error('Datos del producto:', producto)
    throw error
  }
}

/**
 * Actualizar un producto existente en Firebase
 * Ahora usa la estructura: companies/{companyId}/inventory/products
 */
export const updateProducto = async (productoId, productoData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    let cleanedData = Object.fromEntries(
      Object.entries(productoData).filter(([k, v]) => v !== undefined && k !== 'companyId' && k !== 'id')
    )
    cleanedData = sanitizeTallasColores(cleanedData)
    if ('imagenes' in cleanedData) {
      cleanedData.imagenes = await uploadProductoImagenes(cleanedData.imagenes, companyIdToUse)
    }
    cleanedData = sanitizeFirestoreValue(cleanedData)

    // Solo validar nombre cuando se está editando el nombre (no en updates de stock/vendidos)
    if (typeof cleanedData.nombre === 'string') {
      await assertNombreProductoUnico(cleanedData.nombre, companyIdToUse, productoId)
    }
    
    const productoRef = getProductDoc(productoId, companyIdToUse)
    
    await updateDoc(productoRef, {
      ...cleanedData,
      updatedAt: serverTimestamp()
    })
    
    return { id: productoId, ...cleanedData }
  } catch (error) {
    console.error('Error al actualizar producto:', error)
    console.error('Datos del producto:', productoData)
    throw error
  }
}

/**
 * Eliminar un producto de Firebase
 */
/**
 * Eliminar un producto de Firebase
 * Ahora usa la estructura: companies/{companyId}/inventory/products
 */
export const deleteProducto = async (productoId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const productoRef = getProductDoc(productoId, companyIdToUse)
    await deleteDoc(productoRef)
    
    // Eliminar también los registros de stock_almacen asociados a este producto
    try {
      const stockRef = collection(db, 'stock_almacen')
      const q = query(
        stockRef,
        where('companyId', '==', companyIdToUse),
        where('productoId', '==', productoId)
      )
      const querySnapshot = await getDocs(q)
      const deletePromises = []
      querySnapshot.forEach((docSnap) => {
        deletePromises.push(deleteDoc(docSnap.ref))
      })
      await Promise.all(deletePromises)
    } catch (stockErr) {
      console.error('Error al eliminar stock de almacén al borrar producto:', stockErr)
    }
  } catch (error) {
    console.error('Error al eliminar producto:', error)
    throw error
  }
}

// ========== FUNCIONES PARA VENTAS ==========

/**
 * Obtener todas las ventas desde Firebase
 * Ahora usa la estructura: companies/{companyId}/sales/orders
 */
export const getVentas = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ventasRef = getOrdersCollection(companyIdToUse)
    // Intentar ordenar por fecha
    let querySnapshot
    try {
      const q = query(ventasRef, orderBy('fecha', 'desc'))
      querySnapshot = await getDocs(q)
    } catch (orderError) {
      // Si falla el ordenamiento, obtener todos sin ordenar
      console.warn('No se pudo ordenar por fecha, obteniendo sin orden:', orderError)
      querySnapshot = await getDocs(ventasRef)
    }
    
    const ventas = []
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      
      // Normalizar fecha de negocio: PRIORIZAR campo `fecha` (día de la venta),
      // no createdAt (puede diferir por zona horaria / sincronización).
      let fechaNormalizada = null
      
      // PRIMERO: campo fecha de la venta (YYYY-MM-DD de negocio)
      if (data.fecha) {
        let fechaVenta = data.fecha
        
        if (fechaVenta?.toDate) {
          const fechaDate = fechaVenta.toDate()
          const year = fechaDate.getFullYear()
          const month = String(fechaDate.getMonth() + 1).padStart(2, '0')
          const day = String(fechaDate.getDate()).padStart(2, '0')
          fechaNormalizada = `${year}-${month}-${day}`
        } else if (typeof fechaVenta === 'string') {
          const raw = fechaVenta.trim()
          // Solo fecha pura YYYY-MM-DD → respetar tal cual (día de negocio)
          if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
            fechaNormalizada = raw
          } else if (raw.includes('T') || raw.endsWith('Z')) {
            // ISO con hora: convertir a día local (evita UTC corrido)
            const d = new Date(raw)
            if (!Number.isNaN(d.getTime())) {
              const year = d.getFullYear()
              const month = String(d.getMonth() + 1).padStart(2, '0')
              const day = String(d.getDate()).padStart(2, '0')
              fechaNormalizada = `${year}-${month}-${day}`
            }
          } else if (raw.includes(' ')) {
            const part = raw.split(' ')[0]
            if (/^\d{4}-\d{2}-\d{2}$/.test(part)) fechaNormalizada = part
          } else if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
            fechaNormalizada = raw.slice(0, 10)
          }
        } else if (fechaVenta instanceof Date) {
          const year = fechaVenta.getFullYear()
          const month = String(fechaVenta.getMonth() + 1).padStart(2, '0')
          const day = String(fechaVenta.getDate()).padStart(2, '0')
          fechaNormalizada = `${year}-${month}-${day}`
        }
      }
      
      // SEGUNDO: createdAt de Firestore si no hay fecha de negocio
      if (!fechaNormalizada && data.createdAt) {
        if (data.createdAt?.toDate) {
          const fechaCreated = data.createdAt.toDate()
          const year = fechaCreated.getFullYear()
          const month = String(fechaCreated.getMonth() + 1).padStart(2, '0')
          const day = String(fechaCreated.getDate()).padStart(2, '0')
          fechaNormalizada = `${year}-${month}-${day}`
        } else if (data.createdAt instanceof Date) {
          const year = data.createdAt.getFullYear()
          const month = String(data.createdAt.getMonth() + 1).padStart(2, '0')
          const day = String(data.createdAt.getDate()).padStart(2, '0')
          fechaNormalizada = `${year}-${month}-${day}`
        } else if (typeof data.createdAt === 'string') {
          if (data.createdAt.includes('T')) {
            const d = new Date(data.createdAt)
            if (!Number.isNaN(d.getTime())) {
              const year = d.getFullYear()
              const month = String(d.getMonth() + 1).padStart(2, '0')
              const day = String(d.getDate()).padStart(2, '0')
              fechaNormalizada = `${year}-${month}-${day}`
            } else {
              fechaNormalizada = data.createdAt.split('T')[0]
            }
          } else {
            fechaNormalizada = data.createdAt
          }
        }
      }
      
      // TERCERO: Si aún no hay fecha, usar updatedAt como último recurso
      if (!fechaNormalizada && data.updatedAt) {
        if (data.updatedAt?.toDate) {
          const fechaUpdated = data.updatedAt.toDate()
          const year = fechaUpdated.getFullYear()
          const month = String(fechaUpdated.getMonth() + 1).padStart(2, '0')
          const day = String(fechaUpdated.getDate()).padStart(2, '0')
          fechaNormalizada = `${year}-${month}-${day}`
        }
      }
      
      // Si aún no hay fecha, usar fecha actual como último recurso
      if (!fechaNormalizada) {
        console.warn('Venta sin fecha válida en ningún campo, usando fecha actual:', doc.id)
        const hoy = new Date()
        const year = hoy.getFullYear()
        const month = String(hoy.getMonth() + 1).padStart(2, '0')
        const day = String(hoy.getDate()).padStart(2, '0')
        fechaNormalizada = `${year}-${month}-${day}`
      }
      
      ventas.push({
        id: doc.id,
        ...data,
        // Usar la fecha normalizada (siempre en formato YYYY-MM-DD)
        fecha: fechaNormalizada
      })
    })
    
    // Ordenar manualmente por fecha si no se pudo ordenar en la query
    ventas.sort((a, b) => {
      if (!a.fecha || !b.fecha) return 0
      return b.fecha.localeCompare(a.fecha) // Orden descendente (más reciente primero)
    })
    
    return ventas
  } catch (error) {
    console.error('Error al obtener ventas:', error)
    throw error
  }
}

/**
 * Guardar una nueva venta en Firebase
 * Ahora usa la estructura: companies/{companyId}/sales/orders
 */
export const saveVenta = async (venta, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    // Remover el id temporal si existe
    const { id, companyId: _, ...ventaData } = venta
    
    const ventasRef = getOrdersCollection(companyIdToUse)
    const fechaVenta = ventaData.fecha || (() => {
      const d = new Date()
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    })()
    
    const docRef = await addDoc(ventasRef, {
      ...ventaData,
      fecha: fechaVenta,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...ventaData }
  } catch (error) {
    console.error('Error al guardar venta:', error)
    throw error
  }
}


/**
 * Actualizar una venta existente en Firebase
 * Ahora usa la estructura: companies/{companyId}/sales/orders
 */
export const updateVenta = async (ventaId, ventaData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { companyId: _, ...cleanedData } = ventaData
    const ventaRef = getOrderDoc(ventaId, companyIdToUse)
    
    await updateDoc(ventaRef, {
      ...cleanedData,
      updatedAt: serverTimestamp()
    })
    
    return { id: ventaId, ...cleanedData }
  } catch (error) {
    console.error('Error al actualizar venta:', error)
    throw error
  }
}

/**
 * Eliminar una venta de Firebase
 * Ahora usa la estructura: companies/{companyId}/sales/orders
 */
export const deleteVenta = async (ventaId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ventaRef = getOrderDoc(ventaId, companyIdToUse)
    await deleteDoc(ventaRef)
  } catch (error) {
    console.error('Error al eliminar venta:', error)
    throw error
  }
}

// ========== FUNCIONES PARA CLIENTES ==========

/**
 * Obtener todos los clientes desde Firebase
 * Ahora usa la estructura: companies/{companyId}/crm/contacts
 */
export const getClientes = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const clientesRef = getContactsCollection(companyIdToUse)
    let querySnapshot
    
    try {
      const q = query(clientesRef, orderBy('createdAt', 'desc'))
      querySnapshot = await getDocs(q)
    } catch (orderError) {
      // Si falla el orderBy, intentar solo con el filtro de companyId
      try {
        const q = query(clientesRef, where('companyId', '==', companyIdToUse))
        querySnapshot = await getDocs(q)
      } catch (filterError) {
        // Si también falla el filtro, obtener todos y filtrar en memoria
        console.warn('No se pudo filtrar por companyId en la query, filtrando en memoria:', filterError)
        const allSnapshot = await getDocs(clientesRef)
        const clientes = []
        allSnapshot.forEach((doc) => {
          const data = doc.data()
          if (data.companyId === companyIdToUse) {
            clientes.push({
              id: doc.id,
              ...data
            })
          }
        })
        return clientes
      }
    }
    
    const clientes = []
    querySnapshot.forEach((doc) => {
      clientes.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return clientes
  } catch (error) {
    console.error('Error al obtener clientes:', error)
    throw error
  }
}

/**
 * Guardar un nuevo cliente en Firebase
 */
/**
 * Guardar un nuevo cliente en Firebase
 * Ahora usa la estructura: companies/{companyId}/crm/contacts
 */
export const saveCliente = async (cliente, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    const { id, companyId: _, ...clienteData } = cliente
    const cleanedData = {}
    
    // Limpiar datos undefined
    for (const key in clienteData) {
      if (clienteData[key] !== undefined && clienteData[key] !== null) {
        cleanedData[key] = clienteData[key]
      }
    }
    
    const clientesRef = getContactsCollection(companyIdToUse)
    
    // EVITAR DUPLICADOS: Verificar si el número de documento ya existe
    if (cleanedData.numeroDocumento) {
      const q = query(clientesRef, where('numeroDocumento', '==', cleanedData.numeroDocumento))
      const querySnapshot = await getDocs(q)
      
      if (!querySnapshot.empty) {
        // Si existe, actualizar el existente en lugar de crear uno nuevo
        const existingDoc = querySnapshot.docs[0]
        const existingId = existingDoc.id
        console.log(`♻️ Cliente duplicado detectado (${cleanedData.numeroDocumento}), actualizando ID: ${existingId}`)
        return await updateCliente(existingId, cleanedData, companyIdToUse)
      }
    }
    
    const docRef = await addDoc(clientesRef, {
      ...cleanedData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...cleanedData }
  } catch (error) {
    console.error('Error al guardar cliente:', error)
    throw error
  }
}

/**
 * Actualizar un cliente existente en Firebase
 * Ahora usa la estructura: companies/{companyId}/crm/contacts
 */
export const updateCliente = async (clienteId, clienteData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    const { companyId: _, ...cleanedData } = Object.fromEntries(
      Object.entries(clienteData).filter(([_, v]) => v !== undefined && v !== null)
    )
    
    const clienteRef = getContactDoc(clienteId, companyIdToUse)
    
    await updateDoc(clienteRef, {
      ...cleanedData,
      updatedAt: serverTimestamp()
    })
    
    return { id: clienteId, ...cleanedData }
  } catch (error) {
    console.error('Error al actualizar cliente:', error)
    throw error
  }
}

/**
 * Eliminar un cliente de Firebase
 * Ahora usa la estructura: companies/{companyId}/crm/contacts
 */
export const deleteCliente = async (clienteId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const clienteRef = getContactDoc(clienteId, companyIdToUse)
    await deleteDoc(clienteRef)
  } catch (error) {
    console.error('Error al eliminar cliente:', error)
    throw error
  }
}

// ========== FUNCIONES PARA MÉTRICAS DE MARKETING ==========

/**
 * Guardar métricas de marketing en Firestore
 * @param {object} metricasData - Datos de las métricas a guardar (debe incluir platform y accountId)
 * @param {string} platform - 'instagram' o 'facebook'
 * @param {string} accountId - ID de la cuenta (Instagram Account ID o Facebook Page ID)
 */
export const guardarMetricasMarketing = async (metricasData, platform, accountId) => {
  try {
    const metricasRef = collection(db, 'marketing_metricas')
    const timestamp = new Date().toISOString()
    
    // Estructura de datos para guardar (evitar duplicar platform)
    const { platform: _, accountId: __, ...restData } = metricasData
    
    const dataToSave = {
      platform: platform,
      accountId: accountId,
      timestamp: timestamp,
      fecha: new Date().toISOString().split('T')[0], // Fecha en formato YYYY-MM-DD
      ...restData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }
    
    const docRef = await addDoc(metricasRef, dataToSave)
    return { id: docRef.id, ...dataToSave }
  } catch (error) {
    console.error('Error al guardar métricas de marketing:', error)
    throw error
  }
}

/**
 * Obtener métricas de marketing desde Firestore
 * @param {string} platform - 'instagram' o 'facebook' (opcional)
 * @param {string} accountId - ID de la cuenta (opcional)
 * @param {number} limit - Límite de resultados (opcional, por defecto 100)
 */
export const obtenerMetricasMarketing = async (platform = null, accountId = null, limit = 100) => {
  try {
    const metricasRef = collection(db, 'marketing_metricas')
    let q = query(metricasRef, orderBy('timestamp', 'desc'))
    
    // Aplicar filtros si se proporcionan
    if (platform) {
      q = query(q, orderBy('platform'), orderBy('timestamp', 'desc'))
    }
    
    const querySnapshot = await getDocs(q)
    const metricas = []
    
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      // Aplicar filtros en memoria si es necesario
      if ((!platform || data.platform === platform) && 
          (!accountId || data.accountId === accountId)) {
        metricas.push({
          id: doc.id,
          ...data
        })
      }
    })
    
    // Limitar resultados
    return metricas.slice(0, limit)
  } catch (error) {
    console.error('Error al obtener métricas de marketing:', error)
    throw error
  }
}

/**
 * Obtener las últimas métricas de una plataforma específica
 * @param {string} platform - 'instagram' o 'facebook'
 * @param {string} accountId - ID de la cuenta
 */
export const obtenerUltimasMetricas = async (platform, accountId) => {
  try {
    const metricas = await obtenerMetricasMarketing(platform, accountId, 1)
    return metricas.length > 0 ? metricas[0] : null
  } catch (error) {
    console.error('Error al obtener últimas métricas:', error)
    throw error
  }
}

// ========== FUNCIONES PARA UNIDADES DE MEDIDA ==========

/**
 * Obtener todas las unidades de medida desde Firebase
 */
export const getUnidadesMedida = async () => {
  try {
    const unidadesRef = collection(db, 'unidades_medida')
    let querySnapshot
    
    try {
      const q = query(unidadesRef, orderBy('nombre', 'asc'))
      querySnapshot = await getDocs(q)
    } catch (orderError) {
      console.warn('No se pudo ordenar unidades por nombre, obteniendo sin orden:', orderError)
      querySnapshot = await getDocs(unidadesRef)
    }
    
    const unidades = []
    querySnapshot.forEach((doc) => {
      unidades.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return unidades
  } catch (error) {
    console.error('Error al obtener unidades de medida:', error)
    throw error
  }
}

/**
 * Guardar una nueva unidad de medida en Firebase
 */
export const saveUnidadMedida = async (unidad) => {
  try {
    const { id, ...unidadData } = unidad
    
    // Limpiar valores undefined y null
    const cleanedData = Object.fromEntries(
      Object.entries(unidadData).filter(([_, v]) => v !== undefined && v !== null)
    )
    
    const unidadesRef = collection(db, 'unidades_medida')
    const docRef = await addDoc(unidadesRef, {
      ...cleanedData,
      valor_posicional: parseFloat(cleanedData.valor_posicional) || parseFloat(cleanedData.cantidad) || 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...cleanedData }
  } catch (error) {
    console.error('Error al guardar unidad de medida:', error)
    throw error
  }
}

/**
 * Actualizar una unidad de medida existente en Firebase
 */
export const updateUnidadMedida = async (unidadId, unidadData) => {
  try {
    const cleanedData = Object.fromEntries(
      Object.entries(unidadData).filter(([_, v]) => v !== undefined && v !== null)
    )
    
    const unidadRef = doc(db, 'unidades_medida', unidadId)
    await updateDoc(unidadRef, {
      ...cleanedData,
      valor_posicional: parseFloat(cleanedData.valor_posicional) || parseFloat(cleanedData.cantidad) || 1,
      updatedAt: serverTimestamp()
    })
    
    return { id: unidadId, ...cleanedData }
  } catch (error) {
    console.error('Error al actualizar unidad de medida:', error)
    throw error
  }
}

/**
 * Eliminar una unidad de medida de Firebase
 */
export const deleteUnidadMedida = async (unidadId) => {
  try {
    const unidadRef = doc(db, 'unidades_medida', unidadId)
    await deleteDoc(unidadRef)
  } catch (error) {
    console.error('Error al eliminar unidad de medida:', error)
    throw error
  }
}

// ========== FUNCIONES PARA FINANZAS ==========

/**
 * Obtener proveedores filtrados por companyId
 */
export const getProveedores = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const proveedoresRef = collection(db, 'proveedores')
    const q = query(
      proveedoresRef,
      where('companyId', '==', companyIdToUse),
      orderBy('createdAt', 'desc')
    )
    const querySnapshot = await getDocs(q)
    
    const proveedores = []
    querySnapshot.forEach((doc) => {
      proveedores.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return proveedores
  } catch (error) {
    console.error('Error al obtener proveedores:', error)
    throw error
  }
}

/**
 * Guardar un proveedor
 */
export const saveProveedor = async (proveedor, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...proveedorData } = proveedor
    
    const proveedoresRef = collection(db, 'proveedores')
    const docRef = await addDoc(proveedoresRef, {
      ...proveedorData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...proveedorData }
  } catch (error) {
    console.error('Error al guardar proveedor:', error)
    throw error
  }
}

/**
 * Obtener facturas de proveedores (cuentas por pagar)
 */
export const getFacturasProveedores = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const facturasRef = collection(db, 'facturas_proveedores')
    let querySnapshot
    
    try {
      // Intentar con ordenamiento (requiere índice compuesto)
      const q = query(
        facturasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fechaVencimiento', 'asc')
      )
      querySnapshot = await getDocs(q)
    } catch (indexError) {
      // Fallback: Filtrar solo por companyId y ordenar en memoria
      console.warn('Índice faltante para facturas_proveedores, ordenando en memoria...')
      const q = query(facturasRef, where('companyId', '==', companyIdToUse))
      querySnapshot = await getDocs(q)
    }
    
    const facturas = []
    querySnapshot.forEach((doc) => {
      facturas.push({ id: doc.id, ...doc.data() })
    })
    
    // Si caímos en el fallback, ordenar resultados
    if (!querySnapshot.query?._query?.explicitOrderBy?.length) {
      facturas.sort((a, b) => {
        const dateA = a.fechaVencimiento || ''
        const dateB = b.fechaVencimiento || ''
        return dateA.localeCompare(dateB)
      })
    }
    
    return facturas
  } catch (error) {
    console.error('Error al obtener facturas de proveedores:', error)
    throw error
  }
}

/**
 * Guardar factura de proveedor
 */
export const saveFacturaProveedor = async (factura, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...facturaData } = factura
    
    const facturasRef = collection(db, 'facturas_proveedores')
    const docRef = await addDoc(facturasRef, {
      ...facturaData,
      companyId: companyIdToUse,
      estado: facturaData.estado || 'pendiente',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...facturaData }
  } catch (error) {
    console.error('Error al guardar factura de proveedor:', error)
    throw error
  }
}

/**
 * Obtener asientos contables
 */
export const getAsientosContables = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const asientosRef = collection(db, 'asientos_contables')
    let querySnapshot
    
    try {
      const q = query(
        asientosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (indexError) {
      console.warn('Índice faltante para asientos_contables, ordenando en memoria...')
      const q = query(asientosRef, where('companyId', '==', companyIdToUse))
      querySnapshot = await getDocs(q)
    }
    
    const asientos = []
    querySnapshot.forEach((doc) => {
      asientos.push({ id: doc.id, ...doc.data() })
    })
    
    if (!querySnapshot.query?._query?.explicitOrderBy?.length) {
      asientos.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
    }
    
    return asientos
  } catch (error) {
    console.error('Error al obtener asientos contables:', error)
    throw error
  }
}

/**
 * Guardar asiento contable
 */
export const saveAsientoContable = async (asiento, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...asientoData } = asiento
    
    const asientosRef = collection(db, 'asientos_contables')
    const docRef = await addDoc(asientosRef, {
      ...asientoData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...asientoData }
  } catch (error) {
    console.error('Error al guardar asiento contable:', error)
    throw error
  }
}

/**
 * Obtener movimientos de tesorería
 */
export const getMovimientosTesoreria = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const movimientosRef = collection(db, 'movimientos_tesoreria')
    const q = query(
      movimientosRef,
      where('companyId', '==', companyIdToUse),
      orderBy('fecha', 'desc')
    )
    const querySnapshot = await getDocs(q)
    
    const movimientos = []
    querySnapshot.forEach((doc) => {
      movimientos.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return movimientos
  } catch (error) {
    console.error('Error al obtener movimientos de tesorería:', error)
    throw error
  }
}

/**
 * Guardar movimiento de tesorería
 */
export const saveMovimientoTesoreria = async (movimiento, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...movimientoData } = movimiento
    
    const movimientosRef = collection(db, 'movimientos_tesoreria')
    const docRef = await addDoc(movimientosRef, {
      ...movimientoData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...movimientoData }
  } catch (error) {
    console.error('Error al guardar movimiento de tesorería:', error)
    throw error
  }
}

// ========== FUNCIONES PARA COTIZACIONES ==========

/**
 * Obtener cotizaciones filtradas por companyId
 */
/**
 * Obtener todas las cotizaciones desde Firebase
 * Ahora usa la estructura: companies/{companyId}/sales/quotes
 */
export const getCotizaciones = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const cotizacionesRef = getQuotesCollection(companyIdToUse)
    const q = query(cotizacionesRef, orderBy('createdAt', 'desc'))
    const querySnapshot = await getDocs(q)
    
    const cotizaciones = []
    querySnapshot.forEach((doc) => {
      cotizaciones.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return cotizaciones
  } catch (error) {
    console.error('Error al obtener cotizaciones:', error)
    throw error
  }
}

/**
 * Guardar una cotización
 * Ahora usa la estructura: companies/{companyId}/sales/quotes
 */
export const saveCotizacion = async (cotizacion, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, companyId: _, ...cotizacionData } = cotizacion
    
    const cotizacionesRef = getQuotesCollection(companyIdToUse)
    const docRef = await addDoc(cotizacionesRef, {
      ...cotizacionData,
      estado: cotizacionData.estado || 'pendiente',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...cotizacionData }
  } catch (error) {
    console.error('Error al guardar cotización:', error)
    throw error
  }
}

/**
 * Actualizar una cotización existente
 */
/**
 * Actualizar una cotización existente
 * Ahora usa la estructura: companies/{companyId}/sales/quotes
 */
export const updateCotizacion = async (cotizacionId, cotizacionData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { companyId: _, ...cleanedData } = cotizacionData
    const cotizacionRef = getQuoteDoc(cotizacionId, companyIdToUse)
    
    await updateDoc(cotizacionRef, {
      ...cleanedData,
      updatedAt: serverTimestamp()
    })
    
    return { id: cotizacionId, ...cleanedData }
  } catch (error) {
    console.error('Error al actualizar cotización:', error)
    throw error
  }
}

/**
 * Eliminar una cotización
 */
/**
 * Eliminar una cotización
 * Ahora usa la estructura: companies/{companyId}/sales/quotes
 */
export const deleteCotizacion = async (cotizacionId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const cotizacionRef = getQuoteDoc(cotizacionId, companyIdToUse)
    await deleteDoc(cotizacionRef)
  } catch (error) {
    console.error('Error al eliminar cotización:', error)
    throw error
  }
}

// ========== FUNCIONES PARA LISTAS DE PRECIOS ==========

/**
 * Obtener listas de precios filtradas por companyId
 */
export const getListasPrecios = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const listasRef = collection(db, 'listas_precios')
    const q = query(
      listasRef,
      where('companyId', '==', companyIdToUse),
      orderBy('createdAt', 'desc')
    )
    const querySnapshot = await getDocs(q)
    
    const listas = []
    querySnapshot.forEach((doc) => {
      listas.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return listas
  } catch (error) {
    console.error('Error al obtener listas de precios:', error)
    throw error
  }
}

/**
 * Guardar una lista de precios
 */
export const saveListaPrecios = async (lista, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...listaData } = lista
    
    const listasRef = collection(db, 'listas_precios')
    const docRef = await addDoc(listasRef, {
      ...listaData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...listaData }
  } catch (error) {
    console.error('Error al guardar lista de precios:', error)
    throw error
  }
}

// ========== FUNCIONES PARA GARANTÍAS ==========

/**
 * Obtener garantías filtradas por companyId
 */
export const getGarantias = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const garantiasRef = collection(db, 'garantias')
    let querySnapshot
    
    try {
      const q = query(
        garantiasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (indexError) {
      console.warn('Índice faltante para garantias, ordenando en memoria...')
      const q = query(garantiasRef, where('companyId', '==', companyIdToUse))
      querySnapshot = await getDocs(q)
    }
    
    const garantias = []
    querySnapshot.forEach((doc) => {
      garantias.push({ id: doc.id, ...doc.data() })
    })
    
    if (!querySnapshot.query?._query?.explicitOrderBy?.length) {
      garantias.sort((a, b) => {
        const timeA = a.createdAt?.seconds || 0
        const timeB = b.createdAt?.seconds || 0
        return timeB - timeA
      })
    }
    
    return garantias
  } catch (error) {
    console.error('Error al obtener garantías:', error)
    throw error
  }
}

/**
 * Guardar una garantía
 */
export const saveGarantia = async (garantia, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...garantiaData } = garantia
    
    const garantiasRef = collection(db, 'garantias')
    const docRef = await addDoc(garantiasRef, {
      ...garantiaData,
      companyId: companyIdToUse,
      estado: garantiaData.estado || 'activa',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...garantiaData }
  } catch (error) {
    console.error('Error al guardar garantía:', error)
    throw error
  }
}

/**
 * Actualizar una garantía existente
 */
export const updateGarantia = async (garantiaId, garantiaData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const garantiaRef = doc(db, 'garantias', garantiaId)
    
    // Verificar que la garantía pertenezca a la empresa antes de actualizar
    const garantiaSnap = await getDoc(garantiaRef)
    if (garantiaSnap.exists()) {
      const garantia = garantiaSnap.data()
      if (garantia.companyId !== companyIdToUse) {
        throw new Error('No tienes permiso para actualizar esta garantía')
      }
    }
    
    // Asegurar que el companyId se mantenga
    garantiaData.companyId = companyIdToUse
    
    await updateDoc(garantiaRef, {
      ...garantiaData,
      updatedAt: serverTimestamp()
    })
    
    return { id: garantiaId, ...garantiaData }
  } catch (error) {
    console.error('Error al actualizar garantía:', error)
    throw error
  }
}

// ========== FUNCIONES PARA RECLAMOS ==========

/**
 * Obtener reclamos filtrados por companyId
 */
export const getReclamos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const reclamosRef = collection(db, 'reclamos')
    const q = query(
      reclamosRef,
      where('companyId', '==', companyIdToUse),
      orderBy('createdAt', 'desc')
    )
    const querySnapshot = await getDocs(q)
    
    const reclamos = []
    querySnapshot.forEach((doc) => {
      reclamos.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return reclamos
  } catch (error) {
    console.error('Error al obtener reclamos:', error)
    throw error
  }
}

/**
 * Guardar un reclamo
 */
export const saveReclamo = async (reclamo, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...reclamoData } = reclamo
    
    const reclamosRef = collection(db, 'reclamos')
    const docRef = await addDoc(reclamosRef, {
      ...reclamoData,
      companyId: companyIdToUse,
      estado: reclamoData.estado || 'Registrado',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...reclamoData }
  } catch (error) {
    console.error('Error al guardar reclamo:', error)
    throw error
  }
}

/**
 * Actualizar un reclamo existente
 */
export const updateReclamo = async (reclamoId, reclamoData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const reclamosRef = collection(db, 'reclamos')
    const reclamoDoc = doc(reclamosRef, reclamoId)
    
    await updateDoc(reclamoDoc, {
      ...reclamoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: reclamoId, ...reclamoData }
  } catch (error) {
    console.error('Error al actualizar reclamo:', error)
    throw error
  }
}

// ========== FUNCIONES PARA NOTAS DE CRÉDITO Y DÉBITO ==========

/**
 * Obtener todas las notas de crédito y débito filtradas por companyId
 */
export const getNotasCreditoDebito = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const notasRef = collection(db, 'notas_credito_debito')
    let querySnapshot
    
    try {
      const q = query(
        notasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (orderError) {
      // Si falla el orderBy, intentar solo con el filtro de companyId
      try {
        const q = query(notasRef, where('companyId', '==', companyIdToUse))
        querySnapshot = await getDocs(q)
      } catch (filterError) {
        // Si también falla el filtro, obtener todos y filtrar en memoria
        console.warn('No se pudo filtrar por companyId en la query, filtrando en memoria:', filterError)
        const allSnapshot = await getDocs(notasRef)
        const notas = []
        allSnapshot.forEach((doc) => {
          const data = doc.data()
          if (data.companyId === companyIdToUse) {
            notas.push({
              id: doc.id,
              ...data
            })
          }
        })
        // Ordenar por fecha en memoria
        return notas.sort((a, b) => {
          const fechaA = a.fecha || a.createdAt?.toDate?.() || new Date(0)
          const fechaB = b.fecha || b.createdAt?.toDate?.() || new Date(0)
          return fechaB - fechaA
        })
      }
    }
    
    const notas = []
    querySnapshot.forEach((doc) => {
      notas.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return notas
  } catch (error) {
    console.error('Error al obtener notas de crédito y débito:', error)
    throw error
  }
}

/**
 * Guardar una nueva nota de crédito o débito en Firebase
 */
export const saveNotaCreditoDebito = async (nota, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    // Remover el id temporal si existe
    const { id, ...notaData } = nota
    
    // Agregar companyId a la nota
    notaData.companyId = companyIdToUse
    
    const notasRef = collection(db, 'notas_credito_debito')
    const docRef = await addDoc(notasRef, {
      ...notaData,
      fecha: notaData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...notaData }
  } catch (error) {
    console.error('Error al guardar nota de crédito/débito:', error)
    throw error
  }
}

// ========== FUNCIONES PARA PEDIDOS ==========

/**
 * Obtener todos los pedidos desde Firebase filtrados por companyId
 */
export const getPedidos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const pedidosRef = collection(db, 'pedidos')
    
    let querySnapshot
    try {
      const q = query(
        pedidosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      const allSnapshot = await getDocs(pedidosRef)
      querySnapshot = allSnapshot
    }
    
    const pedidos = []
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      if (data.companyId === companyIdToUse || !companyIdToUse) {
        pedidos.push({
          id: doc.id,
          ...data,
          fecha: data.fecha || (data.createdAt?.toDate ? data.createdAt.toDate().toISOString().split('T')[0] : new Date().toISOString().split('T')[0])
        })
      }
    })
    
    return pedidos
  } catch (error) {
    console.error('Error al obtener pedidos:', error)
    throw error
  }
}

/**
 * Guardar un nuevo pedido en Firebase
 */
export const savePedido = async (pedido, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...pedidoData } = pedido
    
    const pedidosRef = collection(db, 'pedidos')
    const docRef = await addDoc(pedidosRef, {
      ...pedidoData,
      companyId: companyIdToUse,
      estado: pedidoData.estado || 'Pendiente',
      fecha: pedidoData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...pedidoData }
  } catch (error) {
    console.error('Error al guardar pedido:', error)
    throw error
  }
}

/**
 * Actualizar un pedido existente
 */
export const updatePedido = async (pedidoId, pedidoData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const pedidoRef = doc(db, 'pedidos', pedidoId)
    
    await updateDoc(pedidoRef, {
      ...pedidoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: pedidoId, ...pedidoData }
  } catch (error) {
    console.error('Error al actualizar pedido:', error)
    throw error
  }
}

/**
 * Eliminar un pedido
 */
export const deletePedido = async (pedidoId, companyId = null) => {
  try {
    const pedidoRef = doc(db, 'pedidos', pedidoId)
    await deleteDoc(pedidoRef)
    return true
  } catch (error) {
    console.error('Error al eliminar pedido:', error)
    throw error
  }
}

// ========== FUNCIONES PARA ENVÍOS Y LOGÍSTICA ==========

/**
 * Obtener todos los envíos desde Firebase filtrados por companyId
 */
export const getEnvios = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const enviosRef = collection(db, 'envios')
    
    let querySnapshot
    try {
      const q = query(
        enviosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fechaEnvio', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      const allSnapshot = await getDocs(enviosRef)
      querySnapshot = allSnapshot
    }
    
    const envios = []
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      if (data.companyId === companyIdToUse || !companyIdToUse) {
        envios.push({
          id: doc.id,
          ...data
        })
      }
    })
    
    return envios
  } catch (error) {
    console.error('Error al obtener envíos:', error)
    throw error
  }
}

/**
 * Guardar un nuevo envío en Firebase
 */
export const saveEnvio = async (envio, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...envioData } = envio
    
    const enviosRef = collection(db, 'envios')
    const docRef = await addDoc(enviosRef, {
      ...envioData,
      companyId: companyIdToUse,
      estado: envioData.estado || 'Pendiente',
      fechaEnvio: envioData.fechaEnvio || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...envioData }
  } catch (error) {
    console.error('Error al guardar envío:', error)
    throw error
  }
}

/**
 * Actualizar un envío existente
 */
export const updateEnvio = async (envioId, envioData, companyId = null) => {
  try {
    const envioRef = doc(db, 'envios', envioId)
    
    await updateDoc(envioRef, {
      ...envioData,
      updatedAt: serverTimestamp()
    })
    
    return { id: envioId, ...envioData }
  } catch (error) {
    console.error('Error al actualizar envío:', error)
    throw error
  }
}

// ========== FUNCIONES PARA KARDEX/INVENTARIOS ==========

/**
 * Obtener movimientos de kardex desde Firebase filtrados por companyId
 */
export const getKardex = async (productoId = null, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const kardexRef = collection(db, 'kardex')
    
    let querySnapshot
    if (productoId) {
      try {
        const q = query(
          kardexRef,
          where('companyId', '==', companyIdToUse),
          where('productoId', '==', productoId),
          orderBy('fecha', 'desc')
        )
        querySnapshot = await getDocs(q)
      } catch (error) {
        const q = query(kardexRef, where('companyId', '==', companyIdToUse))
        querySnapshot = await getDocs(q)
      }
    } else {
      try {
        const q = query(
          kardexRef,
          where('companyId', '==', companyIdToUse),
          orderBy('fecha', 'desc')
        )
        querySnapshot = await getDocs(q)
      } catch (error) {
        const q = query(kardexRef)
        querySnapshot = await getDocs(q)
      }
    }
    const movimientos = []
    
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      if (data.companyId === companyIdToUse) {
        if (!productoId || data.productoId === productoId) {
          movimientos.push({
            id: doc.id,
            ...data
          })
        }
      }
    })
    
    return movimientos
  } catch (error) {
    console.error('Error al obtener kardex:', error)
    throw error
  }
}

/**
 * Guardar un movimiento de kardex en Firebase
 */
export const saveMovimientoKardex = async (movimiento, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...movimientoData } = movimiento
    
    const kardexRef = collection(db, 'kardex')
    const docRef = await addDoc(kardexRef, {
      ...movimientoData,
      companyId: companyIdToUse,
      fecha: movimientoData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...movimientoData }
  } catch (error) {
    console.error('Error al guardar movimiento de kardex:', error)
    throw error
  }
}

/**
 * Obtener stock por almacén
 */
export const getStockAlmacen = async (almacenId = null, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const stockRef = collection(db, 'stock_almacen')
    
    let q
    if (almacenId) {
      try {
        q = query(
          stockRef,
          where('companyId', '==', companyIdToUse),
          where('almacenId', '==', almacenId)
        )
      } catch (error) {
        q = query(stockRef, where('companyId', '==', companyIdToUse))
      }
    } else {
      q = query(stockRef, where('companyId', '==', companyIdToUse))
    }
    
    const querySnapshot = await getDocs(q)
    const stock = []
    
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      if (data.companyId === companyIdToUse) {
        if (!almacenId || data.almacenId === almacenId) {
          stock.push({
            id: doc.id,
            ...data
          })
        }
      }
    })
    
    return stock
  } catch (error) {
    console.error('Error al obtener stock por almacén:', error)
    throw error
  }
}

/**
 * Escucha stock_almacen en tiempo real (todas las tiendas de la empresa).
 */
export const listenToStockAlmacen = (companyId, callback, almacenId = null) => {
  const companyIdToUse = companyId || getCurrentCompanyId()
  if (!companyIdToUse) return () => {}

  const stockRef = collection(db, 'stock_almacen')
  const q = query(stockRef, where('companyId', '==', companyIdToUse))

  return onSnapshot(
    q,
    (snapshot) => {
      const stock = []
      snapshot.forEach((d) => {
        const data = d.data()
        if (data.companyId !== companyIdToUse) return
        if (
          almacenId &&
          data.almacenId !== almacenId &&
          data.tiendaId !== almacenId
        ) {
          return
        }
        stock.push({ id: d.id, ...data })
      })
      callback(stock)
    },
    (error) => {
      console.error('Error listening to stock_almacen:', error)
    }
  )
}

/**
 * Construye el id de variante usado en stock_almacen
 */
export const buildStockVariantId = (productoId, talla = null, color = null, presentacion = null) => {
  if (presentacion) {
    return `${productoId}_P${String(presentacion).replace(/\s+/g, '')}`
  }
  if (talla || color) {
    const tallaPart = talla ? `T${String(talla).replace(/\s+/g, '')}` : 'N'
    const colorPart = color ? `C${String(color).replace(/\s+/g, '')}` : 'N'
    return `${productoId}_${tallaPart}_${colorPart}`
  }
  return 'UNICO'
}

/**
 * Actualizar stock de una variante específica en un almacén (Transaccional)
 * Firma: updateStockAlmacen(productoId, almacenId, variantId, deltaCantidad, companyId, meta?)
 * meta: { talla, color, presentacion, medida }
 */
export const updateStockAlmacen = async (productoId, almacenId, variantId, deltaCantidad, companyId = null, meta = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const resolvedAlmacenId = String(almacenId || '').trim()
    if (!productoId) throw new Error('productoId es requerido para actualizar stock')
    if (!resolvedAlmacenId) throw new Error('Debe seleccionar un almacén / tienda (almacenId vacío)')
    const resolvedVariantId = variantId || 'UNICO'
    
    // Primero, intentamos encontrar el documento de stock real consultando
    const stockRefCol = collection(db, 'stock_almacen')
    let stockRef = null

    const findExisting = async (field) => {
      const q = query(
        stockRefCol,
        where('companyId', '==', companyIdToUse),
        where(field, '==', resolvedAlmacenId),
        where('productoId', '==', productoId)
      )
      const snap = await getDocs(q)
      if (snap.empty) return null
      const found = snap.docs.find(d => {
        let sVid = d.data().variantId || "UNICO"
        return sVid === resolvedVariantId || (resolvedVariantId === "UNICO" && (!d.data().variantId || d.data().variantId === "UNICO"))
      })
      return found ? doc(db, 'stock_almacen', found.id) : null
    }

    try {
      stockRef = await findExisting('almacenId')
      if (!stockRef) stockRef = await findExisting('tiendaId')
    } catch (err) {
      console.warn("No se pudo consultar stock previo", err)
    }

    if (!stockRef) {
      // CRITICAL: incluir productoId — sin él, dos productos UNICO en la misma tienda
      // comparten documento y el stock se mezcla (ej. FANTA suma a LOMO).
      const stockDocId = `${companyIdToUse}_${resolvedAlmacenId}_${productoId}_${resolvedVariantId}`.replace(/[\/\\]/g, '_')
      stockRef = doc(db, 'stock_almacen', stockDocId)
    }

    // Número de llegada en la tienda (1…∞) — independiente del ID de origen
    let numeroEnTienda = null
    try {
      let snapTienda = null
      try {
        snapTienda = await getDocs(query(
          stockRefCol,
          where('companyId', '==', companyIdToUse),
          where('tiendaId', '==', resolvedAlmacenId)
        ))
      } catch (_) {
        snapTienda = await getDocs(query(
          stockRefCol,
          where('companyId', '==', companyIdToUse),
          where('almacenId', '==', resolvedAlmacenId)
        ))
      }
      const byProduct = new Map()
      snapTienda.forEach((d) => {
        const data = d.data()
        if (!data.productoId) return
        const n = parseInt(data.numeroEnTienda, 10)
        if (Number.isNaN(n)) return
        const cur = byProduct.get(data.productoId)
        if (cur == null || n < cur) byProduct.set(data.productoId, n)
      })
      if (byProduct.has(productoId)) {
        numeroEnTienda = byProduct.get(productoId)
      } else {
        const vals = Array.from(byProduct.values())
        numeroEnTienda = (vals.length ? Math.max(...vals) : 0) + 1
      }
    } catch (e) {
      console.warn('No se pudo resolver numeroEnTienda:', e)
      numeroEnTienda = 1
    }
    
    await runTransaction(db, async (transaction) => {
      const stockDoc = await transaction.get(stockRef)
      
      if (!stockDoc.exists()) {
        transaction.set(stockRef, {
          companyId: companyIdToUse,
          almacenId: resolvedAlmacenId,
          tiendaId: resolvedAlmacenId,
          productoId: productoId,
          variantId: resolvedVariantId,
          cantidad: parseFloat(deltaCantidad) || 0,
          numeroEnTienda,
          ...(meta?.talla ? { talla: meta.talla } : {}),
          ...(meta?.color ? { color: meta.color } : {}),
          ...(meta?.presentacion ? { presentacion: meta.presentacion } : {}),
          ...(meta?.medida ? { medida: meta.medida } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      } else {
        const data = stockDoc.data()
        // Si el doc colisionado es de OTRO producto, no tocar — escribir en id correcto
        if (data.productoId && String(data.productoId) !== String(productoId)) {
          const safeId = `${companyIdToUse}_${resolvedAlmacenId}_${productoId}_${resolvedVariantId}`.replace(/[\/\\]/g, '_')
          const safeRef = doc(db, 'stock_almacen', safeId)
          const safeDoc = await transaction.get(safeRef)
          if (!safeDoc.exists()) {
            transaction.set(safeRef, {
              companyId: companyIdToUse,
              almacenId: resolvedAlmacenId,
              tiendaId: resolvedAlmacenId,
              productoId: productoId,
              variantId: resolvedVariantId,
              cantidad: parseFloat(deltaCantidad) || 0,
              numeroEnTienda,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            })
          } else {
            const cur = parseFloat(safeDoc.data().cantidad || 0)
            const patch = {
              cantidad: cur + parseFloat(deltaCantidad),
              updatedAt: serverTimestamp()
            }
            if (safeDoc.data().numeroEnTienda == null && numeroEnTienda != null) {
              patch.numeroEnTienda = numeroEnTienda
            }
            transaction.update(safeRef, patch)
          }
          return
        }

        const currentCantidad = parseFloat(data.cantidad || 0)
        const newCantidad = currentCantidad + parseFloat(deltaCantidad)
        const patch = {
          cantidad: newCantidad,
          ...(meta?.talla && !data.talla ? { talla: meta.talla } : {}),
          ...(meta?.color && !data.color ? { color: meta.color } : {}),
          ...(meta?.presentacion && !data.presentacion ? { presentacion: meta.presentacion } : {}),
          updatedAt: serverTimestamp()
        }
        if (data.numeroEnTienda == null && numeroEnTienda != null) {
          patch.numeroEnTienda = numeroEnTienda
        }
        transaction.update(stockRef, patch)
      }
    })
    
    return true
  } catch (error) {
    console.error('Error al actualizar stock de variante por almacén:', error)
    throw error
  }
}

// ========== FUNCIONES PARA ALMACENES ==========

/**
 * Elimina almacenes/tiendas duplicados:
 * 1) por id
 * 2) por nombre (mismo nombre en la misma empresa = misma tienda).
 * Si hay stockData, conserva el id que tiene más inventario para no perder existencias.
 */
export const dedupeAlmacenes = (list, stockData = null) => {
  if (!Array.isArray(list) || list.length === 0) return []

  const byId = new Map()
  for (const a of list) {
    if (!a || a.id == null || a.id === '') continue
    if (!byId.has(a.id)) byId.set(a.id, a)
  }

  const groups = new Map()
  for (const a of byId.values()) {
    const key = String(a.nombre || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase()
    const gKey = key || `__id__:${a.id}`
    if (!groups.has(gKey)) groups.set(gKey, [])
    groups.get(gKey).push(a)
  }

  const stockOf = (almacenId) => {
    if (!Array.isArray(stockData) || !stockData.length) return 0
    return stockData
      .filter(s => s.almacenId === almacenId || s.tiendaId === almacenId)
      .reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
  }

  const createdAtMs = (a) => {
    if (!a?.createdAt) return 0
    if (typeof a.createdAt?.toDate === 'function') return a.createdAt.toDate().getTime()
    if (a.createdAt.seconds) return a.createdAt.seconds * 1000
    if (a.createdAt._seconds) return a.createdAt._seconds * 1000
    const t = new Date(a.createdAt).getTime()
    return Number.isFinite(t) ? t : 0
  }

  const result = []
  for (const group of groups.values()) {
    if (group.length === 1) {
      result.push(group[0])
      continue
    }
    // Preferir la tienda con más stock; desempate: más antigua
    let best = group[0]
    let bestScore = stockOf(best.id)
    let bestAge = createdAtMs(best)
    for (let i = 1; i < group.length; i++) {
      const cand = group[i]
      const score = stockOf(cand.id)
      const age = createdAtMs(cand)
      if (score > bestScore || (score === bestScore && age > 0 && (bestAge === 0 || age < bestAge))) {
        best = cand
        bestScore = score
        bestAge = age
      }
    }
    result.push({
      ...best,
      // ids hermanos descartados (útil para sumar stock huérfano)
      _aliasIds: group.map(g => g.id),
    })
  }

  return result
}

/**
 * Obtener almacenes filtrados por companyId
 */
export const getAlmacenes = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const almacenesRef = collection(db, 'almacenes')
    
    try {
      const q = query(
        almacenesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const almacenes = []
      querySnapshot.forEach((doc) => {
        almacenes.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return dedupeAlmacenes(almacenes)
    } catch (error) {
      // Si falla el orderBy, intentar solo con el filtro
      const q = query(almacenesRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const almacenes = []
      querySnapshot.forEach((doc) => {
        almacenes.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return dedupeAlmacenes(almacenes).sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0)
        const dateB = b.createdAt?.toDate?.() || new Date(0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener almacenes:', error)
    throw error
  }
}

/**
 * Obtener tiendas filtradas por companyId
 */
export const getTiendas = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const tiendasRef = collection(db, 'tiendas')
    try {
      const q = query(
        tiendasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      const tiendas = []
      querySnapshot.forEach((docSnap) => {
        tiendas.push({ id: docSnap.id, ...docSnap.data() })
      })
      return tiendas
    } catch (error) {
      const q = query(tiendasRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      const tiendas = []
      querySnapshot.forEach((docSnap) => {
        tiendas.push({ id: docSnap.id, ...docSnap.data() })
      })
      return tiendas
    }
  } catch (error) {
    console.error('Error al obtener tiendas:', error)
    return []
  }
}

/**
 * Actualizar una tienda (colección tiendas; se espeja en almacenes al guardar desde el editor)
 */
export const updateTienda = async (tiendaId, tiendaData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const tiendaRef = doc(db, 'tiendas', tiendaId)
    const snap = await getDoc(tiendaRef)
    if (!snap.exists()) {
      await setDoc(tiendaRef, {
        ...tiendaData,
        companyId: companyIdToUse,
        tipo: tiendaData.tipo || 'tienda',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
    } else {
      await updateDoc(tiendaRef, {
        ...tiendaData,
        updatedAt: serverTimestamp()
      })
    }
    return { id: tiendaId, ...tiendaData }
  } catch (error) {
    console.error('Error al actualizar tienda:', error)
    throw error
  }
}

/**
 * Guardar una tienda.
 * La lista de tiendas se lee de la colección `tiendas`, pero stock, kardex y
 * transferencias se apoyan en `almacenes`. Se escribe en ambas con el mismo id
 * para que la tienda sea visible y operable a la vez.
 */
export const saveTienda = async (tienda, companyId = null) => {
  const companyIdToUse = companyId || getCurrentCompanyId()
  const { id, ...tiendaData } = tienda
  const data = {
    ...tiendaData,
    tipo: tiendaData.tipo || 'tienda',
    companyId: companyIdToUse
  }

  const created = await addDoc(collection(db, 'tiendas'), {
    ...data,
    createdAt: serverTimestamp()
  })

  try {
    await setDoc(
      doc(db, 'almacenes', created.id),
      { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true }
    )
  } catch (error) {
    console.warn('No se pudo espejar la tienda en almacenes:', error)
  }

  return { id: created.id, ...data }
}

/**
 * Guardar un almacén
 */
export const saveAlmacen = async (almacen, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...almacenData } = almacen
    
    // Obtener todos los almacenes de esta empresa para encontrar el siguiente índice secuencial
    const q = query(collection(db, 'almacenes'), where('companyId', '==', companyIdToUse))
    const querySnapshot = await getDocs(q)
    const existingIds = []
    querySnapshot.forEach(docSnap => {
      existingIds.push(docSnap.id)
    })
    
    let nextSuffix = 1
    const matchingSuffixes = existingIds
      .filter(existingId => existingId.startsWith(companyIdToUse))
      .map(existingId => existingId.slice(companyIdToUse.length))
      .map(suffix => parseInt(suffix))
      .filter(num => !isNaN(num))
      
    if (matchingSuffixes.length > 0) {
      nextSuffix = Math.max(...matchingSuffixes) + 1
    }
    
    const newStoreId = `${companyIdToUse}${nextSuffix}`
    const storeRef = doc(db, 'almacenes', newStoreId)
    
    await setDoc(storeRef, {
      ...almacenData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: newStoreId, ...almacenData }
  } catch (error) {
    console.error('Error al guardar almacén:', error)
    throw error
  }
}

/**
 * Actualizar un almacén
 */
export const updateAlmacen = async (almacenId, almacenData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const almacenRef = doc(db, 'almacenes', almacenId)
    
    const snap = await getDoc(almacenRef)
    if (!snap.exists()) {
      await setDoc(almacenRef, {
        ...almacenData,
        companyId: companyIdToUse,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
    } else {
      await updateDoc(almacenRef, {
        ...almacenData,
        updatedAt: serverTimestamp()
      })
    }
    
    return { id: almacenId, ...almacenData }
  } catch (error) {
    console.error('Error al actualizar almacén:', error)
    throw error
  }
}

/**
 * Eliminar un almacén
 */
export const deleteAlmacen = async (almacenId) => {
  try {
    const almacenRef = doc(db, 'almacenes', almacenId)
    await deleteDoc(almacenRef)
    return true
  } catch (error) {
    console.error('Error al eliminar almacén:', error)
    throw error
  }
}

/**
 * Obtener transferencias entre almacenes
 */
const sortTransferenciasDesc = (list) =>
  [...(list || [])].sort((a, b) => {
    const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.fecha || 0).getTime()
    const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.fecha || 0).getTime()
    return timeB - timeA
  })

export const getTransferencias = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const transferenciasRef = collection(db, 'transferencias_almacenes')
    
    try {
      const q = query(
        transferenciasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const transferencias = []
      querySnapshot.forEach((doc) => {
        transferencias.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return transferencias
    } catch (error) {
      const q = query(transferenciasRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const transferencias = []
      querySnapshot.forEach((doc) => {
        transferencias.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return sortTransferenciasDesc(transferencias)
    }
  } catch (error) {
    console.error('Error al obtener transferencias:', error)
    throw error
  }
}

/**
 * Escucha transferencias en tiempo real.
 */
export const listenToTransferencias = (companyId, callback) => {
  const companyIdToUse = companyId || getCurrentCompanyId()
  if (!companyIdToUse) return () => {}

  const transferenciasRef = collection(db, 'transferencias_almacenes')
  const q = query(transferenciasRef, where('companyId', '==', companyIdToUse))

  return onSnapshot(
    q,
    (snapshot) => {
      const transferencias = []
      snapshot.forEach((d) => transferencias.push({ id: d.id, ...d.data() }))
      callback(sortTransferenciasDesc(transferencias))
    },
    (error) => {
      console.error('Error listening to transferencias:', error)
    }
  )
}

/**
 * Escucha almacenes/tiendas en tiempo real.
 */
export const listenToAlmacenes = (companyId, callback) => {
  const companyIdToUse = companyId || getCurrentCompanyId()
  if (!companyIdToUse) return () => {}

  const almacenesRef = collection(db, 'almacenes')
  const q = query(almacenesRef, where('companyId', '==', companyIdToUse))

  return onSnapshot(
    q,
    (snapshot) => {
      const almacenes = []
      snapshot.forEach((d) => almacenes.push({ id: d.id, ...d.data() }))
      callback(dedupeAlmacenes(almacenes))
    },
    (error) => {
      console.error('Error listening to almacenes:', error)
    }
  )
}

/**
 * Snapshot liviano del producto para recrearlo en la tienda destino si no existe.
 */
/**
 * Config de tallas/colores activa POR TIENDA (no pisa el catálogo global).
 * Al recibir una transferencia, marca como seleccionadas solo las variantes enviadas
 * (y conserva las que ya estaban activas en esa tienda).
 */
export const buildVariantesConfigPorTienda = (producto, tiendaId, lineas = []) => {
  const prevAll = (producto && producto.variantesConfigPorTienda) || {}
  const prev = prevAll[tiendaId] || {}
  const normTalla = (t) => {
    if (typeof t === 'string') return { nombre: t, seleccionado: false }
    return {
      nombre: t?.nombre || String(t || ''),
      seleccionado: !!t?.seleccionado,
    }
  }
  const normColor = (c) => {
    if (typeof c === 'string') return { nombre: c, hex: '#000000', seleccionado: false }
    return {
      nombre: c?.nombre || c?.color || String(c || ''),
      hex: c?.hex || '#000000',
      seleccionado: !!c?.seleccionado,
    }
  }

  const recvT = new Set((lineas || []).map(l => l.talla).filter(Boolean).map(String))
  const recvC = new Set((lineas || []).map(l => l.color).filter(Boolean).map(String))

  const baseTallas = (prev.tallas && prev.tallas.length)
    ? prev.tallas.map(normTalla)
    : (producto?.tallas || []).map(normTalla)
  const baseColores = (prev.colores && prev.colores.length)
    ? prev.colores.map(normColor)
    : (producto?.colores || []).map(normColor)

  const prevTSel = new Set(baseTallas.filter(t => t.seleccionado).map(t => t.nombre))
  const prevCSel = new Set(baseColores.filter(c => c.seleccionado).map(c => c.nombre))

  // Primera recepción en la tienda: solo las enviadas quedan activas.
  // Si ya había config, se suman las nuevas (OR).
  const firstArrival = !(prev.tallas && prev.tallas.length) && !(prev.colores && prev.colores.length)
  const wantT = firstArrival ? recvT : new Set([...prevTSel, ...recvT])
  const wantC = firstArrival ? recvC : new Set([...prevCSel, ...recvC])

  const tallas = baseTallas.map(t => ({
    ...t,
    nombre: t.nombre,
    seleccionado: wantT.has(String(t.nombre)),
  }))
  for (const nombre of wantT) {
    if (!tallas.some(t => String(t.nombre) === String(nombre))) {
      tallas.push({ nombre, seleccionado: true })
    }
  }

  const colores = baseColores.map(c => ({
    ...c,
    nombre: c.nombre,
    hex: c.hex || '#000000',
    seleccionado: wantC.has(String(c.nombre)),
  }))
  for (const nombre of wantC) {
    if (!colores.some(c => String(c.nombre) === String(nombre))) {
      colores.push({ nombre, hex: '#000000', seleccionado: true })
    }
  }

  return {
    ...prevAll,
    [tiendaId]: { tallas, colores },
  }
}

export const resolveTallasColoresTienda = (producto, tiendaId, stockRows = []) => {
  if (!producto) return { tallas: [], colores: [] }
  const cfg = producto.variantesConfigPorTienda?.[tiendaId]
  if (cfg && (cfg.tallas?.length || cfg.colores?.length)) {
    return {
      tallas: cfg.tallas || producto.tallas || [],
      colores: cfg.colores || producto.colores || [],
    }
  }

  const rows = (stockRows || []).filter(s => (parseFloat(s.cantidad) || 0) > 0)
  const tSet = new Set(rows.map(s => s.talla).filter(Boolean).map(String))
  const cSet = new Set(rows.map(s => s.color).filter(Boolean).map(String))
  if (tSet.size || cSet.size) {
    const tallas = (producto.tallas || []).map(t => {
      const nombre = typeof t === 'string' ? t : (t.nombre || String(t))
      const base = typeof t === 'string' ? { nombre } : { ...t, nombre }
      return { ...base, seleccionado: tSet.has(String(nombre)) }
    })
    for (const nombre of tSet) {
      if (!tallas.some(t => String(t.nombre) === String(nombre))) {
        tallas.push({ nombre, seleccionado: true })
      }
    }
    const colores = (producto.colores || []).map(c => {
      const nombre = typeof c === 'string' ? c : (c.nombre || c.color || String(c))
      const base = typeof c === 'string' ? { nombre, hex: '#000000' } : { ...c, nombre }
      return { ...base, seleccionado: cSet.has(String(nombre)) }
    })
    for (const nombre of cSet) {
      if (!colores.some(c => String(c.nombre) === String(nombre))) {
        colores.push({ nombre, hex: '#000000', seleccionado: true })
      }
    }
    return { tallas, colores }
  }

  return {
    tallas: producto.tallas || [],
    colores: producto.colores || [],
  }
}

/**
 * Snapshot liviano del producto para recrearlo en la tienda destino si no existe.
 */
export const buildProductoSnapshot = (producto) => {
  if (!producto || typeof producto !== 'object') return null
  const {
    id, companyId, createdAt, updatedAt, stock, stockActual, cantidad,
    ...rest
  } = producto
  return {
    ...rest,
    nombre: producto.nombre || '',
    codigoInterno: producto.codigoInterno || producto.codigo || '',
    precio: producto.precio ?? producto.precioVenta ?? 0,
    precioVenta: producto.precioVenta ?? producto.precio ?? 0,
    costo: producto.costo ?? 0,
    categoria: producto.categoria || '',
    marca: producto.marca || '',
    unidad: producto.unidad || '',
    descripcion: producto.descripcion || '',
    presentaciones: producto.presentaciones || [],
    tallas: producto.tallas || [],
    colores: producto.colores || [],
    imagenes: producto.imagenes || [],
    variantesStock: [],
    stockMinimo: producto.stockMinimo ?? 0,
    estado: producto.estado || 'Activo',
    origenProductoId: id || producto.origenProductoId || null,
  }
}

/**
 * Guardar una transferencia entre almacenes.
 * IMPORTANTE: no mueve stock. Solo deja la operación PENDIENTE
 * para que la tienda de recepción acepte.
 */
export const saveTransferencia = async (transferencia, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...transferenciaData } = transferencia

    const lineas = Array.isArray(transferenciaData.lineas) && transferenciaData.lineas.length > 0
      ? transferenciaData.lineas.map(l => ({
          cantidad: parseFloat(l.cantidad) || 0,
          talla: l.talla || null,
          color: l.color || null,
          presentacion: l.presentacion || null,
          medida: l.medida || null,
          variantId: l.variantId || buildStockVariantId(
            transferenciaData.productoId,
            l.talla,
            l.color,
            l.presentacion
          )
        })).filter(l => l.cantidad > 0)
      : null

    const cantidadTotal = lineas
      ? lineas.reduce((s, l) => s + l.cantidad, 0)
      : (parseFloat(transferenciaData.cantidad) || 0)

    if (cantidadTotal <= 0) {
      throw new Error('La cantidad a transferir debe ser mayor a 0')
    }
    
    const transferenciasRef = collection(db, 'transferencias_almacenes')
    const docRef = await addDoc(transferenciasRef, {
      ...transferenciaData,
      cantidad: cantidadTotal,
      ...(lineas ? { lineas } : {}),
      companyId: companyIdToUse,
      fecha: transferenciaData.fecha || new Date().toISOString().split('T')[0],
      // ENVIO: empresa/tienda envía; recepción debe aceptar. No descuenta stock aún.
      tipo: transferenciaData.tipo || 'ENVIO',
      estado: transferenciaData.estado || 'PENDIENTE',
      fechas: {
        solicitud: serverTimestamp(),
        aprobacion: null,
        despacho: serverTimestamp(),
        recepcion: null
      },
      usuarios: {
        creadoPor: transferenciaData.creadoPor || 'Usuario',
        aceptadoPor: null,
        despachadoPor: transferenciaData.creadoPor || 'Usuario',
        recibidoPor: null
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })

    // Notificación a la tienda de recepción
    const detalleLineas = lineas && lineas.length
      ? lineas.map(l => {
          const lab = [l.talla, l.color, l.presentacion].filter(Boolean).join(' / ')
          return `${lab || 'variante'}×${l.cantidad}`
        }).join(', ')
      : ''
    await saveTransferNotification({
      transferenciaId: docRef.id,
      almacenOrigen: transferenciaData.almacenOrigen,
      almacenDestino: transferenciaData.almacenDestino,
      productoId: transferenciaData.productoId || null,
      productoNombre: transferenciaData.productoNombre || '',
      cantidad: cantidadTotal,
      mensaje: detalleLineas
        ? `Transferencia entrante: ${detalleLineas} (total ${cantidadTotal}). Acepta para recibir solo esas variantes.`
        : `Transferencia entrante de ${cantidadTotal} unidad(es). Acepta para recibir el stock.`,
      tipo: 'ENVIO',
      leida: false,
    }, companyIdToUse)
    
    return { id: docRef.id, ...transferenciaData, cantidad: cantidadTotal, lineas }
  } catch (error) {
    console.error('Error al guardar transferencia:', error)
    throw error
  }
}

export const updateTransferenciaEstado = async (transferenciaId, nuevoEstado, usuario, companyId = null) => {
  try {
     const ref = doc(db, 'transferencias_almacenes', transferenciaId)
     const updateData = {
        estado: nuevoEstado,
        updatedAt: serverTimestamp()
     }

     if (nuevoEstado === 'APROBADA') {
        updateData['fechas.aprobacion'] = serverTimestamp()
        updateData['usuarios.aceptadoPor'] = usuario
     } else if (nuevoEstado === 'DESPACHADA') {
        updateData['fechas.despacho'] = serverTimestamp()
        updateData['usuarios.despachadoPor'] = usuario
     } else if (nuevoEstado === 'RECIBIDA' || nuevoEstado === 'COMPLETADA') {
        updateData.estado = 'COMPLETADA'
        updateData['fechas.recepcion'] = serverTimestamp()
        updateData['usuarios.recibidoPor'] = usuario
     } else if (nuevoEstado === 'RECHAZADA') {
        updateData['fechas.rechazo'] = serverTimestamp()
        updateData['usuarios.rechazadoPor'] = usuario
     }

     await updateDoc(ref, updateData)
     return true
  } catch (e) {
     console.error('Error updating transfer state:', e)
     throw e
  }
}

/**
 * Acepta una transferencia pendiente:
 * 1) Valida stock en tienda de salida
 * 2) Descuenta origen
 * 3) Crea producto en destino si no existe (foto, precios, presentaciones, etc.)
 * 4) Suma solo la cantidad exacta enviada (y por variante)
 * 5) Marca COMPLETADA + kardex
 */
export const aceptarTransferencia = async (transferencia, opts = {}) => {
  const {
    companyId = null,
    usuario = 'Usuario',
    nombreAlmacenOrigen = '',
    nombreAlmacenDestino = '',
  } = opts

  const companyIdToUse = companyId || getCurrentCompanyId()
  if (!transferencia?.id) throw new Error('Transferencia inválida')
  if (transferencia.estado && !['PENDIENTE', 'Pendiente', 'En Tránsito'].includes(transferencia.estado)) {
    throw new Error(`La transferencia ya no está pendiente (estado: ${transferencia.estado})`)
  }

  const origenId = transferencia.almacenOrigen
  const destinoId = transferencia.almacenDestino
  if (!origenId || !destinoId) throw new Error('Origen y destino son obligatorios')

  // Resolver líneas de transferencia
  let lineas = Array.isArray(transferencia.lineas) && transferencia.lineas.length > 0
    ? transferencia.lineas
    : [{
        cantidad: parseFloat(transferencia.cantidad) || 0,
        talla: transferencia.talla || null,
        color: transferencia.color || null,
        presentacion: transferencia.presentacion || null,
        medida: transferencia.medida || null,
        variantId: transferencia.variantId || null,
      }]

  lineas = lineas
    .map(l => ({
      ...l,
      cantidad: parseFloat(l.cantidad) || 0,
      variantId: l.variantId || buildStockVariantId(
        transferencia.productoId,
        l.talla,
        l.color,
        l.presentacion
      )
    }))
    .filter(l => l.cantidad > 0)

  if (!lineas.length) throw new Error('No hay cantidades a transferir')

  // Cargar producto origen
  let productoOrigen = null
  if (transferencia.productoId) {
    try {
      const prodRef = getProductDoc(transferencia.productoId, companyIdToUse)
      const prodSnap = await getDoc(prodRef)
      if (prodSnap.exists()) {
        productoOrigen = { id: prodSnap.id, ...prodSnap.data() }
      }
    } catch (e) {
      console.warn('No se pudo leer producto origen:', e)
    }
  }

  if (!productoOrigen && transferencia.productoSnapshot) {
    productoOrigen = {
      id: transferencia.productoId,
      ...transferencia.productoSnapshot,
    }
  }

  if (!productoOrigen) {
    throw new Error('Producto de origen no encontrado')
  }

  // Validar stock disponible en origen (stock_almacen; si no hay, variantesStock del producto)
  const stockOrigen = await getStockAlmacen(origenId, companyIdToUse)
  const qtyVariantesStock = (linea) => {
    const vs = Array.isArray(productoOrigen.variantesStock) ? productoOrigen.variantesStock : []
    if (!vs.length) return 0
    if (!linea.talla && !linea.color && !linea.presentacion) {
      return vs.reduce((sum, v) => sum + (parseFloat(v.cantidad) || 0), 0)
    }
    return vs
      .filter(v =>
        (!linea.talla || v.talla === linea.talla || String(v.talla || '') === String(linea.talla || '')) &&
        (!linea.color || v.color === linea.color || String(v.color || '') === String(linea.color || '')) &&
        (!linea.presentacion || v.presentacion === linea.presentacion)
      )
      .reduce((sum, v) => sum + (parseFloat(v.cantidad) || 0), 0)
  }
  for (const linea of lineas) {
    const regs = stockOrigen.filter(s => s.productoId === transferencia.productoId)
    let disponible = 0
    if (linea.variantId && linea.variantId !== 'UNICO') {
      disponible = regs
        .filter(s => (s.variantId || 'UNICO') === linea.variantId)
        .reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
      // Fallback: match por talla/color si no hay variantId en registros viejos
      if (disponible === 0 && (linea.talla || linea.color || linea.presentacion)) {
        disponible = regs
          .filter(s =>
            (!linea.talla || s.talla === linea.talla) &&
            (!linea.color || s.color === linea.color) &&
            (!linea.presentacion || s.presentacion === linea.presentacion)
          )
          .reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
      }
    } else {
      disponible = regs.reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
    }
    if (disponible === 0) disponible = qtyVariantesStock(linea)
    if (disponible < linea.cantidad) {
      const etiqueta = [linea.talla, linea.color, linea.presentacion].filter(Boolean).join(' / ') || 'stock total'
      throw new Error(`Stock insuficiente en origen (${etiqueta}). Disponible: ${disponible}, requerido: ${linea.cantidad}`)
    }
    // Si el stock real solo está en variantesStock, sembramos stock_almacen antes del descuento
    const enAlmacen = regs
      .filter(s => {
        if (linea.variantId && linea.variantId !== 'UNICO') {
          return (s.variantId || 'UNICO') === linea.variantId ||
            ((!linea.talla || s.talla === linea.talla) && (!linea.color || s.color === linea.color))
        }
        return true
      })
      .reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
    if (enAlmacen < linea.cantidad) {
      const vsQty = qtyVariantesStock(linea)
      if (vsQty >= linea.cantidad && enAlmacen === 0) {
        await updateStockAlmacen(
          transferencia.productoId,
          origenId,
          linea.variantId,
          vsQty,
          companyIdToUse,
          { talla: linea.talla || null, color: linea.color || null, presentacion: linea.presentacion || null }
        )
      }
    }
  }

  // DESTINO: siempre producto COPIA (ID visual …C), nunca el mismo doc que origen
  const stockDestino = await getStockAlmacen(destinoId, companyIdToUse)
  let destProductoId = null

  try {
    const todos = await getProductos(companyIdToUse)
    const copiaExistente = (todos || []).find(p =>
      p &&
      p.esCopia &&
      String(p.origenProductoId) === String(transferencia.productoId) &&
      (
        String(p.tiendaId || p.almacen || '') === String(destinoId) ||
        stockDestino.some(s => String(s.productoId) === String(p.id) && (parseFloat(s.cantidad) || 0) > 0)
      )
    )
    if (copiaExistente) destProductoId = copiaExistente.id
  } catch (e) {
    console.warn('No se pudo buscar copia existente en destino:', e)
  }

  if (!destProductoId) {
    const baseNum = String(
      productoOrigen.numeroProducto ??
      productoOrigen.idVisual ??
      ''
    ).replace(/C+$/i, '')
    const idVisual = baseNum ? `${baseNum}C` : 'C'
    const snapshot = buildProductoSnapshot(productoOrigen) || {}
    const creado = await saveProducto({
      ...snapshot,
      nombre: productoOrigen.nombre || snapshot.nombre || 'Producto',
      esCopia: true,
      origenProductoId: transferencia.productoId,
      idVisual,
      tiendaId: destinoId,
      almacen: destinoId,
      stock: 0,
      stockActual: 0,
      transferidoDesde: origenId,
      vendidos: 0,
      // Solo variantes recibidas activas en esta tienda
      variantesConfigPorTienda: buildVariantesConfigPorTienda(
        { ...productoOrigen, variantesConfigPorTienda: {} },
        destinoId,
        lineas
      ),
    }, companyIdToUse)
    destProductoId = creado.id
  }

  const refId = transferencia.id
  const fechaHoy = new Date().toISOString().split('T')[0]

  // Aplicar movimiento por cada línea
  for (const linea of lineas) {
    const meta = {
      talla: linea.talla || null,
      color: linea.color || null,
      presentacion: linea.presentacion || null,
      medida: linea.medida || null,
    }
    const varianteDesc = [linea.talla, linea.color, linea.presentacion, linea.medida].filter(Boolean).join(' / ')

    // Descuento en origen
    await updateStockAlmacen(
      transferencia.productoId,
      origenId,
      linea.variantId,
      -linea.cantidad,
      companyIdToUse,
      meta
    )
    await saveMovimientoKardex({
      productoId: transferencia.productoId,
      almacenId: origenId,
      tipo: 'Transferencia',
      cantidad: -linea.cantidad,
      motivo: `Despacho transferencia a ${nombreAlmacenDestino || destinoId}${varianteDesc ? ` (${varianteDesc})` : ''}`,
      referencia: refId,
      fecha: fechaHoy,
      ...(meta.talla ? { talla: meta.talla } : {}),
      ...(meta.color ? { color: meta.color } : {}),
      ...(meta.presentacion ? { presentacion: meta.presentacion } : {}),
      ...(meta.medida ? { medida: meta.medida } : {}),
    }, companyIdToUse)

    // Ingreso en destino (solo la cantidad exacta enviada)
    const destVariantId = destProductoId === transferencia.productoId
      ? linea.variantId
      : buildStockVariantId(destProductoId, linea.talla, linea.color, linea.presentacion)

    await updateStockAlmacen(
      destProductoId,
      destinoId,
      destVariantId,
      linea.cantidad,
      companyIdToUse,
      meta
    )
    await saveMovimientoKardex({
      productoId: destProductoId,
      almacenId: destinoId,
      tipo: 'Transferencia',
      cantidad: linea.cantidad,
      motivo: `Recepción transferencia desde ${nombreAlmacenOrigen || origenId}${varianteDesc ? ` (${varianteDesc})` : ''}`,
      referencia: refId,
      fecha: fechaHoy,
      ...(meta.talla ? { talla: meta.talla } : {}),
      ...(meta.color ? { color: meta.color } : {}),
      ...(meta.presentacion ? { presentacion: meta.presentacion } : {}),
      ...(meta.medida ? { medida: meta.medida } : {}),
    }, companyIdToUse)
  }

  // Mantener variantesStock del catálogo alineado con lo transferido (origen)
  try {
    if (Array.isArray(productoOrigen.variantesStock) && productoOrigen.variantesStock.length) {
      const nextVs = productoOrigen.variantesStock.map(v => {
        const hit = lineas.find(l =>
          (!l.talla || v.talla === l.talla) &&
          (!l.color || v.color === l.color) &&
          (!l.presentacion || v.presentacion === l.presentacion)
        )
        if (!hit) return v
        return { ...v, cantidad: Math.max(0, (parseFloat(v.cantidad) || 0) - (parseFloat(hit.cantidad) || 0)) }
      })
      const prodRef = getProductDoc(transferencia.productoId, companyIdToUse)
      await updateDoc(prodRef, { variantesStock: nextVs, updatedAt: serverTimestamp() })
    }
  } catch (e) {
    console.warn('No se pudo actualizar variantesStock tras transferencia:', e)
  }

  // Config tallas/colores de la tienda DESTINO = solo variantes recibidas (no pisa origen)
  try {
    const prodRefDest = getProductDoc(destProductoId || transferencia.productoId, companyIdToUse)
    const snapDest = await getDoc(prodRefDest)
    const prodDest = snapDest.exists()
      ? { id: snapDest.id, ...snapDest.data() }
      : productoOrigen
    const nextCfg = buildVariantesConfigPorTienda(prodDest, destinoId, lineas)
    await updateDoc(prodRefDest, {
      variantesConfigPorTienda: nextCfg,
      updatedAt: serverTimestamp(),
    })
  } catch (e) {
    console.warn('No se pudo actualizar variantesConfigPorTienda en destino:', e)
  }

  await updateTransferenciaEstado(transferencia.id, 'COMPLETADA', usuario, companyIdToUse)

  // Marcar notificaciones de esta transferencia como leídas
  try {
    const notificationsRef = collection(db, 'transfer_notifications')
    const qNotif = query(
      notificationsRef,
      where('companyId', '==', companyIdToUse),
      where('transferenciaId', '==', transferencia.id)
    )
    const snapNotif = await getDocs(qNotif)
    await Promise.all(snapNotif.docs.map(d => updateDoc(d.ref, { leida: true, updatedAt: serverTimestamp() })))
  } catch (e) {
    console.warn('No se pudieron marcar notificaciones de transferencia:', e)
  }

  return {
    ok: true,
    destProductoId,
    productoCreado: destProductoId !== transferencia.productoId,
  }
}

/**
 * Rechaza una transferencia pendiente (no mueve stock).
 */
export const rechazarTransferencia = async (transferenciaId, usuario = 'Usuario', companyId = null) => {
  await updateTransferenciaEstado(transferenciaId, 'RECHAZADA', usuario, companyId)
  return true
}

export const deleteTransferencia = async (transferenciaId) => {
  try {
    const docRef = doc(db, 'transferencias_almacenes', transferenciaId)
    await deleteDoc(docRef)
    return true
  } catch (error) {
    console.error('Error al eliminar transferencia:', error)
    throw error
  }
}

// ========== NOTIFICACIONES DE TRANSFERENCIA ==========

export const saveTransferNotification = async (notificationData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const notificationsRef = collection(db, 'transfer_notifications')
    const docRef = await addDoc(notificationsRef, {
      ...notificationData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp()
    })
    return { id: docRef.id, ...notificationData }
  } catch (error) {
    console.error('Error al guardar notificacion de transferencia:', error)
    throw error
  }
}

export const getTransferNotifications = async (almacenId = null, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const notificationsRef = collection(db, 'transfer_notifications')
    
    // query solo las no leídas
    let q
    if (almacenId && almacenId !== 'all') {
      q = query(notificationsRef, where('companyId', '==', companyIdToUse), where('leida', '==', false), where('almacenDestino', '==', almacenId))
    } else {
      q = query(notificationsRef, where('companyId', '==', companyIdToUse), where('leida', '==', false))
    }
    
    const snap = await getDocs(q)
    return snap.docs.map(doc => ({id: doc.id, ...doc.data()}))
  } catch (error) {
    console.error('Error al obtener notificaciones:', error)
    return []
  }
}

export const markNotificationAsRead = async (notificationId) => {
  try {
    const ref = doc(db, 'transfer_notifications', notificationId)
    await updateDoc(ref, { leida: true, updatedAt: serverTimestamp() })
    return true
  } catch (e) {
    console.error(e)
    throw e
  }
}

// ========== FUNCIONES PARA PRODUCCIÓN ==========

/**
 * Obtener órdenes de producción filtradas por companyId
 */
export const getOrdenesProduccion = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ordenesRef = collection(db, 'ordenes_produccion')
    
    try {
      const q = query(
        ordenesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fechaInicio', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const ordenes = []
      querySnapshot.forEach((doc) => {
        ordenes.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return ordenes
    } catch (error) {
      const q = query(ordenesRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const ordenes = []
      querySnapshot.forEach((doc) => {
        ordenes.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return ordenes.sort((a, b) => {
        const dateA = new Date(a.fechaInicio || 0)
        const dateB = new Date(b.fechaInicio || 0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener órdenes de producción:', error)
    throw error
  }
}

/**
 * Guardar una orden de producción
 */
export const saveOrdenProduccion = async (orden, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...ordenData } = orden
    
    const ordenesRef = collection(db, 'ordenes_produccion')
    const docRef = await addDoc(ordenesRef, {
      ...ordenData,
      companyId: companyIdToUse,
      estado: ordenData.estado || 'Pendiente',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...ordenData }
  } catch (error) {
    console.error('Error al guardar orden de producción:', error)
    throw error
  }
}

/**
 * Actualizar una orden de producción
 */
export const updateOrdenProduccion = async (ordenId, ordenData, companyId = null) => {
  try {
    const ordenRef = doc(db, 'ordenes_produccion', ordenId)
    
    await updateDoc(ordenRef, {
      ...ordenData,
      updatedAt: serverTimestamp()
    })
    
    return { id: ordenId, ...ordenData }
  } catch (error) {
    console.error('Error al actualizar orden de producción:', error)
    throw error
  }
}

/**
 * Eliminar una orden de producción
 */
export const deleteOrdenProduccion = async (ordenId) => {
  try {
    const ordenRef = doc(db, 'ordenes_produccion', ordenId)
    await deleteDoc(ordenRef)
    return true
  } catch (error) {
    console.error('Error al eliminar orden de producción:', error)
    throw error
  }
}

/**
 * Obtener BOMs (Listas de Materiales) filtradas por companyId
 */
export const getBOMs = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const bomsRef = collection(db, 'boms')
    
    try {
      const q = query(
        bomsRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const boms = []
      querySnapshot.forEach((doc) => {
        boms.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return boms
    } catch (error) {
      const q = query(bomsRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const boms = []
      querySnapshot.forEach((doc) => {
        boms.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return boms.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0)
        const dateB = b.createdAt?.toDate?.() || new Date(0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener BOMs:', error)
    throw error
  }
}

/**
 * Guardar un BOM
 */
export const saveBOM = async (bom, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...bomData } = bom
    
    const bomsRef = collection(db, 'boms')
    const docRef = await addDoc(bomsRef, {
      ...bomData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...bomData }
  } catch (error) {
    console.error('Error al guardar BOM:', error)
    throw error
  }
}

/**
 * Actualizar un BOM
 */
export const updateBOM = async (bomId, bomData, companyId = null) => {
  try {
    const bomRef = doc(db, 'boms', bomId)
    
    await updateDoc(bomRef, {
      ...bomData,
      updatedAt: serverTimestamp()
    })
    
    return { id: bomId, ...bomData }
  } catch (error) {
    console.error('Error al actualizar BOM:', error)
    throw error
  }
}

/**
 * Eliminar un BOM
 */
export const deleteBOM = async (bomId) => {
  try {
    const bomRef = doc(db, 'boms', bomId)
    await deleteDoc(bomRef)
    return true
  } catch (error) {
    console.error('Error al eliminar BOM:', error)
    throw error
  }
}

/**
 * Materias primas de fabricación: companies/{companyId}/materiasPrimas
 */
export const getMateriasPrimas = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'materiasPrimas')
    let snap
    try {
      snap = await getDocs(query(ref, orderBy('nombre', 'asc')))
    } catch {
      snap = await getDocs(ref)
    }
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  } catch (error) {
    console.error('Error al obtener materias primas:', error)
    return []
  }
}

export const saveMateriaPrima = async (materia, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'materiasPrimas')
    const docRef = await addDoc(ref, {
      ...materia,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    return { id: docRef.id, ...materia }
  } catch (error) {
    console.error('Error al guardar materia prima:', error)
    throw error
  }
}

/**
 * Obtener rutas de producción filtradas por companyId
 */
export const getRutasProduccion = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const rutasRef = collection(db, 'rutas_produccion')
    
    try {
      const q = query(
        rutasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const rutas = []
      querySnapshot.forEach((doc) => {
        rutas.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return rutas
    } catch (error) {
      const q = query(rutasRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const rutas = []
      querySnapshot.forEach((doc) => {
        rutas.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return rutas.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0)
        const dateB = b.createdAt?.toDate?.() || new Date(0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener rutas de producción:', error)
    throw error
  }
}

/**
 * Guardar una ruta de producción
 */
export const saveRutaProduccion = async (ruta, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...rutaData } = ruta
    
    const rutasRef = collection(db, 'rutas_produccion')
    const docRef = await addDoc(rutasRef, {
      ...rutaData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...rutaData }
  } catch (error) {
    console.error('Error al guardar ruta de producción:', error)
    throw error
  }
}

/**
 * Actualizar una ruta de producción
 */
export const updateRutaProduccion = async (rutaId, rutaData, companyId = null) => {
  try {
    const rutaRef = doc(db, 'rutas_produccion', rutaId)
    
    await updateDoc(rutaRef, {
      ...rutaData,
      updatedAt: serverTimestamp()
    })
    
    return { id: rutaId, ...rutaData }
  } catch (error) {
    console.error('Error al actualizar ruta de producción:', error)
    throw error
  }
}

/**
 * Eliminar una ruta de producción
 */
export const deleteRutaProduccion = async (rutaId) => {
  try {
    const rutaRef = doc(db, 'rutas_produccion', rutaId)
    await deleteDoc(rutaRef)
    return true
  } catch (error) {
    console.error('Error al eliminar ruta de producción:', error)
    throw error
  }
}

/**
 * Obtener registros de costeo filtrados por companyId
 */
export const getCosteos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const costeosRef = collection(db, 'costeos')
    
    try {
      const q = query(
        costeosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const costeos = []
      querySnapshot.forEach((doc) => {
        costeos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return costeos
    } catch (error) {
      const q = query(costeosRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const costeos = []
      querySnapshot.forEach((doc) => {
        costeos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return costeos.sort((a, b) => {
        const dateA = new Date(a.fecha || 0)
        const dateB = new Date(b.fecha || 0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener costeos:', error)
    throw error
  }
}

/**
 * Guardar un costeo
 */
export const saveCosteo = async (costeo, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...costeoData } = costeo
    
    const costeosRef = collection(db, 'costeos')
    const docRef = await addDoc(costeosRef, {
      ...costeoData,
      companyId: companyIdToUse,
      fecha: costeoData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...costeoData }
  } catch (error) {
    console.error('Error al guardar costeo:', error)
    throw error
  }
}

/**
 * Obtener registros de control de calidad filtrados por companyId
 */
export const getControlCalidad = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const calidadRef = collection(db, 'control_calidad')
    
    try {
      const q = query(
        calidadRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const registros = []
      querySnapshot.forEach((doc) => {
        registros.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return registros
    } catch (error) {
      const q = query(calidadRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const registros = []
      querySnapshot.forEach((doc) => {
        registros.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return registros.sort((a, b) => {
        const dateA = new Date(a.fecha || 0)
        const dateB = new Date(b.fecha || 0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener control de calidad:', error)
    throw error
  }
}

/**
 * Guardar un registro de control de calidad
 */
export const saveControlCalidad = async (registro, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...registroData } = registro
    
    const calidadRef = collection(db, 'control_calidad')
    const docRef = await addDoc(calidadRef, {
      ...registroData,
      companyId: companyIdToUse,
      fecha: registroData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...registroData }
  } catch (error) {
    console.error('Error al guardar control de calidad:', error)
    throw error
  }
}

/**
 * Actualizar un registro de control de calidad
 */
export const updateControlCalidad = async (registroId, registroData, companyId = null) => {
  try {
    const registroRef = doc(db, 'control_calidad', registroId)
    
    await updateDoc(registroRef, {
      ...registroData,
      updatedAt: serverTimestamp()
    })
    
    return { id: registroId, ...registroData }
  } catch (error) {
    console.error('Error al actualizar control de calidad:', error)
    throw error
  }
}

/**
 * Eliminar un registro de control de calidad
 */
export const deleteControlCalidad = async (registroId) => {
  try {
    const registroRef = doc(db, 'control_calidad', registroId)
    await deleteDoc(registroRef)
    return true
  } catch (error) {
    console.error('Error al eliminar control de calidad:', error)
    throw error
  }
}

// ========== FUNCIONES PARA RECURSOS HUMANOS ==========

/**
 * Obtener personal/empleados filtrados por companyId
 */
export const getPersonal = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const personalRef = collection(db, 'personal')
    
    try {
      const q = query(
        personalRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const personal = []
      querySnapshot.forEach((doc) => {
        personal.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return personal
    } catch (error) {
      const q = query(personalRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const personal = []
      querySnapshot.forEach((doc) => {
        personal.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return personal.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0)
        const dateB = b.createdAt?.toDate?.() || new Date(0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener personal:', error)
    throw error
  }
}

/**
 * Guardar un empleado
 */
export const savePersonal = async (empleado, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...empleadoData } = empleado
    
    const personalRef = collection(db, 'personal')
    const docRef = await addDoc(personalRef, {
      ...empleadoData,
      companyId: companyIdToUse,
      estado: empleadoData.estado || 'Activo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...empleadoData }
  } catch (error) {
    console.error('Error al guardar empleado:', error)
    throw error
  }
}

/**
 * Actualizar un empleado
 */
export const updatePersonal = async (empleadoId, empleadoData, companyId = null) => {
  try {
    const empleadoRef = doc(db, 'personal', empleadoId)
    
    await updateDoc(empleadoRef, {
      ...empleadoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: empleadoId, ...empleadoData }
  } catch (error) {
    console.error('Error al actualizar empleado:', error)
    throw error
  }
}

/**
 * Eliminar un empleado
 */
export const deletePersonal = async (empleadoId) => {
  try {
    const empleadoRef = doc(db, 'personal', empleadoId)
    await deleteDoc(empleadoRef)
    return true
  } catch (error) {
    console.error('Error al eliminar empleado:', error)
    throw error
  }
}

/**
 * Obtener asistencias filtradas por companyId
 */
export const getAsistencias = async (companyId = null, fechaDesde = null, fechaHasta = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const asistenciasRef = collection(db, 'asistencias')
    
    try {
      const q = query(
        asistenciasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const asistencias = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        if (!fechaDesde || (data.fecha >= fechaDesde && (!fechaHasta || data.fecha <= fechaHasta))) {
          asistencias.push({
            id: doc.id,
            ...data
          })
        }
      })
      
      return asistencias
    } catch (error) {
      const q = query(asistenciasRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const asistencias = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        if (!fechaDesde || (data.fecha >= fechaDesde && (!fechaHasta || data.fecha <= fechaHasta))) {
          asistencias.push({
            id: doc.id,
            ...data
          })
        }
      })
      
      return asistencias.sort((a, b) => {
        const dateA = new Date(a.fecha || 0)
        const dateB = new Date(b.fecha || 0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener asistencias:', error)
    throw error
  }
}

/**
 * Guardar una asistencia
 */
export const saveAsistencia = async (asistencia, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...asistenciaData } = asistencia
    
    const asistenciasRef = collection(db, 'asistencias')
    const docRef = await addDoc(asistenciasRef, {
      ...asistenciaData,
      companyId: companyIdToUse,
      fecha: asistenciaData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...asistenciaData }
  } catch (error) {
    console.error('Error al guardar asistencia:', error)
    throw error
  }
}

/**
 * Actualizar una asistencia
 */
export const updateAsistencia = async (asistenciaId, asistenciaData, companyId = null) => {
  try {
    const asistenciaRef = doc(db, 'asistencias', asistenciaId)
    
    await updateDoc(asistenciaRef, {
      ...asistenciaData,
      updatedAt: serverTimestamp()
    })
    
    return { id: asistenciaId, ...asistenciaData }
  } catch (error) {
    console.error('Error al actualizar asistencia:', error)
    throw error
  }
}

/**
 * Obtener nóminas filtradas por companyId
 */
export const getNominas = async (companyId = null, periodo = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const nominasRef = collection(db, 'nominas')
    
    try {
      const q = query(
        nominasRef,
        where('companyId', '==', companyIdToUse),
        orderBy('periodo', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const nominas = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        if (!periodo || data.periodo === periodo) {
          nominas.push({
            id: doc.id,
            ...data
          })
        }
      })
      
      return nominas
    } catch (error) {
      const q = query(nominasRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const nominas = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        if (!periodo || data.periodo === periodo) {
          nominas.push({
            id: doc.id,
            ...data
          })
        }
      })
      
      return nominas.sort((a, b) => {
        return (b.periodo || '').localeCompare(a.periodo || '')
      })
    }
  } catch (error) {
    console.error('Error al obtener nóminas:', error)
    throw error
  }
}

/**
 * Guardar una nómina
 */
export const saveNomina = async (nomina, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...nominaData } = nomina
    
    const nominasRef = collection(db, 'nominas')
    const docRef = await addDoc(nominasRef, {
      ...nominaData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...nominaData }
  } catch (error) {
    console.error('Error al guardar nómina:', error)
    throw error
  }
}

/**
 * Actualizar una nómina
 */
export const updateNomina = async (nominaId, nominaData, companyId = null) => {
  try {
    const nominaRef = doc(db, 'nominas', nominaId)
    
    await updateDoc(nominaRef, {
      ...nominaData,
      updatedAt: serverTimestamp()
    })
    
    return { id: nominaId, ...nominaData }
  } catch (error) {
    console.error('Error al actualizar nómina:', error)
    throw error
  }
}

/**
 * Obtener registros de talento humano filtrados por companyId
 */
export const getTalentoHumano = async (companyId = null, tipo = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const talentoRef = collection(db, 'talento_humano')
    
    try {
      const q = query(
        talentoRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const registros = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        if (!tipo || data.tipo === tipo) {
          registros.push({
            id: doc.id,
            ...data
          })
        }
      })
      
      return registros
    } catch (error) {
      const q = query(talentoRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const registros = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        if (!tipo || data.tipo === tipo) {
          registros.push({
            id: doc.id,
            ...data
          })
        }
      })
      
      return registros.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0)
        const dateB = b.createdAt?.toDate?.() || new Date(0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener talento humano:', error)
    throw error
  }
}

/**
 * Guardar un registro de talento humano
 */
export const saveTalentoHumano = async (registro, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...registroData } = registro
    
    const talentoRef = collection(db, 'talento_humano')
    const docRef = await addDoc(talentoRef, {
      ...registroData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...registroData }
  } catch (error) {
    console.error('Error al guardar talento humano:', error)
    throw error
  }
}

/**
 * Actualizar un registro de talento humano
 */
export const updateTalentoHumano = async (registroId, registroData, companyId = null) => {
  try {
    const registroRef = doc(db, 'talento_humano', registroId)
    
    await updateDoc(registroRef, {
      ...registroData,
      updatedAt: serverTimestamp()
    })
    
    return { id: registroId, ...registroData }
  } catch (error) {
    console.error('Error al actualizar talento humano:', error)
    throw error
  }
}

/**
 * Eliminar un registro de talento humano
 */
export const deleteTalentoHumano = async (registroId) => {
  try {
    const registroRef = doc(db, 'talento_humano', registroId)
    await deleteDoc(registroRef)
    return true
  } catch (error) {
    console.error('Error al eliminar talento humano:', error)
    throw error
  }
}

// ========== FUNCIONES PARA PROYECTOS ==========

/**
 * Obtener proyectos filtrados por companyId
 */
export const getProyectos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const proyectosRef = collection(db, 'proyectos')
    
    try {
      const q = query(
        proyectosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fechaInicio', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const proyectos = []
      querySnapshot.forEach((doc) => {
        proyectos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return proyectos
    } catch (error) {
      const q = query(proyectosRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const proyectos = []
      querySnapshot.forEach((doc) => {
        proyectos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return proyectos.sort((a, b) => {
        const dateA = new Date(a.fechaInicio || 0)
        const dateB = new Date(b.fechaInicio || 0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener proyectos:', error)
    throw error
  }
}

/**
 * Guardar un proyecto
 */
export const saveProyecto = async (proyecto, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...proyectoData } = proyecto
    
    const proyectosRef = collection(db, 'proyectos')
    const docRef = await addDoc(proyectosRef, {
      ...proyectoData,
      companyId: companyIdToUse,
      estado: proyectoData.estado || 'En Planificación',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...proyectoData }
  } catch (error) {
    console.error('Error al guardar proyecto:', error)
    throw error
  }
}

/**
 * Actualizar un proyecto
 */
export const updateProyecto = async (proyectoId, proyectoData, companyId = null) => {
  try {
    const proyectoRef = doc(db, 'proyectos', proyectoId)
    
    await updateDoc(proyectoRef, {
      ...proyectoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: proyectoId, ...proyectoData }
  } catch (error) {
    console.error('Error al actualizar proyecto:', error)
    throw error
  }
}

/**
 * Eliminar un proyecto
 */
export const deleteProyecto = async (proyectoId) => {
  try {
    const proyectoRef = doc(db, 'proyectos', proyectoId)
    await deleteDoc(proyectoRef)
    return true
  } catch (error) {
    console.error('Error al eliminar proyecto:', error)
    throw error
  }
}

/**
 * Obtener tareas filtradas por companyId y proyectoId (opcional)
 */
export const getTareas = async (companyId = null, proyectoId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const tareasRef = collection(db, 'tareas')
    
    let q
    if (proyectoId) {
      try {
        q = query(
          tareasRef,
          where('companyId', '==', companyIdToUse),
          where('proyectoId', '==', proyectoId),
          orderBy('fechaCreacion', 'desc')
        )
      } catch (error) {
        q = query(
          tareasRef,
          where('companyId', '==', companyIdToUse),
          where('proyectoId', '==', proyectoId)
        )
      }
    } else {
      try {
        q = query(
          tareasRef,
          where('companyId', '==', companyIdToUse),
          orderBy('fechaCreacion', 'desc')
        )
      } catch (error) {
        q = query(tareasRef, where('companyId', '==', companyIdToUse))
      }
    }
    
    const querySnapshot = await getDocs(q)
    const tareas = []
    
    querySnapshot.forEach((doc) => {
      tareas.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return tareas
  } catch (error) {
    console.error('Error al obtener tareas:', error)
    throw error
  }
}

/**
 * Guardar una tarea
 */
export const saveTarea = async (tarea, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...tareaData } = tarea
    
    const tareasRef = collection(db, 'tareas')
    const docRef = await addDoc(tareasRef, {
      ...tareaData,
      companyId: companyIdToUse,
      estado: tareaData.estado || 'Pendiente',
      fechaCreacion: tareaData.fechaCreacion || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...tareaData }
  } catch (error) {
    console.error('Error al guardar tarea:', error)
    throw error
  }
}

/**
 * Actualizar una tarea
 */
export const updateTarea = async (tareaId, tareaData, companyId = null) => {
  try {
    const tareaRef = doc(db, 'tareas', tareaId)
    
    await updateDoc(tareaRef, {
      ...tareaData,
      updatedAt: serverTimestamp()
    })
    
    return { id: tareaId, ...tareaData }
  } catch (error) {
    console.error('Error al actualizar tarea:', error)
    throw error
  }
}

/**
 * Eliminar una tarea
 */
export const deleteTarea = async (tareaId) => {
  try {
    const tareaRef = doc(db, 'tareas', tareaId)
    await deleteDoc(tareaRef)
    return true
  } catch (error) {
    console.error('Error al eliminar tarea:', error)
    throw error
  }
}

/**
 * Obtener asignaciones de recursos filtradas por companyId y proyectoId (opcional)
 */
export const getAsignacionesRecursos = async (companyId = null, proyectoId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const asignacionesRef = collection(db, 'asignaciones_recursos')
    
    let q
    if (proyectoId) {
      try {
        q = query(
          asignacionesRef,
          where('companyId', '==', companyIdToUse),
          where('proyectoId', '==', proyectoId)
        )
      } catch (error) {
        q = query(
          asignacionesRef,
          where('companyId', '==', companyIdToUse),
          where('proyectoId', '==', proyectoId)
        )
      }
    } else {
      q = query(asignacionesRef, where('companyId', '==', companyIdToUse))
    }
    
    const querySnapshot = await getDocs(q)
    const asignaciones = []
    
    querySnapshot.forEach((doc) => {
      asignaciones.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return asignaciones
  } catch (error) {
    console.error('Error al obtener asignaciones de recursos:', error)
    throw error
  }
}

/**
 * Guardar una asignación de recurso
 */
export const saveAsignacionRecurso = async (asignacion, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...asignacionData } = asignacion
    
    const asignacionesRef = collection(db, 'asignaciones_recursos')
    const docRef = await addDoc(asignacionesRef, {
      ...asignacionData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...asignacionData }
  } catch (error) {
    console.error('Error al guardar asignación de recurso:', error)
    throw error
  }
}

/**
 * Actualizar una asignación de recurso
 */
export const updateAsignacionRecurso = async (asignacionId, asignacionData, companyId = null) => {
  try {
    const asignacionRef = doc(db, 'asignaciones_recursos', asignacionId)
    
    await updateDoc(asignacionRef, {
      ...asignacionData,
      updatedAt: serverTimestamp()
    })
    
    return { id: asignacionId, ...asignacionData }
  } catch (error) {
    console.error('Error al actualizar asignación de recurso:', error)
    throw error
  }
}

/**
 * Eliminar una asignación de recurso
 */
export const deleteAsignacionRecurso = async (asignacionId) => {
  try {
    const asignacionRef = doc(db, 'asignaciones_recursos', asignacionId)
    await deleteDoc(asignacionRef)
    return true
  } catch (error) {
    console.error('Error al eliminar asignación de recurso:', error)
    throw error
  }
}

/**
 * Obtener costos de proyectos filtrados por companyId y proyectoId (opcional)
 */
export const getCostosProyecto = async (companyId = null, proyectoId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const costosRef = collection(db, 'costos_proyecto')
    
    let q
    if (proyectoId) {
      q = query(
        costosRef,
        where('companyId', '==', companyIdToUse),
        where('proyectoId', '==', proyectoId)
      )
    } else {
      q = query(costosRef, where('companyId', '==', companyIdToUse))
    }
    
    const querySnapshot = await getDocs(q)
    const costos = []
    
    querySnapshot.forEach((doc) => {
      costos.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return costos
  } catch (error) {
    console.error('Error al obtener costos de proyecto:', error)
    throw error
  }
}

/**
 * Guardar un costo de proyecto
 */
export const saveCostoProyecto = async (costo, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...costoData } = costo
    
    const costosRef = collection(db, 'costos_proyecto')
    const docRef = await addDoc(costosRef, {
      ...costoData,
      companyId: companyIdToUse,
      fecha: costoData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...costoData }
  } catch (error) {
    console.error('Error al guardar costo de proyecto:', error)
    throw error
  }
}

/**
 * Actualizar un costo de proyecto
 */
export const updateCostoProyecto = async (costoId, costoData, companyId = null) => {
  try {
    const costoRef = doc(db, 'costos_proyecto', costoId)
    
    await updateDoc(costoRef, {
      ...costoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: costoId, ...costoData }
  } catch (error) {
    console.error('Error al actualizar costo de proyecto:', error)
    throw error
  }
}

/**
 * Eliminar un costo de proyecto
 */
export const deleteCostoProyecto = async (costoId) => {
  try {
    const costoRef = doc(db, 'costos_proyecto', costoId)
    await deleteDoc(costoRef)
    return true
  } catch (error) {
    console.error('Error al eliminar costo de proyecto:', error)
    throw error
  }
}

// ========== FUNCIONES PARA OPORTUNIDADES ==========

/**
 * Obtener todas las oportunidades desde Firebase filtradas por companyId
 */
export const getOportunidades = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const oportunidadesRef = collection(db, 'oportunidades')
    
    let querySnapshot
    try {
      const q = query(
        oportunidadesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      // Si falla el orderBy, intentar solo con el filtro de companyId
      try {
        const q = query(oportunidadesRef, where('companyId', '==', companyIdToUse))
        querySnapshot = await getDocs(q)
      } catch (filterError) {
        // Si también falla el filtro, obtener todos y filtrar en memoria
        console.warn('No se pudo filtrar por companyId en la query, filtrando en memoria:', filterError)
        const allSnapshot = await getDocs(oportunidadesRef)
        const oportunidades = []
        allSnapshot.forEach((doc) => {
          const data = doc.data()
          if (data.companyId === companyIdToUse) {
            oportunidades.push({
              id: doc.id,
              ...data
            })
          }
        })
        return oportunidades
      }
    }
    
    const oportunidades = []
    querySnapshot.forEach((doc) => {
      oportunidades.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return oportunidades
  } catch (error) {
    console.error('Error al obtener oportunidades:', error)
    throw error
  }
}

/**
 * Guardar una nueva oportunidad en Firebase
 */
export const saveOportunidad = async (oportunidad, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...oportunidadData } = oportunidad
    
    const oportunidadesRef = collection(db, 'oportunidades')
    const docRef = await addDoc(oportunidadesRef, {
      ...oportunidadData,
      companyId: companyIdToUse,
      estado: oportunidadData.estado || 'Lead Nuevo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...oportunidadData }
  } catch (error) {
    console.error('Error al guardar oportunidad:', error)
    throw error
  }
}

/**
 * Actualizar una oportunidad existente en Firebase
 */
export const updateOportunidad = async (oportunidadId, oportunidadData, companyId = null) => {
  try {
    const oportunidadRef = doc(db, 'oportunidades', oportunidadId)
    
    await updateDoc(oportunidadRef, {
      ...oportunidadData,
      updatedAt: serverTimestamp()
    })
    
    return { id: oportunidadId, ...oportunidadData }
  } catch (error) {
    console.error('Error al actualizar oportunidad:', error)
    throw error
  }
}

/**
 * Eliminar una oportunidad de Firebase
 */
export const deleteOportunidad = async (oportunidadId) => {
  try {
    const oportunidadRef = doc(db, 'oportunidades', oportunidadId)
    await deleteDoc(oportunidadRef)
    return true
  } catch (error) {
    console.error('Error al eliminar oportunidad:', error)
    throw error
  }
}

// ========== FUNCIONES PARA LEADS ==========

/**
 * Obtener todos los leads desde Firebase filtrados por companyId
 */
export const getLeads = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const leadsRef = collection(db, 'leads')
    
    let querySnapshot
    try {
      const q = query(
        leadsRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      // Si falla el orderBy, intentar solo con el filtro de companyId
      try {
        const q = query(leadsRef, where('companyId', '==', companyIdToUse))
        querySnapshot = await getDocs(q)
      } catch (filterError) {
        // Si también falla el filtro, obtener todos y filtrar en memoria
        console.warn('No se pudo filtrar por companyId en la query, filtrando en memoria:', filterError)
        const allSnapshot = await getDocs(leadsRef)
        const leads = []
        allSnapshot.forEach((doc) => {
          const data = doc.data()
          if (data.companyId === companyIdToUse) {
            leads.push({
              id: doc.id,
              ...data
            })
          }
        })
        return leads
      }
    }
    
    const leads = []
    querySnapshot.forEach((doc) => {
      leads.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return leads
  } catch (error) {
    console.error('Error al obtener leads:', error)
    throw error
  }
}

/**
 * Guardar un nuevo lead en Firebase
 */
export const saveLead = async (lead, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...leadData } = lead
    
    const leadsRef = collection(db, 'leads')
    const docRef = await addDoc(leadsRef, {
      ...leadData,
      companyId: companyIdToUse,
      estado: leadData.estado || 'Nuevo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...leadData }
  } catch (error) {
    console.error('Error al guardar lead:', error)
    throw error
  }
}

/**
 * Actualizar un lead existente en Firebase
 */
export const updateLead = async (leadId, leadData, companyId = null) => {
  try {
    const leadRef = doc(db, 'leads', leadId)
    
    await updateDoc(leadRef, {
      ...leadData,
      updatedAt: serverTimestamp()
    })
    
    return { id: leadId, ...leadData }
  } catch (error) {
    console.error('Error al actualizar lead:', error)
    throw error
  }
}

/**
 * Eliminar un lead de Firebase
 */
export const deleteLead = async (leadId) => {
  try {
    const leadRef = doc(db, 'leads', leadId)
    await deleteDoc(leadRef)
    return true
  } catch (error) {
    console.error('Error al eliminar lead:', error)
    throw error
  }
}

// ========== FUNCIONES PARA ACTIVIDADES ==========

/**
 * Obtener todas las actividades desde Firebase filtradas por companyId
 */
export const getActividades = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const actividadesRef = collection(db, 'actividades')
    
    let querySnapshot
    try {
      const q = query(
        actividadesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      // Si falla el orderBy, intentar solo con el filtro de companyId
      try {
        const q = query(actividadesRef, where('companyId', '==', companyIdToUse))
        querySnapshot = await getDocs(q)
      } catch (filterError) {
        // Si también falla el filtro, obtener todos y filtrar en memoria
        console.warn('No se pudo filtrar por companyId en la query, filtrando en memoria:', filterError)
        const allSnapshot = await getDocs(actividadesRef)
        const actividades = []
        allSnapshot.forEach((doc) => {
          const data = doc.data()
          if (data.companyId === companyIdToUse) {
            actividades.push({
              id: doc.id,
              ...data
            })
          }
        })
        return actividades
      }
    }
    
    const actividades = []
    querySnapshot.forEach((doc) => {
      const data = doc.data()
      actividades.push({
        id: doc.id,
        ...data,
        fecha: data.fecha || (data.createdAt?.toDate ? data.createdAt.toDate().toISOString().split('T')[0] : new Date().toISOString().split('T')[0])
      })
    })
    
    return actividades
  } catch (error) {
    console.error('Error al obtener actividades:', error)
    throw error
  }
}

/**
 * Guardar una nueva actividad en Firebase
 */
export const saveActividad = async (actividad, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...actividadData } = actividad
    
    const actividadesRef = collection(db, 'actividades')
    const docRef = await addDoc(actividadesRef, {
      ...actividadData,
      companyId: companyIdToUse,
      estado: actividadData.estado || 'pendiente',
      fecha: actividadData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...actividadData }
  } catch (error) {
    console.error('Error al guardar actividad:', error)
    throw error
  }
}

/**
 * Actualizar una actividad existente en Firebase
 */
export const updateActividad = async (actividadId, actividadData, companyId = null) => {
  try {
    const actividadRef = doc(db, 'actividades', actividadId)
    
    await updateDoc(actividadRef, {
      ...actividadData,
      updatedAt: serverTimestamp()
    })
    
    return { id: actividadId, ...actividadData }
  } catch (error) {
    console.error('Error al actualizar actividad:', error)
    throw error
  }
}

/**
 * Eliminar una actividad de Firebase
 */
export const deleteActividad = async (actividadId) => {
  try {
    const actividadRef = doc(db, 'actividades', actividadId)
    await deleteDoc(actividadRef)
    return true
  } catch (error) {
    console.error('Error al eliminar actividad:', error)
    throw error
  }
}

// ========== FUNCIONES PARA CONTACTOS ==========

/**
 * Obtener todos los contactos desde Firebase filtrados por companyId
 */
export const getContactos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const contactosRef = collection(db, 'contactos')
    
    let querySnapshot
    try {
      const q = query(
        contactosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      // Si falla el orderBy, intentar solo con el filtro de companyId
      try {
        const q = query(contactosRef, where('companyId', '==', companyIdToUse))
        querySnapshot = await getDocs(q)
      } catch (filterError) {
        // Si también falla el filtro, obtener todos y filtrar en memoria
        console.warn('No se pudo filtrar por companyId en la query, filtrando en memoria:', filterError)
        const allSnapshot = await getDocs(contactosRef)
        const contactos = []
        allSnapshot.forEach((doc) => {
          const data = doc.data()
          if (data.companyId === companyIdToUse) {
            contactos.push({
              id: doc.id,
              ...data
            })
          }
        })
        return contactos
      }
    }
    
    const contactos = []
    querySnapshot.forEach((doc) => {
      contactos.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return contactos
  } catch (error) {
    console.error('Error al obtener contactos:', error)
    throw error
  }
}

/**
 * Guardar un nuevo contacto en Firebase
 */
export const saveContacto = async (contacto, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...contactoData } = contacto
    
    const contactosRef = collection(db, 'contactos')
    const docRef = await addDoc(contactosRef, {
      ...contactoData,
      companyId: companyIdToUse,
      estado: contactoData.estado || 'Tibio',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...contactoData }
  } catch (error) {
    console.error('Error al guardar contacto:', error)
    throw error
  }
}

/**
 * Actualizar un contacto existente en Firebase
 */
export const updateContacto = async (contactoId, contactoData, companyId = null) => {
  try {
    const contactoRef = doc(db, 'contactos', contactoId)
    
    await updateDoc(contactoRef, {
      ...contactoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: contactoId, ...contactoData }
  } catch (error) {
    console.error('Error al actualizar contacto:', error)
    throw error
  }
}

/**
 * Eliminar un contacto de Firebase
 */
export const deleteContacto = async (contactoId) => {
  try {
    const contactoRef = doc(db, 'contactos', contactoId)
    await deleteDoc(contactoRef)
    return true
  } catch (error) {
    console.error('Error al eliminar contacto:', error)
    throw error
  }
}

// ========== FUNCIONES PARA PROVEEDORES (Completar CRUD) ==========

/**
 * Actualizar un proveedor existente
 */
export const updateProveedor = async (proveedorId, proveedorData, companyId = null) => {
  try {
    const proveedorRef = doc(db, 'proveedores', proveedorId)
    
    await updateDoc(proveedorRef, {
      ...proveedorData,
      updatedAt: serverTimestamp()
    })
    
    return { id: proveedorId, ...proveedorData }
  } catch (error) {
    console.error('Error al actualizar proveedor:', error)
    throw error
  }
}

/**
 * Eliminar un proveedor
 */
export const deleteProveedor = async (proveedorId) => {
  try {
    const proveedorRef = doc(db, 'proveedores', proveedorId)
    await deleteDoc(proveedorRef)
    return true
  } catch (error) {
    console.error('Error al eliminar proveedor:', error)
    throw error
  }
}

// ========== FUNCIONES PARA COURRIERS ==========

/**
 * Obtener courriers filtrados por companyId
 */
export const getCourriers = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const courriersRef = collection(db, 'courriers')
    
    try {
      const q = query(
        courriersRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const courriers = []
      querySnapshot.forEach((doc) => {
        courriers.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return courriers
    } catch (error) {
      // Si falla el orderBy, intentar solo con el filtro
      const q = query(courriersRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const courriers = []
      querySnapshot.forEach((doc) => {
        courriers.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return courriers.sort((a, b) => {
        const dateA = a.createdAt?.toDate?.() || new Date(0)
        const dateB = b.createdAt?.toDate?.() || new Date(0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener courriers:', error)
    throw error
  }
}

/**
 * Guardar un courrier
 */
export const saveCourrier = async (courrier, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...courrierData } = courrier
    
    const courriersRef = collection(db, 'courriers')
    const docRef = await addDoc(courriersRef, {
      ...courrierData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...courrierData }
  } catch (error) {
    console.error('Error al guardar courrier:', error)
    throw error
  }
}

/**
 * Actualizar un courrier
 */
export const updateCourrier = async (courrierId, courrierData, companyId = null) => {
  try {
    const courrierRef = doc(db, 'courriers', courrierId)
    
    await updateDoc(courrierRef, {
      ...courrierData,
      updatedAt: serverTimestamp()
    })
    
    return { id: courrierId, ...courrierData }
  } catch (error) {
    console.error('Error al actualizar courrier:', error)
    throw error
  }
}

/**
 * Eliminar un courrier
 */
export const deleteCourrier = async (courrierId) => {
  try {
    const courrierRef = doc(db, 'courriers', courrierId)
    await deleteDoc(courrierRef)
    return true
  } catch (error) {
    console.error('Error al eliminar courrier:', error)
    throw error
  }
}

// ========== FUNCIONES PARA GESTIÓN DOCUMENTAL ==========

/**
 * Obtener documentos filtrados por companyId
 */
export const getDocumentos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const documentosRef = collection(db, 'documentos')
    
    try {
      const q = query(
        documentosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fechaCreacion', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const documentos = []
      querySnapshot.forEach((doc) => {
        documentos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return documentos
    } catch (error) {
      const q = query(documentosRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const documentos = []
      querySnapshot.forEach((doc) => {
        documentos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return documentos.sort((a, b) => {
        const dateA = a.fechaCreacion?.toDate?.() || new Date(a.createdAt || 0)
        const dateB = b.fechaCreacion?.toDate?.() || new Date(b.createdAt || 0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener documentos:', error)
    throw error
  }
}

/**
 * Guardar un documento
 */
export const saveDocumento = async (documento, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...documentoData } = documento
    
    const documentosRef = collection(db, 'documentos')
    const docRef = await addDoc(documentosRef, {
      ...documentoData,
      companyId: companyIdToUse,
      versionActual: documentoData.versionActual || '1.0',
      estado: documentoData.estado || 'Borrador',
      fechaCreacion: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...documentoData }
  } catch (error) {
    console.error('Error al guardar documento:', error)
    throw error
  }
}

/**
 * Actualizar un documento
 */
export const updateDocumento = async (documentoId, documentoData, companyId = null) => {
  try {
    const documentoRef = doc(db, 'documentos', documentoId)
    
    await updateDoc(documentoRef, {
      ...documentoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: documentoId, ...documentoData }
  } catch (error) {
    console.error('Error al actualizar documento:', error)
    throw error
  }
}

/**
 * Eliminar un documento
 */
export const deleteDocumento = async (documentoId) => {
  try {
    const documentoRef = doc(db, 'documentos', documentoId)
    await deleteDoc(documentoRef)
    return true
  } catch (error) {
    console.error('Error al eliminar documento:', error)
    throw error
  }
}

/**
 * Obtener versiones de un documento
 */
export const getVersionesDocumento = async (documentoId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const versionesRef = collection(db, 'documentos', documentoId, 'versiones')
    
    try {
      const q = query(
        versionesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('numeroVersion', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const versiones = []
      querySnapshot.forEach((doc) => {
        versiones.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return versiones
    } catch (error) {
      const q = query(versionesRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const versiones = []
      querySnapshot.forEach((doc) => {
        versiones.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return versiones.sort((a, b) => parseFloat(b.numeroVersion || 0) - parseFloat(a.numeroVersion || 0))
    }
  } catch (error) {
    console.error('Error al obtener versiones:', error)
    throw error
  }
}

/**
 * Crear una nueva versión de un documento
 */
export const crearVersionDocumento = async (documentoId, versionData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const versionesRef = collection(db, 'documentos', documentoId, 'versiones')
    
    const usuarioActual = localStorage.getItem('cubic_usuario') || 'Admin Usuario'
    
    const docRef = await addDoc(versionesRef, {
      ...versionData,
      companyId: companyIdToUse,
      creadoPor: usuarioActual,
      fechaCreacion: serverTimestamp(),
      createdAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...versionData }
  } catch (error) {
    console.error('Error al crear versión:', error)
    throw error
  }
}

/**
 * Obtener flujos de aprobación filtrados por companyId
 */
export const getFlujosAprobacion = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const flujosRef = collection(db, 'flujos_aprobacion')
    
    try {
      const q = query(
        flujosRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      const querySnapshot = await getDocs(q)
      
      const flujos = []
      querySnapshot.forEach((doc) => {
        flujos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return flujos
    } catch (error) {
      const q = query(flujosRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const flujos = []
      querySnapshot.forEach((doc) => {
        flujos.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return flujos
    }
  } catch (error) {
    console.error('Error al obtener flujos de aprobación:', error)
    throw error
  }
}

/**
 * Guardar un flujo de aprobación
 */
export const saveFlujoAprobacion = async (flujo, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...flujoData } = flujo
    
    const flujosRef = collection(db, 'flujos_aprobacion')
    const docRef = await addDoc(flujosRef, {
      ...flujoData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...flujoData }
  } catch (error) {
    console.error('Error al guardar flujo de aprobación:', error)
    throw error
  }
}

/**
 * Actualizar un flujo de aprobación
 */
export const updateFlujoAprobacion = async (flujoId, flujoData, companyId = null) => {
  try {
    const flujoRef = doc(db, 'flujos_aprobacion', flujoId)
    
    await updateDoc(flujoRef, {
      ...flujoData,
      updatedAt: serverTimestamp()
    })
    
    return { id: flujoId, ...flujoData }
  } catch (error) {
    console.error('Error al actualizar flujo de aprobación:', error)
    throw error
  }
}

/**
 * Eliminar un flujo de aprobación
 */
export const deleteFlujoAprobacion = async (flujoId) => {
  try {
    const flujoRef = doc(db, 'flujos_aprobacion', flujoId)
    await deleteDoc(flujoRef)
    return true
  } catch (error) {
    console.error('Error al eliminar flujo de aprobación:', error)
    throw error
  }
}

/**
 * Obtener aprobaciones de un documento
 */
export const getAprobacionesDocumento = async (documentoId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const aprobacionesRef = collection(db, 'documentos', documentoId, 'aprobaciones')
    
    const q = query(aprobacionesRef, where('companyId', '==', companyIdToUse))
    const querySnapshot = await getDocs(q)
    
    const aprobaciones = []
    querySnapshot.forEach((doc) => {
      aprobaciones.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return aprobaciones.sort((a, b) => {
      const fechaA = a.fechaAprobacion?.toDate?.() || new Date(a.createdAt || 0)
      const fechaB = b.fechaAprobacion?.toDate?.() || new Date(b.createdAt || 0)
      return fechaB - fechaA
    })
  } catch (error) {
    console.error('Error al obtener aprobaciones:', error)
    throw error
  }
}

/**
 * Crear/Actualizar aprobación de un documento
 */
export const saveAprobacionDocumento = async (documentoId, aprobacionData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const aprobacionesRef = collection(db, 'documentos', documentoId, 'aprobaciones')
    
    const usuarioActual = localStorage.getItem('cubic_usuario') || 'Admin Usuario'
    
    const docRef = await addDoc(aprobacionesRef, {
      ...aprobacionData,
      companyId: companyIdToUse,
      aprobadoPor: usuarioActual,
      fechaAprobacion: serverTimestamp(),
      createdAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...aprobacionData }
  } catch (error) {
    console.error('Error al guardar aprobación:', error)
    throw error
  }
}

// ========== FUNCIONES PARA ADMINISTRACIÓN Y SEGURIDAD ==========

/**
 * Obtener roles y permisos
 */
export const getRoles = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const rolesRef = collection(db, 'roles')
    
    try {
      const q = query(
        rolesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('nombre', 'asc')
      )
      const querySnapshot = await getDocs(q)
      
      const roles = []
      querySnapshot.forEach((doc) => {
        roles.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return roles
    } catch (error) {
      const q = query(rolesRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const roles = []
      querySnapshot.forEach((doc) => {
        roles.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return roles.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''))
    }
  } catch (error) {
    console.error('Error al obtener roles:', error)
    throw error
  }
}

/**
 * Guardar un rol
 */
export const saveRol = async (rol, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...rolData } = rol
    
    const rolesRef = collection(db, 'roles')
    const docRef = await addDoc(rolesRef, {
      ...rolData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...rolData }
  } catch (error) {
    console.error('Error al guardar rol:', error)
    throw error
  }
}

/**
 * Actualizar un rol
 */
export const updateRol = async (rolId, rolData, companyId = null) => {
  try {
    const rolRef = doc(db, 'roles', rolId)
    
    await updateDoc(rolRef, {
      ...rolData,
      updatedAt: serverTimestamp()
    })
    
    return { id: rolId, ...rolData }
  } catch (error) {
    console.error('Error al actualizar rol:', error)
    throw error
  }
}

/**
 * Eliminar un rol
 */
export const deleteRol = async (rolId) => {
  try {
    const rolRef = doc(db, 'roles', rolId)
    await deleteDoc(rolRef)
    return true
  } catch (error) {
    console.error('Error al eliminar rol:', error)
    throw error
  }
}

/**
 * Obtener registros de auditoría
 */
export const getAuditoria = async (companyId = null, fechaDesde = null, fechaHasta = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const auditoriaRef = collection(db, 'auditoria')
    
    let q
    try {
      if (fechaDesde && fechaHasta) {
        q = query(
          auditoriaRef,
          where('companyId', '==', companyIdToUse),
          where('fecha', '>=', fechaDesde),
          where('fecha', '<=', fechaHasta),
          orderBy('fecha', 'desc')
        )
      } else {
        q = query(
          auditoriaRef,
          where('companyId', '==', companyIdToUse),
          orderBy('fecha', 'desc')
        )
      }
      const querySnapshot = await getDocs(q)
      
      const registros = []
      querySnapshot.forEach((doc) => {
        registros.push({
          id: doc.id,
          ...doc.data()
        })
      })
      
      return registros
    } catch (error) {
      q = query(auditoriaRef, where('companyId', '==', companyIdToUse))
      const querySnapshot = await getDocs(q)
      
      const registros = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        if (!fechaDesde || (data.fecha >= fechaDesde && (!fechaHasta || data.fecha <= fechaHasta))) {
          registros.push({
            id: doc.id,
            ...data
          })
        }
      })
      
      return registros.sort((a, b) => {
        const dateA = new Date(a.fecha || a.createdAt?.toDate?.() || 0)
        const dateB = new Date(b.fecha || b.createdAt?.toDate?.() || 0)
        return dateB - dateA
      })
    }
  } catch (error) {
    console.error('Error al obtener auditoría:', error)
    throw error
  }
}

/**
 * Guardar registro de auditoría
 */
export const saveAuditoria = async (registro, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const usuarioActual = localStorage.getItem('cubic_usuario') || 'Admin Usuario'
    
    const auditoriaRef = collection(db, 'auditoria')
    await addDoc(auditoriaRef, {
      ...registro,
      companyId: companyIdToUse,
      usuario: usuarioActual,
      fecha: registro.fecha || new Date().toISOString(),
      createdAt: serverTimestamp()
    })
    
    return true
  } catch (error) {
    console.error('Error al guardar auditoría:', error)
    throw error
  }
}

/**
 * Obtener parámetros generales
 */
export const getParametros = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const parametrosRef = collection(db, 'parametros')
    
    const q = query(
      parametrosRef,
      where('companyId', '==', companyIdToUse)
    )
    const querySnapshot = await getDocs(q)
    
    if (querySnapshot.empty) {
      return {}
    }
    
    const parametros = {}
    querySnapshot.forEach((doc) => {
      parametros[doc.id] = {
        id: doc.id,
        ...doc.data()
      }
    })
    
    return parametros
  } catch (error) {
    console.error('Error al obtener parámetros:', error)
    throw error
  }
}

/**
 * Guardar parámetro
 */
export const saveParametro = async (parametro, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, clave, valor, descripcion } = parametro
    
    const parametrosRef = collection(db, 'parametros')
    
    // Buscar si ya existe un parámetro con esta clave
    const q = query(
      parametrosRef,
      where('companyId', '==', companyIdToUse),
      where('clave', '==', clave)
    )
    const querySnapshot = await getDocs(q)
    
    if (!querySnapshot.empty) {
      // Actualizar existente
      const docRef = querySnapshot.docs[0].ref
      await updateDoc(docRef, {
        valor,
        descripcion,
        updatedAt: serverTimestamp()
      })
      return { id: docRef.id, clave, valor, descripcion }
    } else {
      // Crear nuevo
      const docRef = await addDoc(parametrosRef, {
        clave,
        valor,
        descripcion,
        companyId: companyIdToUse,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
      return { id: docRef.id, clave, valor, descripcion }
    }
  } catch (error) {
    console.error('Error al guardar parámetro:', error)
    throw error
  }
}

/**
 * Obtener integraciones
 */
export const getIntegraciones = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const integracionesRef = collection(db, 'integraciones')
    
    const q = query(
      integracionesRef,
      where('companyId', '==', companyIdToUse)
    )
    const querySnapshot = await getDocs(q)
    
    const integraciones = []
    querySnapshot.forEach((doc) => {
      integraciones.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return integraciones
  } catch (error) {
    console.error('Error al obtener integraciones:', error)
    throw error
  }
}

/**
 * Guardar integración
 */
export const saveIntegracion = async (integracion, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...integracionData } = integracion
    
    const integracionesRef = collection(db, 'integraciones')
    
    if (id) {
      // Actualizar existente
      const integracionRef = doc(db, 'integraciones', id)
      await updateDoc(integracionRef, {
        ...integracionData,
        updatedAt: serverTimestamp()
      })
      return { id, ...integracionData }
    } else {
      // Crear nuevo
      const docRef = await addDoc(integracionesRef, {
        ...integracionData,
        companyId: companyIdToUse,
        activa: integracionData.activa || false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
      return { id: docRef.id, ...integracionData }
    }
  } catch (error) {
    console.error('Error al guardar integración:', error)
    throw error
  }
}

/**
 * Actualizar estado de integración
 */
export const updateIntegracionEstado = async (integracionId, activa, companyId = null) => {
  try {
    const integracionRef = doc(db, 'integraciones', integracionId)
    
    await updateDoc(integracionRef, {
      activa,
      updatedAt: serverTimestamp()
    })
    
    return true
  } catch (error) {
    console.error('Error al actualizar estado de integración:', error)
    throw error
  }
}

// ========== FUNCIONES PARA SOLICITUDES DE COMPRA ==========

/**
 * Obtener todas las solicitudes de compra desde Firebase filtradas por companyId
 */
export const getSolicitudesCompra = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const solicitudesRef = collection(db, 'solicitudes_compra')
    
    let querySnapshot
    try {
      const q = query(
        solicitudesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('createdAt', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      const q = query(solicitudesRef, where('companyId', '==', companyIdToUse))
      querySnapshot = await getDocs(q)
    }
    
    const solicitudes = []
    querySnapshot.forEach((doc) => {
      solicitudes.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return solicitudes
  } catch (error) {
    console.error('Error al obtener solicitudes de compra:', error)
    throw error
  }
}

/**
 * Guardar una nueva solicitud de compra
 */
export const saveSolicitudCompra = async (solicitud, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...solicitudData } = solicitud
    
    const solicitudesRef = collection(db, 'solicitudes_compra')
    const docRef = await addDoc(solicitudesRef, {
      ...solicitudData,
      companyId: companyIdToUse,
      estado: solicitudData.estado || 'pendiente',
      fecha: solicitudData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...solicitudData }
  } catch (error) {
    console.error('Error al guardar solicitud de compra:', error)
    throw error
  }
}

/**
 * Actualizar una solicitud de compra existente
 */
export const updateSolicitudCompra = async (solicitudId, solicitudData, companyId = null) => {
  try {
    const solicitudRef = doc(db, 'solicitudes_compra', solicitudId)
    
    await updateDoc(solicitudRef, {
      ...solicitudData,
      updatedAt: serverTimestamp()
    })
    
    return { id: solicitudId, ...solicitudData }
  } catch (error) {
    console.error('Error al actualizar solicitud de compra:', error)
    throw error
  }
}

/**
 * Eliminar una solicitud de compra
 */
export const deleteSolicitudCompra = async (solicitudId) => {
  try {
    const solicitudRef = doc(db, 'solicitudes_compra', solicitudId)
    await deleteDoc(solicitudRef)
    return true
  } catch (error) {
    console.error('Error al eliminar solicitud de compra:', error)
    throw error
  }
}

// ========== FUNCIONES PARA ÓRDENES DE COMPRA ==========

/**
 * Obtener todas las órdenes de compra desde Firebase filtradas por companyId
 */
export const getOrdenesCompra = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ordenesRef = collection(db, 'ordenes_compra')
    
    let querySnapshot
    try {
      const q = query(
        ordenesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fecha', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      const q = query(ordenesRef, where('companyId', '==', companyIdToUse))
      querySnapshot = await getDocs(q)
    }
    
    const ordenes = []
    querySnapshot.forEach((doc) => {
      ordenes.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return ordenes
  } catch (error) {
    console.error('Error al obtener órdenes de compra:', error)
    throw error
  }
}

/**
 * Guardar una nueva orden de compra
 */
export const saveOrdenCompra = async (orden, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...ordenData } = orden
    
    const ordenesRef = collection(db, 'ordenes_compra')
    const docRef = await addDoc(ordenesRef, {
      ...ordenData,
      companyId: companyIdToUse,
      estado: ordenData.estado || 'pendiente',
      fecha: ordenData.fecha || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...ordenData }
  } catch (error) {
    console.error('Error al guardar orden de compra:', error)
    throw error
  }
}

/**
 * Actualizar una orden de compra existente
 */
export const updateOrdenCompra = async (ordenId, ordenData, companyId = null) => {
  try {
    const ordenRef = doc(db, 'ordenes_compra', ordenId)
    
    await updateDoc(ordenRef, {
      ...ordenData,
      updatedAt: serverTimestamp()
    })
    
    return { id: ordenId, ...ordenData }
  } catch (error) {
    console.error('Error al actualizar orden de compra:', error)
    throw error
  }
}

/**
 * Eliminar una orden de compra
 */
export const deleteOrdenCompra = async (ordenId) => {
  try {
    const ordenRef = doc(db, 'ordenes_compra', ordenId)
    await deleteDoc(ordenRef)
    return true
  } catch (error) {
    console.error('Error al eliminar orden de compra:', error)
    throw error
  }
}

// ========== FUNCIONES PARA RECEPCIÓN Y CONTROL ==========

/**
 * Obtener todas las recepciones desde Firebase filtradas por companyId
 */
export const getRecepciones = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const recepcionesRef = collection(db, 'recepciones')
    
    let querySnapshot
    try {
      const q = query(
        recepcionesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fechaRecepcion', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      const q = query(recepcionesRef, where('companyId', '==', companyIdToUse))
      querySnapshot = await getDocs(q)
    }
    
    const recepciones = []
    querySnapshot.forEach((doc) => {
      recepciones.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return recepciones
  } catch (error) {
    console.error('Error al obtener recepciones:', error)
    throw error
  }
}

/**
 * Guardar una nueva recepción
 */
export const saveRecepcion = async (recepcion, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...recepcionData } = recepcion
    
    const recepcionesRef = collection(db, 'recepciones')
    const docRef = await addDoc(recepcionesRef, {
      ...recepcionData,
      companyId: companyIdToUse,
      estado: recepcionData.estado || 'pendiente',
      fechaRecepcion: recepcionData.fechaRecepcion || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...recepcionData }
  } catch (error) {
    console.error('Error al guardar recepción:', error)
    throw error
  }
}

/**
 * Actualizar una recepción existente
 */
export const updateRecepcion = async (recepcionId, recepcionData, companyId = null) => {
  try {
    const recepcionRef = doc(db, 'recepciones', recepcionId)
    
    await updateDoc(recepcionRef, {
      ...recepcionData,
      updatedAt: serverTimestamp()
    })
    
    return { id: recepcionId, ...recepcionData }
  } catch (error) {
    console.error('Error al actualizar recepción:', error)
    throw error
  }
}

/**
 * Eliminar una recepción
 */
export const deleteRecepcion = async (recepcionId) => {
  try {
    const recepcionRef = doc(db, 'recepciones', recepcionId)
    await deleteDoc(recepcionRef)
    return true
  } catch (error) {
    console.error('Error al eliminar recepción:', error)
    throw error
  }
}

// ========== FUNCIONES PARA EVALUACIÓN DE PROVEEDORES ==========

/**
 * Obtener evaluaciones de proveedores desde Firebase
 */
export const getEvaluacionesProveedores = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const evaluacionesRef = collection(db, 'evaluaciones_proveedores')
    
    let querySnapshot
    try {
      const q = query(
        evaluacionesRef,
        where('companyId', '==', companyIdToUse),
        orderBy('fechaEvaluacion', 'desc')
      )
      querySnapshot = await getDocs(q)
    } catch (error) {
      const q = query(evaluacionesRef, where('companyId', '==', companyIdToUse))
      querySnapshot = await getDocs(q)
    }
    
    const evaluaciones = []
    querySnapshot.forEach((doc) => {
      evaluaciones.push({
        id: doc.id,
        ...doc.data()
      })
    })
    
    return evaluaciones
  } catch (error) {
    console.error('Error al obtener evaluaciones:', error)
    throw error
  }
}

/**
 * Guardar una nueva evaluación de proveedor
 */
export const saveEvaluacionProveedor = async (evaluacion, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const { id, ...evaluacionData } = evaluacion
    
    const evaluacionesRef = collection(db, 'evaluaciones_proveedores')
    const docRef = await addDoc(evaluacionesRef, {
      ...evaluacionData,
      companyId: companyIdToUse,
      fechaEvaluacion: evaluacionData.fechaEvaluacion || new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    
    return { id: docRef.id, ...evaluacionData }
  } catch (error) {
    console.error('Error al guardar evaluación:', error)
    throw error
  }
}

/**
 * Calcular estadísticas de evaluación de un proveedor basado en recepciones y órdenes
 */
export const calcularEstadisticasProveedor = async (proveedorId, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    
    // Obtener órdenes del proveedor
    const ordenes = await getOrdenesCompra(companyIdToUse)
    const ordenesProveedor = ordenes.filter(o => o.proveedorId === proveedorId)
    
    // Obtener recepciones relacionadas
    const recepciones = await getRecepciones(companyIdToUse)
    const recepcionesProveedor = recepciones.filter(r => 
      ordenesProveedor.some(o => o.id === r.ordenCompraId)
    )
    
    // Calcular métricas
    const totalOrdenes = ordenesProveedor.length
    const totalRecepciones = recepcionesProveedor.length
    const recepcionesCompletas = recepcionesProveedor.filter(r => r.estado === 'completa').length
    const recepcionesConIncidencias = recepcionesProveedor.filter(r => 
      r.incidencias && r.incidencias.length > 0
    ).length
    
    // Calcular puntualidad (comparar fecha recepción con fecha esperada)
    const recepcionesPuntuales = recepcionesProveedor.filter(r => {
      if (!r.fechaRecepcion || !r.fechaEsperada) return false
      const fechaRecepcion = new Date(r.fechaRecepcion)
      const fechaEsperada = new Date(r.fechaEsperada)
      return fechaRecepcion <= fechaEsperada
    }).length
    
    const puntualidad = totalRecepciones > 0 ? (recepcionesPuntuales / totalRecepciones) * 100 : 0
    
    // Calcular calidad (productos defectuosos)
    const totalProductosRecibidos = recepcionesProveedor.reduce((sum, r) => 
      sum + (parseInt(r.cantidadRecibida) || 0), 0
    )
    const totalProductosDefectuosos = recepcionesProveedor.reduce((sum, r) => 
      sum + (parseInt(r.cantidadRechazada) || 0), 0
    )
    const calidad = totalProductosRecibidos > 0 
      ? ((totalProductosRecibidos - totalProductosDefectuosos) / totalProductosRecibidos) * 100 
      : 100
    
    // Calcular calificación general (promedio ponderado)
    const calificacion = (puntualidad * 0.4 + calidad * 0.4 + (recepcionesCompletas / Math.max(totalRecepciones, 1)) * 100 * 0.2) / 100
    
    return {
      totalOrdenes,
      totalRecepciones,
      recepcionesCompletas,
      recepcionesConIncidencias,
      puntualidad: puntualidad.toFixed(1),
      calidad: calidad.toFixed(1),
      calificacion: (calificacion * 5).toFixed(1), // Escala de 0-5
      totalProductosRecibidos,
      totalProductosDefectuosos
    }
  } catch (error) {
    console.error('Error al calcular estadísticas del proveedor:', error)
    throw error
  }
}


// ========== CATEGORIAS ==========

export const getCategorias = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'categorias')
    let snapshot
    try {
      snapshot = await getDocs(query(ref, orderBy('nombre', 'asc')))
    } catch {
      snapshot = await getDocs(ref)
    }
    const items = []
    snapshot.forEach(d => items.push({ id: d.id, ...d.data() }))
    return items
  } catch (error) {
    console.error('Error al obtener categorías:', error)
    return []
  }
}

export const saveCategoria = async (data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'categorias')
    const docRef = await addDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return { id: docRef.id, ...data }
  } catch (error) {
    console.error('Error al guardar categoría:', error)
    throw error
  }
}

export const updateCategoria = async (id, data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = doc(db, 'companies', companyIdToUse, 'categorias', id)
    await updateDoc(ref, { ...data, updatedAt: serverTimestamp() })
    return { id, ...data }
  } catch (error) {
    console.error('Error al actualizar categoría:', error)
    throw error
  }
}

export const deleteCategoria = async (id, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = doc(db, 'companies', companyIdToUse, 'categorias', id)
    await deleteDoc(ref)
  } catch (error) {
    console.error('Error al eliminar categoría:', error)
    throw error
  }
}

// ========== TALLAS ==========

export const getTallas = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'tallas')
    let snapshot
    try {
      snapshot = await getDocs(query(ref, orderBy('nombre', 'asc')))
    } catch {
      snapshot = await getDocs(ref)
    }
    const items = []
    snapshot.forEach(d => items.push({ id: d.id, ...d.data() }))
    return items
  } catch (error) {
    console.error('Error al obtener tallas:', error)
    return []
  }
}

export const saveTalla = async (data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'tallas')
    const docRef = await addDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return { id: docRef.id, ...data }
  } catch (error) {
    console.error('Error al guardar talla:', error)
    throw error
  }
}

export const deleteTalla = async (id, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = doc(db, 'companies', companyIdToUse, 'tallas', id)
    await deleteDoc(ref)
  } catch (error) {
    console.error('Error al eliminar talla:', error)
    throw error
  }
}

// ========== COLORES ==========

export const getColores = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'colores')
    let snapshot
    try {
      snapshot = await getDocs(query(ref, orderBy('nombre', 'asc')))
    } catch {
      snapshot = await getDocs(ref)
    }
    const items = []
    snapshot.forEach(d => items.push({ id: d.id, ...d.data() }))
    return items
  } catch (error) {
    console.error('Error al obtener colores:', error)
    return []
  }
}

export const saveColor = async (data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'colores')
    const docRef = await addDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return { id: docRef.id, ...data }
  } catch (error) {
    console.error('Error al guardar color:', error)
    throw error
  }
}

export const deleteColor = async (id, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = doc(db, 'companies', companyIdToUse, 'colores', id)
    await deleteDoc(ref)
  } catch (error) {
    console.error('Error al eliminar color:', error)
    throw error
  }
}

// ========== MARCAS ==========

export const getMarcas = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'marcas')
    let snapshot
    try {
      snapshot = await getDocs(query(ref, orderBy('nombre', 'asc')))
    } catch {
      snapshot = await getDocs(ref)
    }
    const items = []
    snapshot.forEach(d => items.push({ id: d.id, ...d.data() }))
    return items
  } catch (error) {
    console.error('Error al obtener marcas:', error)
    return []
  }
}

export const saveMarca = async (data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'marcas')
    const docRef = await addDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return { id: docRef.id, ...data }
  } catch (error) {
    console.error('Error al guardar marca:', error)
    throw error
  }
}

export const updateMarca = async (id, data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = doc(db, 'companies', companyIdToUse, 'marcas', id)
    await updateDoc(ref, { ...data, updatedAt: serverTimestamp() })
    return { id, ...data }
  } catch (error) {
    console.error('Error al actualizar marca:', error)
    throw error
  }
}

export const deleteMarca = async (id, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = doc(db, 'companies', companyIdToUse, 'marcas', id)
    await deleteDoc(ref)
  } catch (error) {
    console.error('Error al eliminar marca:', error)
    throw error
  }
}

// ========== INVENTARIOS FÍSICOS ==========

export const getInventariosFisicos = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'inventariosFisicos')
    let snapshot
    try {
      snapshot = await getDocs(query(ref, orderBy('createdAt', 'desc')))
    } catch {
      snapshot = await getDocs(ref)
    }
    const items = []
    snapshot.forEach(d => items.push({ id: d.id, ...d.data() }))
    return items
  } catch (error) {
    console.error('Error al obtener inventarios físicos:', error)
    return []
  }
}

export const saveInventarioFisico = async (data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'inventariosFisicos')
    const docRef = await addDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return { id: docRef.id, ...data }
  } catch (error) {
    console.error('Error al guardar inventario físico:', error)
    throw error
  }
}

export const updateInventarioFisico = async (id, data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = doc(db, 'companies', companyIdToUse, 'inventariosFisicos', id)
    await updateDoc(ref, { ...data, updatedAt: serverTimestamp() })
    return { id, ...data }
  } catch (error) {
    console.error('Error al actualizar inventario físico:', error)
    throw error
  }
}

// ========== AJUSTES DE INVENTARIO ==========

export const getAjustesInventario = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'ajustesInventario')
    let snapshot
    try {
      snapshot = await getDocs(query(ref, orderBy('createdAt', 'desc')))
    } catch {
      snapshot = await getDocs(ref)
    }
    const items = []
    snapshot.forEach(d => items.push({ id: d.id, ...d.data() }))
    return items
  } catch (error) {
    console.error('Error al obtener ajustes de inventario:', error)
    return []
  }
}

export const saveAjusteInventario = async (data, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'companies', companyIdToUse, 'ajustesInventario')
    const docRef = await addDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return { id: docRef.id, ...data }
  } catch (error) {
    console.error('Error al guardar ajuste de inventario:', error)
    throw error
  }
}

// ========== FUNCIONES PARA RESERVAS (CALENDARIO) ==========

export const getReservas = async (companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const ref = collection(db, 'reservas')
    let snapshot
    try {
      const q = query(ref, where('companyId', '==', companyIdToUse))
      snapshot = await getDocs(q)
    } catch {
      snapshot = await getDocs(ref)
    }
    const reservas = []
    snapshot.forEach(d => {
      const data = d.data()
      if (!companyIdToUse || data.companyId === companyIdToUse) {
        reservas.push({ id: d.id, ...data })
      }
    })
    return reservas
  } catch (error) {
    console.error('Error al obtener reservas:', error)
    return []
  }
}

export const saveReserva = async (reservaData, companyId = null) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    const docRef = await addDoc(collection(db, 'reservas'), {
      ...reservaData,
      companyId: companyIdToUse,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
    return { id: docRef.id, ...reservaData }
  } catch (error) {
    console.error('Error al guardar reserva:', error)
    throw error
  }
}

export const updateReserva = async (id, data) => {
  try {
    const docRef = doc(db, 'reservas', id)
    await updateDoc(docRef, { ...data, updatedAt: serverTimestamp() })
    return { id, ...data }
  } catch (error) {
    console.error('Error al actualizar reserva:', error)
    throw error
  }
}

export const deleteReserva = async (id) => {
  try {
    await deleteDoc(doc(db, 'reservas', id))
    return true
  } catch (error) {
    console.error('Error al eliminar reserva:', error)
    throw error
  }
}
// ========== ESTADO DE MESAS (REAL-TIME) ==========

export const updateMesasState = async (companyId, locationId, mesasArray) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    if (!companyIdToUse) return false;
    const docId = locationId ? `location_${locationId}` : 'default';
    const docRef = doc(db, 'companies', companyIdToUse, 'estado_mesas', docId)
    await setDoc(docRef, { mesas: mesasArray, updatedAt: serverTimestamp() }, { merge: true })
    return true
  } catch (error) {
    console.error('Error al actualizar estado de mesas:', error)
    return false
  }
}

export const listenToMesas = (companyId, locationId, callback) => {
  const companyIdToUse = companyId || getCurrentCompanyId()
  if (!companyIdToUse) return () => {};
  
  const docId = locationId ? `location_${locationId}` : 'default';
  const docRef = doc(db, 'companies', companyIdToUse, 'estado_mesas', docId)
  
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists() && docSnap.data().mesas) {
      callback(docSnap.data().mesas)
    } else {
      callback(null) // Signifies no data exists yet
    }
  }, (error) => {
    console.error("Error listening to mesas state:", error);
  });
}

// ========== ESTADO DE CUARTOS / HABITACIONES (HOTEL) ==========

export const updateCuartosState = async (companyId, locationId, cuartosArray) => {
  try {
    const companyIdToUse = companyId || getCurrentCompanyId()
    if (!companyIdToUse) return false
    const docId = locationId ? `location_${locationId}` : 'default'
    const docRef = doc(db, 'companies', companyIdToUse, 'estado_cuartos', docId)
    await setDoc(docRef, { cuartos: cuartosArray, updatedAt: serverTimestamp() }, { merge: true })
    return true
  } catch (error) {
    console.error('Error al actualizar estado de cuartos:', error)
    return false
  }
}

export const listenToCuartos = (companyId, locationId, callback) => {
  const companyIdToUse = companyId || getCurrentCompanyId()
  if (!companyIdToUse) return () => {}

  const docId = locationId ? `location_${locationId}` : 'default'
  const docRef = doc(db, 'companies', companyIdToUse, 'estado_cuartos', docId)

  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists() && docSnap.data().cuartos) {
      callback(docSnap.data().cuartos)
    } else {
      callback(null)
    }
  }, (error) => {
    console.error('Error listening to cuartos state:', error)
  })
}

