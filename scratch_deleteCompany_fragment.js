export const deleteCompany = async (companyId) => {
  try {
    const {
      doc,
      collection,
      collectionGroup,
      getDocs,
      getDoc,
      writeBatch,
      query,
      where
    } = await import('firebase/firestore')
    const { ref: storageRef, deleteObject, listAll } = await import('firebase/storage')
    const { db, storage } = await import('../config/firebase')

    const nestedNames = [
      'items', 'detalles', 'variants', 'variantes', 'history', 'historial',
      'pagos', 'payments', 'documentVersions', 'sessions'
    ]
    const mediaFields = [
      'logo_url', 'foto_url', 'logo', 'foto', 'photo_url', 'photoURL',
      'avatar', 'avatar_url', 'image', 'imageUrl', 'url', 'fileUrl', 'pdfUrl'
    ]

    const collectionsToClean = [
      'info', 'users', 'roles', 'leads', 'opportunities', 'contacts', 'activities',
      'quotes', 'orders', 'invoices', 'payments', 'suppliers', 'purchaseRequests',
      'purchaseOrders', 'receipts', 'supplierEvaluations', 'stockMovements',
      'warehouses', 'transfers', 'shipments', 'workOrders', 'boms', 'routes',
      'costs', 'qualityChecks', 'employees', 'attendance', 'payroll', 'recruitment',
      'evaluations', 'projects', 'tasks', 'resources', 'projectCosts', 'documents',
      'versions', 'approvalFlows', 'productos', 'ventas', 'clientes',
      'asientos_contables', 'asientos', 'tesoreria', 'compras', 'proveedores',
      'almacenes', 'movimientos', 'facturas', 'categorias', 'marcas',
      'inventariosFisicos', 'ajustesInventario', 'products', 'dashboards',
      'reports', 'objectives', 'aiInsights', 'documentVersions', 'settings',
      'taxes', 'purchases', 'tiendas', 'sucursales', 'cajas', 'turnos',
      'notificaciones', 'notifications', 'mensajes', 'messages', 'historial',
      'history', 'logs', 'archivos', 'files', 'comprobantes', 'productVariants',
      'cotizaciones', 'pedidos'
    ]

    const rootCollectionsToClean = [
      'almacenes', 'asientos_contables', 'kardex', 'stock_almacen', 'productos',
      'ventas', 'clientes', 'categorias', 'marcas', 'transferencias', 'transfers',
      'users', 'roles', 'leads', 'opportunities', 'contacts', 'activities', 'quotes',
      'orders', 'invoices', 'payments', 'suppliers', 'purchaseRequests',
      'purchaseOrders', 'receipts', 'supplierEvaluations', 'stockMovements',
      'shipments', 'workOrders', 'boms', 'routes', 'costs', 'qualityChecks',
      'employees', 'attendance', 'payroll', 'recruitment', 'evaluations', 'projects',
      'tasks', 'resources', 'projectCosts', 'documents', 'versions', 'approvalFlows',
      'marketing_metricas', 'unidades_medida', 'proveedores', 'facturas_proveedores',
      'movimientos_tesoreria', 'listas_precios', 'garantias', 'reclamos',
      'notas_credito_debito', 'pedidos', 'envios', 'transferencias_almacenes',
      'ordenes_produccion', 'rutas_produccion', 'costeos', 'control_calidad',
      'personal', 'asistencias', 'nominas', 'tiendas', 'sucursales', 'cajas',
      'turnos', 'notificaciones', 'comprobantes', 'historial', 'logs', 'cotizaciones'
    ]

    const refsToDelete = []
    const authUids = new Set()
    const storageUrls = new Set()
    const storagePrefixes = new Set([
      'company_logos/' + companyId,
      'companies/' + companyId,
      'store_logos/' + companyId,
      'uploads/' + companyId,
      'files/' + companyId
    ])

    const collectAuthUid = (data, docId) => {
      const uid = data?.uid || data?.userId || data?.authUid || data?.firebaseUid || docId
      if (uid && typeof uid === 'string' && uid.length >= 20) authUids.add(uid)
    }

    const collectMedia = (data) => {
      if (!data || typeof data !== 'object') return
      for (const key of mediaFields) {
        const val = data[key]
        if (typeof val === 'string' && (val.includes('firebasestorage') || val.includes('appspot.com'))) {
          storageUrls.add(val)
        }
      }
    }

    const pathFromStorageUrl = (url) => {
      try {
        const m = url.match(/\/o\/(.+?)(?:\?|$)/)
        return m?.[1] ? decodeURIComponent(m[1]) : null
      } catch {
        return null
      }
    }

    const pushDocAndNested = async (docSnap) => {
      refsToDelete.push(docSnap.ref)
      const data = docSnap.data() || {}
      collectMedia(data)
      if (docSnap.ref.path.includes('/users/') || data.email) collectAuthUid(data, docSnap.id)
      for (const nest of nestedNames) {
        try {
          const nestSnap = await getDocs(collection(db, docSnap.ref.path, nest))
          nestSnap.docs.forEach((n) => {
            refsToDelete.push(n.ref)
            collectMedia(n.data())
          })
        } catch { /* ignore missing nested */ }
      }
    }

    console.log('Iniciando eliminación total (Firestore + Storage + Auth + Neon) para: ' + companyId)

    for (const subCollName of collectionsToClean) {
      try {
        const snap = await getDocs(collection(db, 'companies', companyId, subCollName))
        for (const docSnap of snap.docs) await pushDocAndNested(docSnap)
      } catch (subErr) {
        console.warn('Advertencia al leer subcolección ' + subCollName + ':', subErr)
      }
    }

    for (const rootCollName of rootCollectionsToClean) {
      try {
        const collRef = collection(db, rootCollName)
        for (const field of ['companyId', 'idEmpresa', 'empresaId']) {
          const snap = await getDocs(query(collRef, where(field, '==', companyId)))
          for (const docSnap of snap.docs) await pushDocAndNested(docSnap)
        }
      } catch (rootErr) {
        console.warn('Advertencia al leer colección raíz ' + rootCollName + ':', rootErr)
      }
    }

    try {
      const usersSnap = await getDocs(collectionGroup(db, 'users'))
      usersSnap.forEach((docSnap) => {
        const data = docSnap.data() || {}
        const belongs =
          data.companyId === companyId ||
          data.idEmpresa === companyId ||
          data.empresaId === companyId ||
          docSnap.ref.path.includes('companies/' + companyId)
        if (belongs) {
          refsToDelete.push(docSnap.ref)
          collectAuthUid(data, docSnap.id)
          collectMedia(data)
          if (data.uid || docSnap.id) storagePrefixes.add('profile_photos/' + (data.uid || docSnap.id))
        }
      })
    } catch (gErr) {
      console.warn('Advertencia al buscar usuarios globales:', gErr)
    }

    try {
      const companySnap = await getDoc(doc(db, 'companies', companyId))
      if (companySnap.exists()) collectMedia(companySnap.data())
      const infoMain = await getDoc(doc(db, 'companies', companyId, 'info', 'main'))
      if (infoMain.exists()) collectMedia(infoMain.data())
    } catch { /* ignore */ }

    refsToDelete.push(doc(db, 'companies', companyId, 'info', 'main'))
    refsToDelete.push(doc(db, 'companies', companyId, 'info', companyId))
    refsToDelete.push(doc(db, 'companies', companyId))

    const deleteStoragePath = async (path) => {
      try {
        await deleteObject(storageRef(storage, path))
      } catch { /* already gone */ }
    }
    const wipePrefix = async (prefix) => {
      try {
        const listed = await listAll(storageRef(storage, prefix))
        await Promise.all(listed.items.map((item) => deleteObject(item).catch(() => {})))
        await Promise.all(listed.prefixes.map((p) => wipePrefix(p.fullPath)))
      } catch { /* ignore */ }
    }

    for (const url of storageUrls) {
      const path = pathFromStorageUrl(url)
      if (path) await deleteStoragePath(path)
    }
    for (const prefix of storagePrefixes) await wipePrefix(prefix)

    const uniqueRefs = Array.from(new Map(refsToDelete.map((r) => [r.path, r])).values())
    console.log('Se encontraron ' + uniqueRefs.length + ' documentos Firestore; Auth UIDs: ' + authUids.size)
    for (let i = 0; i < uniqueRefs.length; i += 400) {
      const batch = writeBatch(db)
      uniqueRefs.slice(i, i + 400).forEach((r) => batch.delete(r))
      await batch.commit()
      console.log('Lote eliminado: ' + Math.min(i + 400, uniqueRefs.length) + ' de ' + uniqueRefs.length)
    }

    const API_URL =
      (typeof location !== 'undefined' &&
        (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
        ? '/api'
        : 'https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api')

    console.log('Purgando empresa ' + companyId + ' en Neon + Auth...')
    const purgeRes = await fetch(API_URL + '/saas/company/purge-full', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId,
        authUids: Array.from(authUids)
      })
    })
    if (!purgeRes.ok) {
      const errText = await purgeRes.text()
      throw new Error('Fallo al purgar Neon/Auth: ' + errText)
    }
    const purgeData = await purgeRes.json()
    console.log('✅ Purga Neon + Auth completada:', purgeData)

    console.log('✅ Empresa ' + companyId + ' eliminada por completo (Firestore + Storage + Auth + Neon).')
    return { success: true, purge: purgeData, authUids: authUids.size, docs: uniqueRefs.length }
  } catch (error) {
    console.error('Error al eliminar empresa:', error)
    throw error
  }
}

