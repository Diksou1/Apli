import { useEffect, useRef } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  listenToProductos,
  listenToStockAlmacen,
  listenToTransferencias,
  listenToAlmacenes,
} from '../utils/firebaseUtils'

/**
 * Segundo plano global: escucha cambios en Firestore y avisa al ERP
 * con el evento `erp-data-changed` (sin recargar la página).
 */
const ErpRealtimeBridge = () => {
  const { companyId } = useAuth()
  const timerRef = useRef(null)
  const pendingRef = useRef(new Set())
  const readyRef = useRef(false)

  useEffect(() => {
    if (!companyId) return undefined

    readyRef.current = false
    pendingRef.current = new Set()

    const flush = () => {
      timerRef.current = null
      const collections = Array.from(pendingRef.current)
      pendingRef.current.clear()
      if (!collections.length) return
      window.dispatchEvent(
        new CustomEvent('erp-data-changed', {
          detail: { collections, companyId, at: Date.now() },
        })
      )
    }

    const queue = (collectionName) => {
      pendingRef.current.add(collectionName)
      // Ignorar el primer snapshot (carga inicial) para no disparar ráfagas al entrar
      if (!readyRef.current) return
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(flush, 250)
    }

    const unsubs = [
      listenToProductos(companyId, () => queue('productos')),
      listenToStockAlmacen(companyId, () => queue('stock')),
      listenToTransferencias(companyId, () => queue('transferencias')),
      listenToAlmacenes(companyId, () => queue('almacenes')),
    ]

    // Marcar listo tras el primer ciclo de snapshots
    const readyTimer = setTimeout(() => {
      readyRef.current = true
    }, 1200)

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      window.dispatchEvent(
        new CustomEvent('erp-refocus', {
          detail: { companyId, at: Date.now() },
        })
      )
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onVisibility)

    return () => {
      clearTimeout(readyTimer)
      if (timerRef.current) clearTimeout(timerRef.current)
      unsubs.forEach((u) => {
        try {
          u && u()
        } catch (_) {
          /* ignore */
        }
      })
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onVisibility)
    }
  }, [companyId])

  return null
}

export default ErpRealtimeBridge
