/**
 * Muro de aislamiento entre empresas (multi-tenant).
 *
 * Cualquier consulta que pueda devolver documentos de varias empresas
 * (collectionGroup, colección raíz `companies`, etc.) debe pasar su
 * resultado por `scopeToCurrentCompany` antes de llegar a la UI.
 */

import { getCurrentCompanyId } from './firebasePaths'

const readJson = (key) => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/**
 * Solo el dueño de la plataforma (no el dueño de una empresa) puede ver
 * datos de todas las empresas. Se activa con un flag explícito en el
 * usuario o con `localStorage.apli_platform_owner = '1'`.
 */
export const isPlatformOwner = () => {
  try {
    if (localStorage.getItem('apli_platform_owner') === '1') return true
  } catch {
    /* localStorage no disponible */
  }
  const user = readJson('user')
  return Boolean(user?.platformOwner || user?.is_platform_owner || user?.superAdmin)
}

const docCompanyId = (item) => {
  if (!item || typeof item !== 'object') return ''
  const raw =
    item.companyId ??
    item.company_id ??
    item.empresaId ??
    item.id // documentos de `companies`: el id ES el companyId
  return raw == null ? '' : String(raw)
}

/**
 * Filtra una lista para dejar únicamente documentos de la empresa activa.
 * Si no hay empresa activa devuelve lista vacía: preferimos no mostrar nada
 * antes que mostrar datos de otra empresa.
 */
export const scopeToCurrentCompany = (list, companyId = null) => {
  if (!Array.isArray(list)) return list
  if (isPlatformOwner()) return list

  const current = String(companyId || getCurrentCompanyId() || '')
  if (!current) {
    console.warn('[APLI] tenantGuard: sin empresa activa, se descarta la lista completa')
    return []
  }

  const scoped = list.filter((item) => docCompanyId(item) === current)
  if (scoped.length !== list.length) {
    console.warn(
      `[APLI] tenantGuard: se descartaron ${list.length - scoped.length} registros de otras empresas (empresa activa: ${current})`
    )
  }
  return scoped
}
