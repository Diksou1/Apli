import React, { useEffect, useState } from 'react'
import { ArrowRight, Send, ShoppingCart } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { useTheme } from '../contexts/ThemeContext'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db } from '../config/firebase'
import {
  getProductos,
  getAlmacenes,
  aceptarTransferencia,
  rechazarTransferencia,
} from '../utils/firebaseUtils'

const LiveTransferAlert = () => {
  const { companyId, user } = useAuth()
  const { currentLocation } = useAppLocation()
  const { theme } = useTheme()

  const [transferenciaViva, setTransferenciaViva] = useState(null)
  const [loadingAction, setLoadingAction] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [productos, setProductos] = useState([])
  const [almacenes, setAlmacenes] = useState([])

  useEffect(() => {
    if (!companyId || !currentLocation?.id || currentLocation.id === 'all') {
      setTransferenciaViva(null)
      return
    }

    const loadDictionaries = async () => {
      try {
        const [prods, alms] = await Promise.all([
          getProductos(companyId),
          getAlmacenes(companyId),
        ])
        setProductos(prods || [])
        setAlmacenes(alms || [])
      } catch (err) {
        console.error('Error loading dicts for Live Alert:', err)
      }
    }
    loadDictionaries()

    const transferenciasRef = collection(db, 'transferencias_almacenes')

    // Solicitud antigua: origen debe autorizar el envío
    const qSolicitud = query(
      transferenciasRef,
      where('companyId', '==', companyId),
      where('estado', '==', 'PENDIENTE'),
      where('tipo', '==', 'SOLICITUD'),
      where('almacenOrigen', '==', currentLocation.id)
    )

    // Envío: destino debe aceptar para que mueva stock
    const qEnvio = query(
      transferenciasRef,
      where('companyId', '==', companyId),
      where('estado', '==', 'PENDIENTE'),
      where('almacenDestino', '==', currentLocation.id)
    )

    const pending = { solicitud: [], envio: [] }

    const resolveAlert = () => {
      const todas = [...pending.solicitud, ...pending.envio].filter((t) => {
        if (t.tipo === 'SOLICITUD') return t.almacenOrigen === currentLocation.id
        // ENVIO (o sin tipo): solo la tienda de recepción acepta
        return t.almacenDestino === currentLocation.id
      })
      setTransferenciaViva(todas.length > 0 ? todas[0] : null)
      setErrorMsg('')
    }

    const unsubSolicitud = onSnapshot(qSolicitud, (snapshot) => {
      pending.solicitud = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      resolveAlert()
    })

    const unsubEnvio = onSnapshot(qEnvio, (snapshot) => {
      pending.envio = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      resolveAlert()
    })

    return () => {
      unsubSolicitud()
      unsubEnvio()
    }
  }, [companyId, currentLocation])

  const getNombreProducto = (id, fallback = '') => {
    const p = productos.find((x) => x.id === id)
    return p?.nombre || fallback || id
  }

  const getNombreAlmacen = (id) => {
    const a = almacenes.find((x) => x.id === id)
    return a?.nombre || id
  }

  const handleAccion = async (t, accion) => {
    if (loadingAction) return
    setLoadingAction(true)
    setErrorMsg('')

    try {
      const userStr = user?.name || user?.displayName || user?.email || 'Usuario'

      if (accion === 'RECHAZAR') {
        await rechazarTransferencia(t.id, userStr, companyId)
        setTransferenciaViva(null)
        window.dispatchEvent(new CustomEvent('transferencia-completada'))
        return
      }

      if (accion === 'ACEPTAR') {
        // Solo la tienda de recepción completa un ENVIO (mueve stock)
        // En SOLICITUD antiguas, el origen "autoriza" = ahora se procesa igual como aceptación del movimiento
        await aceptarTransferencia(t, {
          companyId,
          usuario: userStr,
          nombreAlmacenOrigen: getNombreAlmacen(t.almacenOrigen),
          nombreAlmacenDestino: getNombreAlmacen(t.almacenDestino),
        })
        setTransferenciaViva(null)
        window.dispatchEvent(new CustomEvent('transferencia-completada'))
      }
    } catch (error) {
      console.error(error)
      setErrorMsg(error?.message || 'No se pudo procesar la transferencia')
    } finally {
      setLoadingAction(false)
    }
  }

  if (!transferenciaViva) return null

  const isDark = theme?.mode === 'dark'
  const borderC = theme?.colors?.border || '#e5e7eb'
  const textMain = theme?.colors?.text || '#111827'
  const textSec = theme?.colors?.textSecondary || '#6b7280'

  const esSolicitud = transferenciaViva.tipo === 'SOLICITUD'
  const accentColor = esSolicitud ? '#d97706' : '#4f46e5'
  const gradientBg = esSolicitud
    ? 'linear-gradient(135deg, #d97706 0%, #f59e0b 100%)'
    : 'linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%)'
  const AlertIcon = esSolicitud ? ShoppingCart : Send
  const alertTitle = esSolicitud ? '¡Te solicitan un envío!' : 'Transferencia entrante'
  const alertDesc = esSolicitud
    ? `${getNombreAlmacen(transferenciaViva.almacenDestino)} te solicita mercancía.`
    : 'Acepta para recibir el stock en tu tienda. El descuento en la tienda de salida ocurre al aceptar.'
  const btnAceptar = esSolicitud ? 'Autorizar y enviar' : 'Aceptar recepción'

  const lineas =
    Array.isArray(transferenciaViva.lineas) && transferenciaViva.lineas.length > 0
      ? transferenciaViva.lineas
      : [
          {
            cantidad: transferenciaViva.cantidad,
            talla: transferenciaViva.talla,
            color: transferenciaViva.color,
            presentacion: transferenciaViva.presentacion,
            medida: transferenciaViva.medida,
          },
        ]

  const totalCant = lineas.reduce((s, l) => s + (parseFloat(l.cantidad) || 0), 0)

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div
        className="w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300"
        style={{
          background: isDark ? '#1a1a24' : '#ffffff',
          borderRadius: '24px',
          border: `1px solid ${isDark ? '#2a2a3a' : '#e5e7eb'}`,
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div className="relative h-32 flex items-center justify-center" style={{ background: gradientBg }}>
          <div
            className="absolute -bottom-10 w-20 h-20 rounded-2xl flex items-center justify-center shadow-lg transform rotate-3"
            style={{
              background: isDark ? '#2a2a3a' : '#ffffff',
              border: `1px solid ${borderC}`,
            }}
          >
            <AlertIcon size={36} style={{ color: accentColor }} className="-rotate-3" />
          </div>
        </div>

        <div className="px-8 pt-16 pb-8 text-center flex flex-col items-center">
          <span
            className="mb-3 px-3 py-1 text-[10px] font-black uppercase tracking-widest rounded-full border"
            style={{
              borderColor: accentColor,
              color: accentColor,
              background: esSolicitud ? '#fffbeb' : '#eef2ff',
            }}
          >
            {esSolicitud ? 'Solicitud de envío' : 'Recepción pendiente'}
          </span>

          <h2 className="text-2xl font-black tracking-tight mb-2" style={{ color: textMain }}>
            {alertTitle}
          </h2>
          <p className="text-sm opacity-60 font-medium mb-6" style={{ color: textSec }}>
            {alertDesc}
          </p>

          <div
            className="w-full text-left rounded-2xl border mb-6 overflow-hidden"
            style={{ borderColor: borderC, background: isDark ? '#222230' : '#f8fafc' }}
          >
            <div className="flex items-center justify-between p-5 border-b bg-black/5" style={{ borderColor: borderC }}>
              <div className="flex flex-col flex-1">
                <span className="text-[10px] font-black uppercase tracking-wider opacity-50 mb-1" style={{ color: textSec }}>
                  Origen
                </span>
                <span className="text-sm font-bold" style={{ color: textMain }}>
                  {getNombreAlmacen(transferenciaViva.almacenOrigen)}
                </span>
              </div>
              <div className="px-4">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: esSolicitud ? '#fef3c7' : '#e0e7ff' }}
                >
                  <ArrowRight size={14} style={{ color: accentColor }} />
                </div>
              </div>
              <div className="flex flex-col flex-1 text-right">
                <span className="text-[10px] font-black uppercase tracking-wider opacity-50 mb-1" style={{ color: textSec }}>
                  Destino
                </span>
                <span className="text-sm font-bold" style={{ color: textMain }}>
                  {getNombreAlmacen(transferenciaViva.almacenDestino)}
                </span>
                {!esSolicitud && (
                  <span className="text-[9px] font-bold mt-0.5" style={{ color: accentColor }}>
                    Tu tienda (recibes)
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <span
                  className="text-[10px] font-black uppercase tracking-wider opacity-50 block mb-1"
                  style={{ color: textSec }}
                >
                  Producto
                </span>
                <span className="text-base font-bold" style={{ color: textMain }}>
                  {getNombreProducto(transferenciaViva.productoId, transferenciaViva.productoNombre)}
                </span>
              </div>

              <div className="space-y-2">
                {lineas.map((l, idx) => {
                  const variante = [l.talla, l.color, l.presentacion, l.medida].filter(Boolean).join(' / ')
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-sm border-t pt-2"
                      style={{ borderColor: borderC }}
                    >
                      <span style={{ color: textSec }}>{variante || 'Sin variante'}</span>
                      <span className="font-black" style={{ color: accentColor }}>
                        {l.cantidad} und.
                      </span>
                    </div>
                  )
                })}
                <div className="flex items-center justify-between pt-2">
                  <span className="text-[10px] font-black uppercase tracking-wider opacity-50" style={{ color: textSec }}>
                    Total
                  </span>
                  <span className="text-lg font-black" style={{ color: accentColor }}>
                    {totalCant} <span className="text-xs font-semibold opacity-60">und.</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-600 font-semibold mb-4 text-center">{errorMsg}</p>
          )}

          <div className="flex gap-4 w-full">
            <button
              disabled={loadingAction}
              onClick={() => handleAccion(transferenciaViva, 'RECHAZAR')}
              className="flex-1 py-3.5 border-2 hover:bg-rose-50 text-rose-600 hover:text-rose-700 font-bold uppercase tracking-widest text-xs rounded-xl transition-all duration-200 disabled:opacity-50"
              style={
                isDark
                  ? { borderColor: '#9f1239', color: '#fb7185', backgroundColor: 'transparent' }
                  : { borderColor: '#ffe4e6' }
              }
            >
              Rechazar
            </button>
            <button
              disabled={loadingAction}
              onClick={() => handleAccion(transferenciaViva, 'ACEPTAR')}
              className="flex-1 py-3.5 text-white font-bold uppercase tracking-widest text-xs rounded-xl shadow-lg transition-all duration-200 disabled:opacity-50"
              style={{ background: accentColor }}
            >
              {loadingAction ? 'Procesando...' : btnAceptar}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default LiveTransferAlert
