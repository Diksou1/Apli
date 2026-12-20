import { useState, useEffect, useRef } from 'react'
import { X, Camera, Store, Clock, FileText, Phone, MapPin, RefreshCw, Trash2, CheckCircle2, Search } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { getTiendas, getAlmacenes, updateTienda, updateAlmacen, createOrUpdateCompany } from '../utils/firebaseUtils'
import { BUSINESS_CATEGORIES, resolveAccountBusinessType } from '../utils/businessModules'
import { updateCompanyLogoUrl } from '../services/api'
import { storage } from '../config/firebase'
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage'
import { fetchRucFromApiPeru, normalizeRuc } from '../utils/apiPeruService'
import BusinessHoursPicker from './BusinessHoursPicker'

const emptyForm = () => ({
  nombre: '',
  ruc: '',
  logo_url: '',
  tipo_negocio: '',
  horario_atencion: '',
  informacion_tienda: '',
  telefono: '',
  direccion: ''
})

const getStorageRefFromUrl = (url) => {
  try {
    const match = url?.match(/\/o\/(.+?)(?:\?|$)/)
    if (match?.[1]) return ref(storage, decodeURIComponent(match[1]))
    return null
  } catch {
    return null
  }
}

const mergeStoreRecord = (tienda, almacen, currentLocation, company) => ({
  nombre: tienda?.nombre || almacen?.nombre || currentLocation?.name || '',
  logo_url: tienda?.logo_url || tienda?.foto_url || tienda?.logo || tienda?.foto
    || almacen?.logo_url || almacen?.foto_url || almacen?.logo || almacen?.foto
    || currentLocation?.logo_url || '',
  horario_atencion: tienda?.horario_atencion || tienda?.horarios || almacen?.horario_atencion || almacen?.horarios || '',
  informacion_tienda: tienda?.informacion_tienda || tienda?.descripcion || tienda?.notas
    || almacen?.informacion_tienda || almacen?.descripcion || almacen?.notas || '',
  tipo_negocio: resolveAccountBusinessType(company, tienda || currentLocation),
  telefono: tienda?.telefono || almacen?.telefono || '',
  direccion: tienda?.direccion || almacen?.direccion || ''
})

const isCompanyOwner = (user) =>
  user?.role === 'owner' || user?.roleId === 'owner' || user?.isOwner === true

const StoreAccountEditor = ({ isOpen, onClose, onSwitchAccount, variant = 'sheet' }) => {
  const { company, companyId, user, updateCompany } = useAuth()
  const { currentLocation, setCurrentLocation, locations, setLocations } = useAppLocation()
  const fileInputRef = useRef(null)
  const previousLogoRef = useRef('')
  const loadedRucRef = useRef('')

  const isStoreView = currentLocation?.id && currentLocation.id !== 'all'
  const canEdit = isCompanyOwner(user) || user?.role === 'admin' || user?.roleId === 'admin' || user?.tiendaId === currentLocation?.id
  const accountType = resolveAccountBusinessType(company, currentLocation)
  const typeLocked = !!(accountType && accountType !== 'total')

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [searchingRuc, setSearchingRuc] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [form, setForm] = useState(emptyForm())

  const buildStorePayload = (data) => ({
    nombre: data.nombre.trim(),
    logo_url: data.logo_url || null,
    foto_url: data.logo_url || null,
    logo: data.logo_url || null,
    foto: data.logo_url || null,
    tipo_negocio: resolveAccountBusinessType(company, { tipo_negocio: data.tipo_negocio }),
    categoria: resolveAccountBusinessType(company, { tipo_negocio: data.tipo_negocio }),
    horario_atencion: data.horario_atencion.trim(),
    horarios: data.horario_atencion.trim(),
    informacion_tienda: data.informacion_tienda.trim(),
    descripcion: data.informacion_tienda.trim(),
    notas: data.informacion_tienda.trim(),
    telefono: data.telefono.trim(),
    direccion: data.direccion.trim(),
    pix_profile: {
      nombre: data.nombre.trim(),
      tipo_negocio: resolveAccountBusinessType(company, { tipo_negocio: data.tipo_negocio }),
      horario_atencion: data.horario_atencion.trim(),
      informacion_tienda: data.informacion_tienda.trim(),
      telefono: data.telefono.trim(),
      direccion: data.direccion.trim()
    }
  })

  const applyStoreToContext = (payload) => {
    const tipo = payload.tipo_negocio || payload.categoria || null
    const updatedLocations = locations.map((loc) =>
      loc.id === currentLocation.id
        ? {
            ...loc,
            name: payload.nombre,
            logo_url: payload.logo_url,
            tipo_negocio: tipo,
            categoria: tipo,
            businessType: tipo
          }
        : loc
    )
    setLocations(updatedLocations)
    setCurrentLocation({
      ...currentLocation,
      name: payload.nombre,
      logo_url: payload.logo_url,
      tipo_negocio: tipo,
      categoria: tipo,
      businessType: tipo
    })
  }

  const persistStore = async (data, { deleteOldLogo = false, oldLogoUrl = '' } = {}) => {
    const payload = buildStorePayload(data)
    await updateTienda(currentLocation.id, payload, companyId)
    await updateAlmacen(currentLocation.id, payload, companyId)
    applyStoreToContext(payload)

    if (deleteOldLogo && oldLogoUrl && oldLogoUrl !== payload.logo_url) {
      const oldRef = getStorageRefFromUrl(oldLogoUrl)
      if (oldRef) {
        try {
          await deleteObject(oldRef)
        } catch (e) {
          console.warn('No se pudo borrar imagen anterior:', e)
        }
      }
    }

    previousLogoRef.current = payload.logo_url || ''
    return payload
  }

  const persistCompany = async (data, { deleteOldLogo = false, oldLogoUrl = '' } = {}) => {
    const logoUrl = data.logo_url || null
    const ruc = normalizeRuc(data.ruc)
    await createOrUpdateCompany({
      companyId: company.id,
      nombre: data.nombre.trim(),
      name: data.nombre.trim(),
      razonSocial: data.nombre.trim(),
      ruc: ruc || '',
      businessType: resolveAccountBusinessType(company, { tipo_negocio: data.tipo_negocio }),
      categoria: resolveAccountBusinessType(company, { tipo_negocio: data.tipo_negocio }),
      descripcion: data.informacion_tienda.trim(),
      notas: data.informacion_tienda.trim(),
      telefono: data.telefono.trim(),
      direccion: data.direccion.trim(),
      logo_url: logoUrl
    })

    if (logoUrl !== company?.logo_url) {
      await updateCompanyLogoUrl(company.id, logoUrl || 'REMOVE')
    }

    if (deleteOldLogo && oldLogoUrl && oldLogoUrl !== logoUrl) {
      const oldRef = getStorageRefFromUrl(oldLogoUrl)
      if (oldRef) {
        try {
          await deleteObject(oldRef)
        } catch (e) {
          console.warn('No se pudo borrar imagen anterior:', e)
        }
      }
    }

    updateCompany({
      razonSocial: data.nombre.trim(),
      nombre: data.nombre.trim(),
      name: data.nombre.trim(),
      ruc: ruc || '',
      businessType: resolveAccountBusinessType(company, { tipo_negocio: data.tipo_negocio }),
      categoria: resolveAccountBusinessType(company, { tipo_negocio: data.tipo_negocio }),
      logo_url: logoUrl,
      descripcion: data.informacion_tienda.trim(),
      telefono: data.telefono.trim(),
      direccion: data.direccion.trim()
    })

    previousLogoRef.current = logoUrl || ''
  }

  const loadAccountData = async () => {
    setLoading(true)
    setSaveMessage('')
    try {
      if (isStoreView) {
        const [tiendas, almacenes] = await Promise.all([
          getTiendas(companyId),
          getAlmacenes(companyId)
        ])
        const tienda = tiendas.find((t) => t.id === currentLocation.id)
        const almacen = almacenes.find((a) => a.id === currentLocation.id)
        const merged = mergeStoreRecord(tienda, almacen, currentLocation, company)
        setForm(merged)
        previousLogoRef.current = merged.logo_url || ''
      } else {
        const loaded = {
          nombre: company?.razonSocial || company?.nombre || company?.name || '',
          ruc: company?.ruc || '',
          logo_url: company?.logo_url || '',
          tipo_negocio: resolveAccountBusinessType(company),
          horario_atencion: '',
          informacion_tienda: company?.descripcion || company?.notas || '',
          telefono: company?.telefono || '',
          direccion: company?.direccion || ''
        }
        setForm(loaded)
        previousLogoRef.current = loaded.logo_url || ''
        loadedRucRef.current = loaded.ruc || ''
      }
    } catch (error) {
      console.error('Error al cargar cuenta:', error)
      alert('No se pudo cargar la información de la cuenta.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    loadAccountData()
  }, [isOpen, isStoreView, currentLocation?.id])

  const showSaved = (text = 'Cambios guardados correctamente') => {
    setSaveMessage(text)
    setTimeout(() => setSaveMessage(''), 3500)
  }

  const lookupRucAndFillCompany = async (rucValue = form.ruc) => {
    const clean = normalizeRuc(rucValue)
    if (!clean) return
    if (clean.length !== 11) {
      alert('El RUC debe tener 11 dígitos.')
      return
    }

    setSearchingRuc(true)
    try {
      const result = await fetchRucFromApiPeru(clean)
      if (!result.razonSocial) {
        alert('SUNAT no devolvió razón social para este RUC.')
        return
      }

      setForm((prev) => ({
        ...prev,
        ruc: result.ruc,
        nombre: result.razonSocial,
        direccion: prev.direccion?.trim() ? prev.direccion : (result.direccion || prev.direccion)
      }))
      loadedRucRef.current = result.ruc
      showSaved('RUC encontrado — nombre actualizado')
    } catch (error) {
      console.error('Error al consultar RUC:', error)
      alert(error?.message || 'No se pudo consultar el RUC. Revisa tu conexión.')
    } finally {
      setSearchingRuc(false)
    }
  }

  const handleRucChange = (value) => {
    const clean = normalizeRuc(value)
    setForm((prev) => ({ ...prev, ruc: clean }))
  }

  const handleRucBlur = () => {
    const clean = normalizeRuc(form.ruc)
    if (clean.length === 11 && clean !== loadedRucRef.current) {
      lookupRucAndFillCompany(clean)
    }
  }

  const handleImageUpload = async (file) => {
    if (!file || !canEdit) return
    const oldLogoUrl = form.logo_url || previousLogoRef.current
    try {
      setSaving(true)
      const timestamp = Date.now()
      const path = isStoreView
        ? `store_logos/${currentLocation.id}/${timestamp}_mobile.png`
        : `company_logos/${company.id}/${timestamp}_mobile.png`
      const storageRef = ref(storage, path)
      const uploadTask = await uploadBytesResumable(storageRef, file)
      const url = await getDownloadURL(uploadTask.ref)
      const nextForm = { ...form, logo_url: url }
      setForm(nextForm)

      if (isStoreView) {
        await persistStore(nextForm, { deleteOldLogo: true, oldLogoUrl })
      } else {
        await persistCompany(nextForm, { deleteOldLogo: true, oldLogoUrl })
      }
      showSaved('Imagen guardada')
    } catch (error) {
      console.error('Error al subir imagen:', error)
      alert('No se pudo guardar la imagen.')
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveImage = async () => {
    if (!canEdit || !form.logo_url) return
    if (!window.confirm('¿Eliminar la imagen de esta cuenta?')) return

    const oldLogoUrl = form.logo_url
    const nextForm = { ...form, logo_url: '' }
    setForm(nextForm)

    try {
      setSaving(true)
      if (isStoreView) {
        await persistStore(nextForm, { deleteOldLogo: true, oldLogoUrl })
      } else {
        await persistCompany(nextForm, { deleteOldLogo: true, oldLogoUrl })
      }
      showSaved('Imagen eliminada')
    } catch (error) {
      console.error('Error al eliminar imagen:', error)
      alert('No se pudo eliminar la imagen.')
      setForm((prev) => ({ ...prev, logo_url: oldLogoUrl }))
    } finally {
      setSaving(false)
    }
  }

  const handleClearOptionalFields = async () => {
    if (!canEdit) return
    if (!window.confirm('¿Limpiar horarios, información, teléfono y dirección?')) return

    const nextForm = {
      ...form,
      horario_atencion: '',
      informacion_tienda: '',
      telefono: '',
      direccion: ''
    }
    setForm(nextForm)

    try {
      setSaving(true)
      if (isStoreView) {
        await persistStore(nextForm)
      } else {
        await persistCompany(nextForm)
      }
      showSaved('Información eliminada')
    } catch (error) {
      console.error('Error al limpiar datos:', error)
      alert('No se pudo limpiar la información.')
    } finally {
      setSaving(false)
    }
  }

  const handleSave = async () => {
    if (!canEdit) return
    if (!form.nombre.trim()) {
      alert('El nombre es obligatorio.')
      return
    }

    setSaving(true)
    try {
      if (isStoreView) {
        await persistStore(form, {
          deleteOldLogo: true,
          oldLogoUrl: previousLogoRef.current
        })
      } else {
        await persistCompany(form, {
          deleteOldLogo: true,
          oldLogoUrl: previousLogoRef.current
        })
      }
      showSaved('Cuenta guardada')
    } catch (error) {
      console.error('Error al guardar cuenta:', error)
      alert('Error al guardar los cambios.')
    } finally {
      setSaving(false)
    }
  }

  if (!isOpen) return null

  const isModal = variant === 'modal'
  const shellClass = isModal
    ? 'fixed inset-0 z-[1200] flex items-center justify-center p-4 landscape-short:p-3 max-lg:p-4 lg:p-6'
    : 'fixed inset-0 z-[1200] lg:hidden'

  const panelClass = isModal
    ? 'relative bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] landscape-short:max-h-[88vh] flex flex-col'
    : 'absolute bottom-0 left-0 right-0 max-h-[92vh] landscape-short:mobile-store-sheet-panel-landscape bg-white rounded-t-[28px] shadow-2xl flex flex-col animate-in slide-in-from-bottom duration-300'

  return (
    <div className={shellClass}>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />

      <div className={panelClass}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
              {isStoreView ? 'Editar tienda' : 'Cuenta empresa'}
            </p>
            <h2 className="text-lg font-black text-gray-900 truncate">
              {isStoreView ? (form.nombre || currentLocation?.name) : 'Vista consolidada'}
            </h2>
            {saveMessage && (
              <p className="text-xs font-semibold text-green-600 flex items-center gap-1 mt-1">
                <CheckCircle2 size={12} />
                {saveMessage}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-gray-100 text-gray-500 flex-shrink-0"
            aria-label="Cerrar"
          >
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {loading ? (
            <div className="py-16 text-center text-gray-500 text-sm">Cargando...</div>
          ) : (
            <>
              {isStoreView && (
              <div className="flex flex-col items-center gap-3">
                <div className="relative">
                  <button
                    type="button"
                    disabled={!canEdit || saving}
                    onClick={() => fileInputRef.current?.click()}
                    className="relative w-24 h-24 rounded-full border-4 border-purple-100 overflow-hidden bg-gray-50 flex items-center justify-center"
                  >
                    {form.logo_url ? (
                      <img src={form.logo_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Store className="w-10 h-10 text-purple-300" />
                    )}
                    {canEdit && (
                      <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 hover:opacity-100 active:opacity-100 transition-opacity">
                        <Camera className="w-7 h-7 text-white" />
                      </div>
                    )}
                  </button>
                  {canEdit && form.logo_url && (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      disabled={saving}
                      className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center shadow-md border-2 border-white"
                      title="Eliminar imagen"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) handleImageUpload(file)
                    e.target.value = ''
                  }}
                />
                {canEdit && (
                  <p className="text-xs text-gray-500 text-center">
                    Toca para cambiar la imagen. Se guarda automáticamente.
                  </p>
                )}
              </div>
              )}

              {!isStoreView && (
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 block">
                    RUC (opcional)
                  </span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.ruc}
                      disabled={!canEdit || searchingRuc}
                      onChange={(e) => handleRucChange(e.target.value)}
                      onBlur={handleRucBlur}
                      className="flex-1 px-4 py-3 rounded-2xl border border-gray-200 text-gray-900 font-semibold disabled:bg-gray-50"
                      placeholder="20123456789"
                      maxLength={11}
                    />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => lookupRucAndFillCompany()}
                        disabled={searchingRuc || normalizeRuc(form.ruc).length !== 11}
                        className="px-4 rounded-2xl border border-purple-200 bg-purple-50 text-purple-700 font-semibold disabled:opacity-50 flex items-center gap-1.5"
                        title="Buscar en SUNAT"
                      >
                        <Search size={16} className={searchingRuc ? 'animate-pulse' : ''} />
                        {searchingRuc ? '...' : 'Buscar'}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1.5">
                    Al ingresar 11 dígitos se consulta API Perú y se reemplaza el nombre de la empresa.
                  </p>
                </label>
              )}

              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 block">
                  {isStoreView ? 'Nombre de la tienda' : 'Nombre de la empresa'}
                </span>
                <input
                  type="text"
                  value={form.nombre}
                  disabled={!canEdit}
                  onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))}
                  className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-gray-900 font-semibold disabled:bg-gray-50"
                  placeholder="Ej. GATO RESTOBAR"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 block">
                  Tipo de negocio / tienda
                </span>
                <select
                  value={typeLocked ? accountType : (form.tipo_negocio || 'total')}
                  disabled={!canEdit || typeLocked}
                  onChange={(e) => setForm((p) => ({ ...p, tipo_negocio: e.target.value }))}
                  className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-gray-800 font-medium disabled:bg-gray-50"
                >
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
                {typeLocked && (
                  <p className="text-xs text-gray-500 mt-1.5">
                    El oficio de esta cuenta es el que se eligió al registrarse. Se usa igual en web y en la app.
                  </p>
                )}
              </label>

              {isStoreView && (
                <div className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 flex items-center gap-1.5">
                    <Clock size={12} />
                    Horarios de atención
                  </span>
                  <BusinessHoursPicker
                    value={form.horario_atencion}
                    disabled={!canEdit}
                    onChange={(text) => setForm((p) => ({ ...p, horario_atencion: text }))}
                  />
                </div>
              )}

              {!isStoreView && (
                <p className="text-xs text-gray-500 bg-gray-50 rounded-2xl px-4 py-3">
                  Los horarios de atención se configuran en cada tienda. Selecciona una sucursal para editarlos.
                </p>
              )}

              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 flex items-center gap-1.5">
                  <FileText size={12} />
                  {isStoreView ? 'Información de la tienda' : 'Información de la empresa'}
                </span>
                <textarea
                  value={form.informacion_tienda}
                  disabled={!canEdit}
                  onChange={(e) => setForm((p) => ({ ...p, informacion_tienda: e.target.value }))}
                  rows={4}
                  className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-gray-800 text-sm disabled:bg-gray-50 resize-none"
                  placeholder="Describe la tienda, servicios, especialidades..."
                />
              </label>

              <div className="grid grid-cols-1 gap-4">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 flex items-center gap-1.5">
                    <Phone size={12} />
                    Teléfono
                  </span>
                  <input
                    type="tel"
                    value={form.telefono}
                    disabled={!canEdit}
                    onChange={(e) => setForm((p) => ({ ...p, telefono: e.target.value }))}
                    className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-gray-800 disabled:bg-gray-50"
                    placeholder="+51 999 999 999"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 flex items-center gap-1.5">
                    <MapPin size={12} />
                    Dirección
                  </span>
                  <input
                    type="text"
                    value={form.direccion}
                    disabled={!canEdit}
                    onChange={(e) => setForm((p) => ({ ...p, direccion: e.target.value }))}
                    className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-gray-800 disabled:bg-gray-50"
                    placeholder="Av. Principal 123, Lima"
                  />
                </label>
              </div>

              {canEdit && (form.horario_atencion || form.informacion_tienda || form.telefono || form.direccion) && (
                <button
                  type="button"
                  onClick={handleClearOptionalFields}
                  disabled={saving}
                  className="w-full py-3 rounded-2xl border border-red-200 text-red-600 font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <Trash2 size={16} />
                  Limpiar información adicional
                </button>
              )}

              {!canEdit && (
                <p className="text-xs text-amber-700 bg-amber-50 rounded-2xl px-4 py-3">
                  Solo el dueño o administrador de esta tienda puede editar esta cuenta.
                </p>
              )}
            </>
          )}
        </div>

        <div className="px-5 pb-6 pt-2 space-y-2 border-t border-gray-100 bg-white">
          {canEdit && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="w-full py-3.5 rounded-2xl bg-purple-600 text-white font-bold text-sm disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchAccount}
            className="w-full py-3.5 rounded-2xl bg-[#E8E8E8] text-gray-900 font-bold text-sm flex items-center justify-center gap-2"
          >
            <RefreshCw size={16} />
            Cambiar cuenta
          </button>
        </div>
      </div>
    </div>
  )
}

export default StoreAccountEditor
export { StoreAccountEditor as MobileStoreAccountSheet }
