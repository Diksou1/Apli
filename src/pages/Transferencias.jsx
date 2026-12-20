import { useState, useEffect, useRef, useCallback } from 'react'
import { 
  Truck, Search, CheckCircle2, Clock,
  AlertCircle, ArrowLeftRight, X, Package,
  Zap, Tag, SlidersHorizontal, RefreshCw, Store, ChevronDown, ChevronUp
} from 'lucide-react'
import { useTheme } from '../contexts/ThemeContext'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { 
  getAlmacenes, getProductos, getTransferencias, saveTransferencia,
  getStockAlmacen, buildProductoSnapshot, buildStockVariantId,
  aceptarTransferencia, rechazarTransferencia, dedupeAlmacenes,
  listenToProductos, listenToStockAlmacen, listenToTransferencias, listenToAlmacenes,
  resolveTallasColoresTienda
} from '../utils/firebaseUtils'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

const Transferencias = () => {
  const { theme } = useTheme()
  const { companyId, user } = useAuth()
  const { currentLocation } = useAppLocation()

  const [transferencias, setTransferencias] = useState([])
  const [almacenes, setAlmacenes]           = useState([])
  const [productos, setProductos]           = useState([])
  const [stockGlobal, setStockGlobal]       = useState([])
  const [loading, setLoading]               = useState(true)
  const [enviando, setEnviando]             = useState(false)

  const [searchMode, setSearchMode]   = useState('Rápido')
  const [searchTerm, setSearchTerm]   = useState('')
  const [charFilters, setCharFilters] = useState({
    marca: '', objeto: '', tipo: '', genero: '', edad: '', categoria: '', talla: '', color: ''
  })
  const [advFilters, setAdvFilters] = useState({
    stockMin: '', stockMax: '', precioMin: '', precioMax: '',
    estado: '', almacenConStock: '', ordenar: 'nombre', incluirSinStock: true
  })

  const [resultados, setResultados]             = useState([])
  const [buscando, setBuscando]                 = useState(false)
  const [productoSeleccionado, setProductoSeleccionado] = useState(null)
  const [filterTr, setFilterTr]                 = useState('')

  const [showNewModal, setShowNewModal]         = useState(false)
  const [busquedaProducto, setBusquedaProducto] = useState('')
  const [productosSugeridos, setProductosSugeridos] = useState([])
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false)
  const [indiceSeleccionado, setIndiceSeleccionado] = useState(-1)
  const busquedaRef = useRef(null)
  const [stockPorAlmacen, setStockPorAlmacen]   = useState({})
  // cantidades por variante key "talla||color" o "presentacion"
  const [varianteQtys, setVarianteQtys] = useState({})

  const [form, setForm] = useState({
    productoId: '', almacenOrigen: '', almacenDestino: '',
    cantidad: '', motivo: '', prioridad: 'Media',
    fecha: new Date().toISOString().split('T')[0]
  })

  const isEmpresaView = !user?.tiendaId && (currentLocation?.id === 'all' || !currentLocation?.id)
  const myStoreId = user?.tiendaId || (currentLocation?.id !== 'all' ? currentLocation?.id : null)

  // ── Tiempo real: productos / stock / transferencias / almacenes ─────────────────
  useEffect(() => {
    if (!companyId) return undefined

    let alive = true
    let almacenesRaw = []
    let productosData = []
    let stockData = []
    let transferenciasData = []
    let firstPaint = true

    const apply = () => {
      if (!alive) return
      const almacenesData = dedupeAlmacenes(almacenesRaw || [], stockData || [])
      setAlmacenes(almacenesData || [])
      setProductos(productosData || [])
      setStockGlobal(stockData || [])
      setTransferencias(transferenciasData || [])
      const spo = {}
      ;(almacenesData || []).forEach(alm => {
        const ids = [alm.id, ...(alm._aliasIds || [])]
        spo[alm.id] = (stockData || []).filter(s => ids.includes(s.almacenId) || ids.includes(s.tiendaId))
      })
      setStockPorAlmacen(spo)
      if (firstPaint) {
        firstPaint = false
        setLoading(false)
      }
    }

    setLoading(true)

    const unsubs = [
      listenToAlmacenes(companyId, (list) => { almacenesRaw = list || []; apply() }),
      listenToProductos(companyId, (list) => { productosData = list || []; apply() }),
      listenToStockAlmacen(companyId, (list) => { stockData = list || []; apply() }),
      listenToTransferencias(companyId, (list) => { transferenciasData = list || []; apply() }),
    ]

    const onDone = () => apply()
    window.addEventListener('transferencia-completada', onDone)

    return () => {
      alive = false
      window.removeEventListener('transferencia-completada', onDone)
      unsubs.forEach((u) => { try { u && u() } catch (_) {} })
    }
  }, [companyId])

  useEffect(() => {
    const handleClickOutside = e => {
      if (busquedaRef.current && !busquedaRef.current.contains(e.target)) setMostrarSugerencias(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // ── Helpers ───────────────────────────────────────────────────────────────────
  const getNombreAlmacen = id => (almacenes.find(a => a.id === id) || {}).nombre || id
  const getNombreProducto = id => (productos.find(p => p.id === id) || {}).nombre || id
  const formatFecha = fecha => {
    if (!fecha) return '-'
    try {
      const d = fecha.seconds ? new Date(fecha.seconds * 1000) : new Date(fecha)
      return format(d, 'dd MMM, HH:mm', { locale: es })
    } catch { return String(fecha) }
  }

  const getProductoById = id => productos.find(p => p.id === id) || null

  const normVarToken = (v) =>
    String(v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/^talla\s*/i, '')
      .replace(/\s+/g, '')

  const variantTokensMatch = (stockVal, colVal) => {
    if (!colVal) return true
    if (stockVal == null || stockVal === '') return false
    const a = normVarToken(stockVal)
    const b = normVarToken(colVal)
    if (!a || !b) return false
    return a === b || a.includes(b) || b.includes(a)
  }

  /** Solo variantes activas (checkbox en producto). Sin flag = legacy, se muestran. */
  const isVarianteSeleccionada = (item) => {
    if (typeof item === 'string') return true
    if (!item || typeof item !== 'object') return false
    if (Object.prototype.hasOwnProperty.call(item, 'seleccionado')) return !!item.seleccionado
    return true
  }

  const getVariantColumns = (producto, almacenOrigen = null) => {
    if (!producto) return []
    const storeId = almacenOrigen || form?.almacenOrigen || myStoreId || null
    const resolved = storeId
      ? resolveTallasColoresTienda(producto, storeId, stockRegsOrigen(producto.id, storeId))
      : { tallas: producto.tallas || [], colores: producto.colores || [] }
    const tallas = (resolved.tallas || [])
      .filter(isVarianteSeleccionada)
      .map(t => typeof t === 'string' ? t : (t.nombre || String(t)))
      .filter(Boolean)
    const colores = (resolved.colores || [])
      .filter(isVarianteSeleccionada)
      .map(c => typeof c === 'string' ? c : (c.nombre || c.color || String(c)))
      .filter(Boolean)
    const presentaciones = (producto.presentaciones || [])
      .map(p => (typeof p === 'string' ? p : (p.presentacion || ''))).filter(Boolean)
      .filter(p => p.toLowerCase() !== 'unidad')

    if (tallas.length && colores.length) {
      return tallas.flatMap(t => colores.map(c => ({ key: `${t}||${c}`, talla: t, color: c, presentacion: null, label: `${t} / ${c}` })))
    }
    if (tallas.length) return tallas.map(t => ({ key: t, talla: t, color: null, presentacion: null, label: t }))
    if (colores.length) return colores.map(c => ({ key: c, talla: null, color: c, presentacion: null, label: c }))
    if (presentaciones.length) {
      return presentaciones.map(p => ({ key: `P:${p}`, talla: null, color: null, presentacion: p, label: p }))
    }
    return []
  }

  const stockRegsOrigen = (productoId, almacenOrigen) => {
    if (!almacenOrigen) return []
    const oid = String(almacenOrigen)
    const alm = almacenes.find(a =>
      String(a.id) === oid ||
      (Array.isArray(a._aliasIds) && a._aliasIds.map(String).includes(oid))
    )
    const canonical = alm ? String(alm.id) : oid
    const ids = new Set([oid, canonical, ...(alm?._aliasIds || [])].filter(Boolean).map(String))
    const fromMap = []
    ids.forEach(id => {
      const rows = stockPorAlmacen[id]
      if (Array.isArray(rows)) fromMap.push(...rows)
    })
    const fromGlobal = (stockGlobal || []).filter(s =>
      String(s.productoId) === String(productoId) &&
      (ids.has(String(s.almacenId || '')) || ids.has(String(s.tiendaId || '')))
    )
    const byId = new Map()
    ;[...fromMap, ...fromGlobal].forEach(s => {
      if (String(s.productoId) !== String(productoId)) return
      const key = s.id || `${s.almacenId || s.tiendaId}_${s.variantId || 'UNICO'}_${s.talla}_${s.color}`
      byId.set(key, s)
    })
    return Array.from(byId.values())
  }

  const stockFromVariantesProducto = (productoId, variante = null) => {
    const prod = getProductoById(productoId)
    const vs = Array.isArray(prod?.variantesStock) ? prod.variantesStock : []
    if (!vs.length) return 0
    if (!variante) {
      return vs.reduce((sum, v) => sum + (parseFloat(v.cantidad) || 0), 0)
    }
    return vs
      .filter(v => {
        const tallaOk = !variante.talla || variantTokensMatch(v.talla || v.size, variante.talla)
        const colorOk = !variante.color || variantTokensMatch(v.color, variante.color)
        const presOk = !variante.presentacion || variantTokensMatch(v.presentacion, variante.presentacion)
        if (variante.talla && variante.color) return tallaOk && colorOk && presOk
        if (variante.talla) return tallaOk && presOk
        if (variante.color) return colorOk && presOk
        if (variante.presentacion) return presOk
        return false
      })
      .reduce((sum, v) => sum + (parseFloat(v.cantidad) || 0), 0)
  }

  const stockDisponibleOrigen = (productoId, almacenOrigen, variante = null) => {
    const regs = stockRegsOrigen(productoId, almacenOrigen)
    if (!variante) {
      const totalRegs = regs.reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
      return totalRegs > 0 ? totalRegs : stockFromVariantesProducto(productoId, null)
    }
    const vid = buildStockVariantId(productoId, variante.talla, variante.color, variante.presentacion)
    const vidAlt = buildStockVariantId(
      productoId,
      normVarToken(variante.talla) || variante.talla,
      variante.color,
      variante.presentacion
    )

    let disp = regs
      .filter(s => {
        const sv = s.variantId || 'UNICO'
        return sv === vid || sv === vidAlt
      })
      .reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)

    if (disp === 0) {
      disp = regs
        .filter(s => {
          const sv = String(s.variantId || s.variante || '')
          const tallaOk = variantTokensMatch(s.talla, variante.talla) ||
            (variante.talla && sv && normVarToken(sv).includes(normVarToken(variante.talla)))
          const colorOk = variantTokensMatch(s.color, variante.color) ||
            (variante.color && sv && normVarToken(sv).includes(normVarToken(variante.color)))
          const presOk = !variante.presentacion || variantTokensMatch(s.presentacion, variante.presentacion)
          if (variante.talla && variante.color) return tallaOk && colorOk && presOk
          if (variante.talla) return tallaOk && presOk
          if (variante.color) return colorOk && presOk
          if (variante.presentacion) return presOk
          return false
        })
        .reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
    }
    // Catálogo: tallas/colores suelen vivir en producto.variantesStock (fila Total),
    // no en stock_almacen por tienda — sin este fallback el modal muestra 0.
    if (disp === 0) disp = stockFromVariantesProducto(productoId, variante)
    return disp
  }

  // ── Sugerencias modal: solo productos con stock en la tienda de salida ────────
  useEffect(() => {
    if (!busquedaProducto.trim()) { setProductosSugeridos([]); setMostrarSugerencias(false); return }
    const t = busquedaProducto.toLowerCase()
    const origen = form.almacenOrigen || myStoreId
    const r = productos.filter(p => {
      const match =
        (p.nombre || '').toLowerCase().includes(t) ||
        (p.codigoInterno || '').toLowerCase().includes(t)
      if (!match) return false
      if (!origen) return false
      return stockDisponibleOrigen(p.id, origen) > 0
    }).slice(0, 10)
    setProductosSugeridos(r); setMostrarSugerencias(r.length > 0); setIndiceSeleccionado(-1)
  }, [busquedaProducto, productos, form.almacenOrigen, myStoreId, stockPorAlmacen])

  // ── Búsqueda principal ────────────────────────────────────────────────────────
  const ejecutarBusqueda = useCallback(() => {
    setBuscando(true)
    let res = [...productos]

    if (searchMode === 'Rápido') {
      const t = searchTerm.toLowerCase().trim()
      if (!t) { setResultados([]); setBuscando(false); return }
      res = res.filter(p => (p.nombre || '').toLowerCase().includes(t) || (p.codigoInterno || '').toLowerCase().includes(t))
    }

    if (searchMode === 'Por Carácter') {
      const { marca, objeto, tipo, genero, edad, categoria, talla, color } = charFilters
      if (!marca && !objeto && !tipo && !genero && !edad && !categoria && !talla && !color) { setResultados([]); setBuscando(false); return }
      if (marca)     res = res.filter(p => (p.marca || '').toLowerCase().includes(marca.toLowerCase()))
      if (objeto)    res = res.filter(p => (p.nombre || '').toLowerCase().includes(objeto.toLowerCase()))
      if (tipo)      res = res.filter(p => (p.tipo || p.unidad || '').toLowerCase().includes(tipo.toLowerCase()))
      if (genero)    res = res.filter(p => (p.genero || '').toLowerCase().includes(genero.toLowerCase()))
      if (edad)      res = res.filter(p => (p.edad || '').toLowerCase().includes(edad.toLowerCase()))
      if (categoria) res = res.filter(p => (p.categoria || '').toLowerCase().includes(categoria.toLowerCase()))
      if (talla)     res = res.filter(p => (p.tallas || []).some(t => (typeof t === 'string' ? t : (t.nombre || '')).toLowerCase().includes(talla.toLowerCase())))
      if (color)     res = res.filter(p => (p.colores || []).some(c => (typeof c === 'string' ? c : (c.nombre || c.color || '')).toLowerCase().includes(color.toLowerCase())))
    }

    if (searchMode === 'Avanzado') {
      const { stockMin, stockMax, precioMin, precioMax, estado, almacenConStock, ordenar, incluirSinStock } = advFilters
      const stockTotal = pid => stockGlobal.filter(s => s.productoId === pid).reduce((s, r) => s + (parseFloat(r.cantidad) || 0), 0)
      if (stockMin !== '') res = res.filter(p => stockTotal(p.id) >= parseFloat(stockMin))
      if (stockMax !== '') res = res.filter(p => stockTotal(p.id) <= parseFloat(stockMax))
      if (precioMin !== '') res = res.filter(p => (p.precio || 0) >= parseFloat(precioMin))
      if (precioMax !== '') res = res.filter(p => (p.precio || 0) <= parseFloat(precioMax))
      if (estado)  res = res.filter(p => (p.estado || '').toLowerCase() === estado.toLowerCase())
      if (almacenConStock) res = res.filter(p => stockGlobal.some(s => s.productoId === p.id && s.almacenId === almacenConStock && parseFloat(s.cantidad) > 0))
      if (!incluirSinStock) res = res.filter(p => stockTotal(p.id) > 0)
      if (ordenar === 'nombre')      res.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''))
      if (ordenar === 'stock_asc')   res.sort((a, b) => stockTotal(a.id) - stockTotal(b.id))
      if (ordenar === 'stock_desc')  res.sort((a, b) => stockTotal(b.id) - stockTotal(a.id))
      if (ordenar === 'precio_asc')  res.sort((a, b) => (a.precio || 0) - (b.precio || 0))
      if (ordenar === 'precio_desc') res.sort((a, b) => (b.precio || 0) - (a.precio || 0))
      if (!stockMin && !stockMax && !precioMin && !precioMax && !estado && !almacenConStock) { setResultados([]); setBuscando(false); return }
    }

    // Vista tienda: solo productos con stock en la tienda actual
    if (myStoreId) {
      res = res.filter(p => stockDisponibleOrigen(p.id, myStoreId) > 0)
    }

    setResultados(res.slice(0, 50)); setBuscando(false)
  }, [searchMode, searchTerm, charFilters, advFilters, productos, stockGlobal, myStoreId, stockPorAlmacen])

  useEffect(() => {
    if (searchMode === 'Rápido') {
      const t = setTimeout(ejecutarBusqueda, 250)
      return () => clearTimeout(t)
    }
  }, [searchTerm, searchMode, ejecutarBusqueda])

  // ── Tabla disponibilidad ──────────────────────────────────────────────────────
  const getTablaDisponibilidad = producto => {
    const tallas = (producto.tallas || [])
      .filter(isVarianteSeleccionada)
      .map(t => typeof t === 'string' ? t : (t.nombre || String(t)))
      .filter(Boolean)
    const colores = (producto.colores || [])
      .filter(isVarianteSeleccionada)
      .map(c => typeof c === 'string' ? c : (c.nombre || c.color || String(c)))
      .filter(Boolean)
    const hasTallas = tallas.length > 0
    const hasColores = colores.length > 0

    const columnas = []
    if (hasTallas && hasColores) {
      tallas.forEach(t => {
        colores.forEach(c => {
          columnas.push({ key: `${t}_${c}`, talla: t, color: c })
        })
      })
    } else if (hasTallas) {
      tallas.forEach(t => columnas.push({ key: t, talla: t, color: null }))
    } else if (hasColores) {
      colores.forEach(c => columnas.push({ key: c, talla: null, color: c }))
    }
    const hasVariantes = columnas.length > 0

    const filas = almacenes.map(alm => {
      const ids = [alm.id, ...(alm._aliasIds || [])]
      const regs = stockGlobal.filter(s =>
        s.productoId === producto.id &&
        (ids.includes(s.almacenId) || ids.includes(s.tiendaId))
      )
      const total = regs.reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
      
      const stockPorCol = {}
      if (hasVariantes) {
        regs.forEach(s => {
          const t = s.talla || null
          const c = s.color || null
          const v = s.variante || null
          columnas.forEach(col => {
            let matches = false
            if (hasTallas && hasColores) {
              matches = (t === col.talla && c === col.color) || (v && v.includes(col.talla) && v.includes(col.color))
            } else if (hasTallas) {
              matches = (t === col.talla) || (v === col.talla)
            } else if (hasColores) {
              matches = (c === col.color) || (v === col.color)
            }
            if (matches) {
              stockPorCol[col.key] = (stockPorCol[col.key] || 0) + (parseFloat(s.cantidad) || 0)
            }
          })
        })
      }
      return { almacen: alm, stockPorCol, total }
    })

    const totalPorCol = {}
    let totalGeneral = 0
    filas.forEach(f => { totalGeneral += f.total })

    if (hasVariantes) {
      const vStock = producto.variantesStock || []
      columnas.forEach(col => {
        let cant = 0
        vStock.forEach(v => {
          if (hasTallas && hasColores) {
            if (v.talla === col.talla && v.color === col.color) cant += (parseFloat(v.cantidad) || 0)
          } else if (hasTallas) {
            if (v.talla === col.talla) cant += (parseFloat(v.cantidad) || 0)
          } else if (hasColores) {
            if (v.color === col.color) cant += (parseFloat(v.cantidad) || 0)
          }
        })
        totalPorCol[col.key] = cant
      })
    }

    return { filas, columnas, hasVariantes, tallas, colores, hasTallas, hasColores, totalPorCol, totalGeneral }
  }

  // ── Transferencia ─────────────────────────────────────────────────────────────
  const openTransferModal = (prod = null) => {
    const defaultOrigen = isEmpresaView
      ? (almacenes[0]?.id || '')
      : (myStoreId || almacenes[0]?.id || '')
    const defaultDestino = almacenes.find(a => a.id !== defaultOrigen)?.id || ''
    setForm({
      productoId: prod?.id || '',
      almacenOrigen: defaultOrigen,
      almacenDestino: defaultDestino,
      cantidad: '',
      motivo: '',
      prioridad: 'Media',
      fecha: new Date().toISOString().split('T')[0]
    })
    setBusquedaProducto(prod?.nombre || '')
    setVarianteQtys({})
    setShowNewModal(true)
  }

  const handleSeleccionarProducto = prod => {
    setForm(prev => ({ ...prev, productoId: prod.id, cantidad: '' }))
    setBusquedaProducto(prod.nombre)
    setMostrarSugerencias(false)
    setVarianteQtys({})
  }
  const handleKeyDownProducto = e => {
    if (!mostrarSugerencias || !productosSugeridos.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndiceSeleccionado(p => p < productosSugeridos.length - 1 ? p + 1 : p) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndiceSeleccionado(p => p > 0 ? p - 1 : -1) }
    else if (e.key === 'Enter') { e.preventDefault(); const i = indiceSeleccionado >= 0 ? indiceSeleccionado : 0; if (productosSugeridos[i]) handleSeleccionarProducto(productosSugeridos[i]) }
    else if (e.key === 'Escape') setMostrarSugerencias(false)
  }

  const handleGuardarTransferencia = async () => {
    try {
      if (enviando) return
      if (!form.productoId || !form.almacenOrigen || !form.almacenDestino) {
        alert('Selecciona producto, tienda de salida y tienda de recepción')
        return
      }
      if (form.almacenOrigen === form.almacenDestino) {
        alert('La tienda de salida y la de recepción no pueden ser la misma')
        return
      }

      const prod = getProductoById(form.productoId)
      if (!prod) { alert('Producto no encontrado'); return }

      const variantCols = getVariantColumns(prod)
      let lineas = []

      if (variantCols.length > 0) {
        lineas = variantCols
          .map(col => ({
            talla: col.talla,
            color: col.color,
            presentacion: col.presentacion,
            cantidad: parseFloat(varianteQtys[col.key]) || 0,
            variantId: buildStockVariantId(form.productoId, col.talla, col.color, col.presentacion)
          }))
          .filter(l => l.cantidad > 0)

        if (!lineas.length) {
          alert('Indica la cantidad de al menos una variante')
          return
        }

        for (const l of lineas) {
          const disp = stockDisponibleOrigen(form.productoId, form.almacenOrigen, l)
          if (l.cantidad > disp) {
            const label = [l.talla, l.color, l.presentacion].filter(Boolean).join(' / ') || 'variante'
            alert(`Stock insuficiente en origen para ${label}. Disponible: ${disp}`)
            return
          }
        }
      } else {
        const cantidad = parseFloat(form.cantidad)
        if (!cantidad || cantidad <= 0) { alert('La cantidad debe ser mayor a 0'); return }
        const stockDisp = stockDisponibleOrigen(form.productoId, form.almacenOrigen)
        if (cantidad > stockDisp) {
          alert(`Stock insuficiente en tienda de salida. Disponible: ${stockDisp}`)
          return
        }
        lineas = [{
          cantidad,
          talla: null,
          color: null,
          presentacion: null,
          variantId: 'UNICO'
        }]
      }

      setEnviando(true)
      const productoSnapshot = buildProductoSnapshot(prod)
      const cantidadTotal = lineas.reduce((s, l) => s + l.cantidad, 0)

      // NO descuenta stock aún. Queda como notificación a la tienda de recepción.
      await saveTransferencia({
        tipo: 'ENVIO',
        productoId: form.productoId,
        productoNombre: prod.nombre || '',
        productoSnapshot,
        almacenOrigen: form.almacenOrigen,
        almacenDestino: form.almacenDestino,
        cantidad: cantidadTotal,
        lineas,
        // Compat UI antigua: si hay 1 sola línea, también en campos top-level
        talla: lineas.length === 1 ? (lineas[0].talla || null) : null,
        color: lineas.length === 1 ? (lineas[0].color || null) : null,
        presentacion: lineas.length === 1 ? (lineas[0].presentacion || null) : null,
        motivo: form.motivo || '',
        prioridad: form.prioridad,
        fecha: form.fecha,
        estado: 'PENDIENTE',
        creadoPor: user?.name || user?.displayName || user?.email || 'Usuario',
        creadoDesde: isEmpresaView ? 'empresa' : 'tienda',
        creadoEnLocationId: currentLocation?.id || null,
      }, companyId)

      alert('Transferencia enviada. La tienda de recepción debe aceptarla para mover el stock.')
      setShowNewModal(false)
    } catch (err) {
      alert('Error: ' + (err.message || err))
    } finally {
      setEnviando(false)
    }
  }

  const handleAceptarDesdeLista = async (t) => {
    try {
      setEnviando(true)
      await aceptarTransferencia(t, {
        companyId,
        usuario: user?.name || user?.displayName || user?.email || 'Usuario',
        nombreAlmacenOrigen: getNombreAlmacen(t.almacenOrigen),
        nombreAlmacenDestino: getNombreAlmacen(t.almacenDestino),
      })
      alert('Transferencia aceptada. Stock actualizado.')
    } catch (err) {
      alert(err.message || 'No se pudo aceptar')
    } finally {
      setEnviando(false)
    }
  }

  const handleRechazarDesdeLista = async (t) => {
    try {
      setEnviando(true)
      await rechazarTransferencia(t.id, user?.name || 'Usuario', companyId)
    } catch (err) {
      alert(err.message || 'No se pudo rechazar')
    } finally {
      setEnviando(false)
    }
  }

  const isPendiente = s => ['PENDIENTE', 'Pendiente', 'En Tránsito'].includes(s)
  const isCompletada = s => ['COMPLETADA', 'Completada', 'RECIBIDA'].includes(s)

  const pendientesCount  = transferencias.filter(t => isPendiente(t.estado)).length
  const enTransitoCount  = transferencias.filter(t => t.estado === 'En Tránsito').length
  const completadasCount = transferencias.filter(t => isCompletada(t.estado)).length
  const alertasCount     = transferencias.filter(t => t.prioridad === 'Alta' && isPendiente(t.estado)).length

  // Entrantes pendientes: solo la tienda de recepción puede aceptar
  const entrantesPendientes = transferencias.filter(t => {
    if (!isPendiente(t.estado)) return false
    if (!myStoreId) {
      // Vista empresa: ve el listado pero no puede aceptar (debe entrar como esa tienda)
      return isEmpresaView
    }
    return t.almacenDestino === myStoreId
  })

  const filteredTransferencias = transferencias.filter(t =>
    (t.id || '').toLowerCase().includes(filterTr.toLowerCase()) ||
    getNombreAlmacen(t.almacenOrigen || t.origen).toLowerCase().includes(filterTr.toLowerCase()) ||
    getNombreAlmacen(t.almacenDestino || t.destino).toLowerCase().includes(filterTr.toLowerCase()) ||
    getNombreProducto(t.productoId).toLowerCase().includes(filterTr.toLowerCase()) ||
    (t.productoNombre || '').toLowerCase().includes(filterTr.toLowerCase())
  )

  const productoModal = getProductoById(form.productoId)
  const variantColsModal = getVariantColumns(productoModal)
  const transferVariantesInvalidas = !!(
    productoModal &&
    variantColsModal.length > 0 &&
    variantColsModal.some(col => {
      const qty = parseFloat(varianteQtys[col.key]) || 0
      if (qty <= 0) return false
      return qty > stockDisponibleOrigen(form.productoId, form.almacenOrigen, col)
    })
  )
  const transferSinCantidadValida = productoModal && variantColsModal.length > 0
    ? !variantColsModal.some(col => (parseFloat(varianteQtys[col.key]) || 0) > 0)
    : !(parseFloat(form.cantidad) > 0)
  const transferBloqueada = enviando || transferVariantesInvalidas || transferSinCantidadValida

  const isDark   = theme.mode === 'dark'
  const cardBg   = isDark ? '#1e1e2e' : '#ffffff'
  const borderC  = theme.colors.border
  const textMain = theme.colors.text
  const textSec  = theme.colors.textSecondary
  const inputBg  = isDark ? '#2a2a3a' : '#f9fafb'
  const headBg   = isDark ? '#2a2a3a' : '#f1f5f9'

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600" />
    </div>
  )

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="apli-xfer-page p-3 sm:p-6 lg:p-8 space-y-0 overflow-x-hidden">

      {/* ── HEADER ─────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 pb-4 border-b" style={{ borderColor: borderC }}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 flex items-center justify-center shrink-0">
            <ArrowLeftRight size={16} className="text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold" style={{ color: textMain }}>Transferencias</h1>
            <p className="text-xs opacity-50" style={{ color: textSec }}>
              Entre tiendas · {isEmpresaView ? 'Control desde empresa' : 'Vista de tienda'} · el stock se mueve al aceptar
            </p>
          </div>
        </div>
        <button
          onClick={() => openTransferModal()}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
        >
          <ArrowLeftRight size={14} /> Nueva transferencia
        </button>
      </div>

      {/* ── STATS ──────────────────────────────────────────────────────────────── */}
      <div className="apli-xfer-stats grid grid-cols-2 sm:grid-cols-4 border-b border-l" style={{ borderColor: borderC }}>
        {[
          { label: 'Pendientes',  value: pendientesCount,  icon: Clock,        color: '#f59e0b' },
          { label: 'En Tránsito', value: enTransitoCount,  icon: Truck,        color: '#3b82f6' },
          { label: 'Completadas', value: completadasCount, icon: CheckCircle2, color: '#10b981' },
          { label: 'Alertas',     value: alertasCount,     icon: AlertCircle,  color: '#ef4444' },
        ].map((stat, i) => (
          <div key={i} className="p-3 sm:p-4 border-t border-r" style={{ borderColor: borderC, background: cardBg }}>
            <div className="flex items-center gap-1.5 sm:gap-2 mb-1">
              <stat.icon size={13} style={{ color: stat.color }} />
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest opacity-50" style={{ color: textSec }}>{stat.label}</span>
            </div>
            <p className="text-xl sm:text-2xl font-black" style={{ color: stat.color }}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════════
          BUSCADOR
      ══════════════════════════════════════════════════════════════════════════ */}
      <div className="border-b border-l border-r" style={{ borderColor: borderC, background: cardBg }}>

        {/* Pestañas */}
        <div className="apli-xfer-tabs flex border-b overflow-x-auto" style={{ borderColor: borderC }}>
          {[
            { label: 'Rápido',       icon: Zap },
            { label: 'Por Carácter', icon: Tag },
            { label: 'Avanzado',     icon: SlidersHorizontal },
          ].map(({ label, icon: Icon }) => (
            <button
              key={label}
              onClick={() => { setSearchMode(label); setResultados([]); setProductoSeleccionado(null) }}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1 sm:gap-2 px-2 sm:px-5 py-3 text-[10px] sm:text-xs font-bold uppercase tracking-wider border-b-2 transition-all whitespace-nowrap"
              style={{
                borderBottomColor: searchMode === label ? '#4f46e5' : 'transparent',
                color: searchMode === label ? '#4f46e5' : textSec,
                background: searchMode === label ? (isDark ? '#1a1a4a' : '#eef2ff') : 'transparent'
              }}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        {/* ── RÁPIDO ─────────────────────────────────────────────────────────── */}
        {searchMode === 'Rápido' && (
          <div className="p-4 border-b" style={{ borderColor: borderC }}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40" size={16} />
              <input
                type="text"
                placeholder="Buscar por nombre o código interno..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                autoFocus
                className="w-full pl-9 pr-8 py-2 border text-sm outline-none focus:border-indigo-400 transition-colors"
                style={{ borderColor: borderC, background: inputBg, color: textMain }}
              />
              {searchTerm && (
                <button onClick={() => { setSearchTerm(''); setResultados([]) }} className="absolute right-3 top-1/2 -translate-y-1/2 opacity-40 hover:opacity-70">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── POR CARÁCTER ───────────────────────────────────────────────────── */}
        {searchMode === 'Por Carácter' && (
          <div className="border-b" style={{ borderColor: borderC }}>
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b" style={{ borderColor: borderC }}>
              {[
                { key: 'marca',     label: 'Marca',     placeholder: 'ej. Nike' },
                { key: 'objeto',    label: 'Objeto',    placeholder: 'ej. Polo' },
                { key: 'tipo',      label: 'Tipo',      placeholder: 'ej. Tejido' },
                { key: 'genero',    label: 'Género',    placeholder: 'ej. Masculino' },
              ].map(({ key, label, placeholder }, i) => (
                <div key={key} className={`p-3 ${i < 3 ? 'border-r' : ''}`} style={{ borderColor: borderC }}>
                  <p className="text-[9px] font-black uppercase tracking-wider mb-1.5 opacity-50" style={{ color: textSec }}>{label}</p>
                  <input type="text" placeholder={placeholder} value={charFilters[key]}
                    onChange={e => setCharFilters(p => ({ ...p, [key]: e.target.value }))}
                    className="w-full px-2 py-1.5 border text-xs outline-none focus:border-indigo-400 transition-colors"
                    style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b" style={{ borderColor: borderC }}>
              {[
                { key: 'edad',      label: 'Edad',      placeholder: 'ej. Adulto' },
                { key: 'categoria', label: 'Categoría', placeholder: 'ej. Ropa' },
                { key: 'talla',     label: 'Talla',     placeholder: 'ej. M  ó  42' },
                { key: 'color',     label: 'Color',     placeholder: 'ej. Negro' },
              ].map(({ key, label, placeholder }, i) => (
                <div key={key} className={`p-3 ${i < 3 ? 'border-r' : ''}`} style={{ borderColor: borderC }}>
                  <p className="text-[9px] font-black uppercase tracking-wider mb-1.5 opacity-50" style={{ color: textSec }}>{label}</p>
                  <input type="text" placeholder={placeholder} value={charFilters[key]}
                    onChange={e => setCharFilters(p => ({ ...p, [key]: e.target.value }))}
                    className="w-full px-2 py-1.5 border text-xs outline-none focus:border-indigo-400 transition-colors"
                    style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                </div>
              ))}
            </div>
            <div className="flex gap-2 px-4 py-3">
              <button onClick={ejecutarBusqueda} className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors">
                <Search size={12} /> Buscar
              </button>
              <button onClick={() => { setCharFilters({ marca: '', objeto: '', tipo: '', genero: '', edad: '', categoria: '', talla: '', color: '' }); setResultados([]) }}
                className="flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium opacity-60 hover:opacity-100 transition-colors" style={{ borderColor: borderC, color: textMain }}>
                <RefreshCw size={11} /> Limpiar
              </button>
            </div>
          </div>
        )}

        {/* ── AVANZADO ───────────────────────────────────────────────────────── */}
        {searchMode === 'Avanzado' && (
          <div className="border-b" style={{ borderColor: borderC }}>
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b" style={{ borderColor: borderC }}>
              {[
                { key: 'stockMin',  label: 'Stock mín.',  type: 'number', placeholder: '0' },
                { key: 'stockMax',  label: 'Stock máx.',  type: 'number', placeholder: '999' },
                { key: 'precioMin', label: 'Precio mín.', type: 'number', placeholder: '0' },
                { key: 'precioMax', label: 'Precio máx.', type: 'number', placeholder: '999' },
              ].map(({ key, label, type, placeholder }, i) => (
                <div key={key} className={`p-3 ${i < 3 ? 'border-r' : ''}`} style={{ borderColor: borderC }}>
                  <p className="text-[9px] font-black uppercase tracking-wider mb-1.5 opacity-50" style={{ color: textSec }}>{label}</p>
                  <input type={type} placeholder={placeholder} value={advFilters[key]}
                    onChange={e => setAdvFilters(p => ({ ...p, [key]: e.target.value }))}
                    className="w-full px-2 py-1.5 border text-xs outline-none focus:border-indigo-400 transition-colors"
                    style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b" style={{ borderColor: borderC }}>
              <div className="p-3 border-r" style={{ borderColor: borderC }}>
                <p className="text-[9px] font-black uppercase tracking-wider mb-1.5 opacity-50" style={{ color: textSec }}>Estado</p>
                <select value={advFilters.estado} onChange={e => setAdvFilters(p => ({ ...p, estado: e.target.value }))}
                  className="w-full px-2 py-1.5 border text-xs outline-none focus:border-indigo-400 transition-colors"
                  style={{ borderColor: borderC, background: inputBg, color: textMain }}>
                  <option value="">Todos</option>
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>
              <div className="p-3 border-r" style={{ borderColor: borderC }}>
                <p className="text-[9px] font-black uppercase tracking-wider mb-1.5 opacity-50" style={{ color: textSec }}>Tienda con stock</p>
                <select value={advFilters.almacenConStock} onChange={e => setAdvFilters(p => ({ ...p, almacenConStock: e.target.value }))}
                  className="w-full px-2 py-1.5 border text-xs outline-none focus:border-indigo-400 transition-colors"
                  style={{ borderColor: borderC, background: inputBg, color: textMain }}>
                  <option value="">Cualquiera</option>
                  {almacenes.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </div>
              <div className="p-3 border-r" style={{ borderColor: borderC }}>
                <p className="text-[9px] font-black uppercase tracking-wider mb-1.5 opacity-50" style={{ color: textSec }}>Ordenar por</p>
                <select value={advFilters.ordenar} onChange={e => setAdvFilters(p => ({ ...p, ordenar: e.target.value }))}
                  className="w-full px-2 py-1.5 border text-xs outline-none focus:border-indigo-400 transition-colors"
                  style={{ borderColor: borderC, background: inputBg, color: textMain }}>
                  <option value="nombre">Nombre A-Z</option>
                  <option value="stock_desc">Stock mayor primero</option>
                  <option value="stock_asc">Stock menor primero</option>
                  <option value="precio_desc">Precio mayor</option>
                  <option value="precio_asc">Precio menor</option>
                </select>
              </div>
              <div className="p-3 flex items-center">
                <label className="flex items-center gap-2 cursor-pointer" onClick={() => setAdvFilters(p => ({ ...p, incluirSinStock: !p.incluirSinStock }))}>
                  <div className={`w-8 h-4 relative transition-colors ${advFilters.incluirSinStock ? 'bg-indigo-600' : 'bg-gray-300'}`}>
                    <div className={`absolute top-0.5 w-3 h-3 bg-white shadow transition-all ${advFilters.incluirSinStock ? 'left-4' : 'left-0.5'}`} />
                  </div>
                  <span className="text-xs" style={{ color: textSec }}>Incluir sin stock</span>
                </label>
              </div>
            </div>
            <div className="flex gap-2 px-4 py-3">
              <button onClick={ejecutarBusqueda} className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors">
                <Search size={12} /> Ejecutar búsqueda
              </button>
              <button onClick={() => { setAdvFilters({ stockMin: '', stockMax: '', precioMin: '', precioMax: '', estado: '', almacenConStock: '', ordenar: 'nombre', incluirSinStock: true }); setResultados([]) }}
                className="flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium opacity-60 hover:opacity-100 transition-colors" style={{ borderColor: borderC, color: textMain }}>
                <RefreshCw size={11} /> Limpiar
              </button>
            </div>
          </div>
        )}

        {/* ── RESULTADOS ─────────────────────────────────────────────────────── */}
        {resultados.length > 0 && (
          <>
            {/* Cabecera resultados */}
            <div className="px-4 py-2 flex items-center justify-between border-b" style={{ borderColor: borderC, background: headBg }}>
              <span className="text-[10px] font-black uppercase tracking-wider opacity-60" style={{ color: textSec }}>
                {resultados.length} resultado{resultados.length !== 1 ? 's' : ''} encontrado{resultados.length !== 1 ? 's' : ''}
              </span>
              <button onClick={() => { setResultados([]); setProductoSeleccionado(null) }} className="text-[10px] font-bold flex items-center gap-1 opacity-50 hover:opacity-80" style={{ color: textSec }}>
                <X size={11} /> Cerrar resultados
              </button>
            </div>

            {/* Fila de cabecera de la tabla de resultados */}
            <div className="hidden sm:grid border-b" style={{ gridTemplateColumns: '1fr 120px 120px 160px', borderColor: borderC, background: headBg }}>
              {['Producto', 'Código', isEmpresaView ? 'Stock total' : 'Stock en tu tienda', 'Tiendas con stock'].map((h, i) => (
                <div key={h} className={`px-4 py-2 text-[9px] font-black uppercase tracking-wider opacity-50 ${i > 0 ? 'border-l' : ''}`} style={{ borderColor: borderC, color: textSec }}>{h}</div>
              ))}
            </div>

            {/* Filas de resultados */}
            <div className="divide-y max-h-80 overflow-y-auto" style={{ borderColor: borderC }}>
              {resultados.map(prod => {
                const totalStock = stockGlobal.filter(s => s.productoId === prod.id).reduce((sum, s) => {
                  // no double-count if something else; raw sum is OK for company stock
                  return sum + (parseFloat(s.cantidad) || 0)
                }, 0)
                const stockMiTienda = myStoreId
                  ? (stockPorAlmacen[myStoreId] || []).filter(s => s.productoId === prod.id).reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)
                  : 0
                const stockMostrado = isEmpresaView ? totalStock : stockMiTienda
                // Sum once per physical store (aliases collapsed)
                const seenAlm = new Set()
                let tiendasConStock = 0
                almacenes.forEach(a => {
                  const ids = [a.id, ...(a._aliasIds || [])]
                  const has = stockGlobal.some(s =>
                    s.productoId === prod.id &&
                    (ids.includes(s.almacenId) || ids.includes(s.tiendaId)) &&
                    parseFloat(s.cantidad) > 0
                  )
                  if (has) tiendasConStock++
                  ids.forEach(id => seenAlm.add(id))
                })
                // Also count orphan stock almacenes not in list? skip
                void seenAlm
                const isSelected = productoSeleccionado?.id === prod.id
                const stockMinimo = parseFloat(prod.stockMinimo) || 0
                const stockBajo = stockMostrado <= stockMinimo

                return (
                  <div key={prod.id}>
                    {/* Fila producto */}
                    <div
                      className="apli-xfer-row flex flex-col gap-2 px-3 py-3 sm:grid sm:gap-0 sm:px-0 sm:py-0 cursor-pointer hover:bg-gray-50 transition-colors"
                      style={{ gridTemplateColumns: '1fr 120px 120px 160px', background: isSelected ? (isDark ? '#2a2a2a' : '#f3f4f6') : 'transparent' }}
                      onClick={() => setProductoSeleccionado(isSelected ? null : prod)}
                    >
                      <div className="flex items-center gap-2 sm:px-4 sm:py-2.5 min-w-0">
                        <div className="shrink-0" style={{ color: textSec }}>
                          {isSelected ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug" style={{ color: textMain }}>{prod.nombre}</p>
                          {(prod.marca || prod.categoria) && (
                            <p className="text-[10px] opacity-40" style={{ color: textSec }}>
                              {[prod.marca, prod.categoria].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="pl-6 sm:pl-0 sm:px-4 sm:py-2.5 sm:border-l flex items-center min-w-0" style={{ borderColor: borderC }}>
                        <span className="sm:hidden text-[10px] font-bold uppercase tracking-wider opacity-50 mr-1.5" style={{ color: textSec }}>Código</span>
                        <span className="text-xs font-mono opacity-60 truncate" style={{ color: textSec }}>{prod.codigoInterno || '—'}</span>
                      </div>
                      <div className="pl-6 sm:pl-0 sm:px-4 sm:py-2.5 sm:border-l flex items-center" style={{ borderColor: borderC }}>
                        <span className="sm:hidden text-[10px] font-bold uppercase tracking-wider opacity-50 mr-1.5" style={{ color: textSec }}>{isEmpresaView ? 'Stock total' : 'Stock tienda'}</span>
                        <span className="text-sm font-black" style={{ color: stockBajo ? '#dc2626' : textMain }}>{stockMostrado}</span>
                        <span className="text-[10px] ml-1 opacity-40" style={{ color: textSec }}>uds.</span>
                      </div>
                      <div className="pl-6 sm:pl-0 sm:px-4 sm:py-2.5 sm:border-l flex items-center justify-between gap-2" style={{ borderColor: borderC }}>
                        <span className="text-xs" style={{ color: textSec }}>{tiendasConStock} de {almacenes.length} tiendas</span>
                        <button
                          onClick={e => { e.stopPropagation(); openTransferModal(prod) }}
                          className="text-[10px] px-3 py-1.5 sm:px-2 sm:py-0.5 bg-gray-800 hover:bg-gray-900 text-white font-bold transition-colors shrink-0"
                        >
                          Transferir
                        </button>
                      </div>
                    </div>

                    {/* (Tabla removida de aquí para ponerla fija abajo) */}
                  </div>
                )
              })}
            </div>

            {/* ── TABLA DISPONIBILIDAD ESTÁTICA ABAJO ─────────────────────── */}
            <div className="border-t" style={{ borderColor: borderC }}>
              {productoSeleccionado ? (() => {
                const prod = productoSeleccionado
                const { filas, columnas, hasVariantes, tallas, colores, hasTallas, hasColores, totalPorCol, totalGeneral } = getTablaDisponibilidad(prod)
                const colsCount = hasVariantes ? columnas.length + 2 : 2
                const stockMinProd = parseFloat(prod.stockMinimo) || 0

                let labelVariantes = ''
                if (hasTallas && hasColores) labelVariantes = `— ${tallas.length} tallas y ${colores.length} colores`
                else if (hasTallas) labelVariantes = `— ${tallas.length} talla${tallas.length !== 1 ? 's' : ''}`
                else if (hasColores) labelVariantes = `— ${colores.length} color${colores.length !== 1 ? 'es' : ''}`

                return (
                  <div style={{ background: isDark ? '#1a1a1a' : '#fafafa' }}>
                    {/* Sub-cabecera */}
                    <div className="apli-xfer-avail-head px-4 py-2 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between border-b" style={{ borderColor: borderC, background: isDark ? '#222222' : '#f1f1f1' }}>
                      <div className="flex items-start sm:items-center gap-2 min-w-0">
                        <Store size={14} className="shrink-0 mt-0.5 sm:mt-0" style={{ color: textSec }} />
                        <span className="text-[10px] font-black uppercase tracking-wider leading-snug" style={{ color: textMain }}>
                          Disponibilidad: <span style={{ color: textSec, fontWeight: 'normal' }}>{prod.nombre}</span>
                        </span>
                      </div>
                      {hasVariantes && <span className="text-[10px] font-bold opacity-60 pl-6 sm:pl-0" style={{ color: textSec }}>{labelVariantes.replace(/^—\s*/, '')}</span>}
                    </div>

                    {/* Tabla */}
                    <div className="apli-xfer-avail overflow-x-auto max-w-full">
                      <table className="w-full text-xs border-collapse min-w-[480px]">
                        <thead>
                          <tr style={{ background: isDark ? '#222222' : '#e8e8e8' }}>
                            <th rowSpan={hasTallas && hasColores ? 2 : 1} className="px-4 py-2 text-left text-[9px] font-black uppercase tracking-wider border-r" style={{ borderColor: borderC, color: textMain }}>
                              Ubicación
                            </th>
                            {hasTallas && hasColores ? (
                              tallas.map(t => (
                                <th key={t} colSpan={colores.length} className="px-4 py-2 text-center text-[9px] font-black uppercase tracking-wider border-r border-b" style={{ borderColor: borderC, color: textMain }}>
                                  {t}
                                </th>
                              ))
                            ) : hasTallas ? (
                              tallas.map(t => (
                                <th key={t} className="px-4 py-2 text-center text-[9px] font-black uppercase tracking-wider border-r" style={{ borderColor: borderC, color: textMain }}>
                                  {t}
                                </th>
                              ))
                            ) : hasColores ? (
                              colores.map(c => (
                                <th key={c} className="px-4 py-2 text-center text-[9px] font-black uppercase tracking-wider border-r" style={{ borderColor: borderC, color: textMain }}>
                                  {c}
                                </th>
                              ))
                            ) : null}
                            <th rowSpan={hasTallas && hasColores ? 2 : 1} className="px-4 py-2 text-center text-[9px] font-black uppercase tracking-wider" style={{ color: textMain }}>
                              Cant.
                            </th>
                          </tr>
                          {hasTallas && hasColores && (
                            <tr style={{ background: isDark ? '#222222' : '#e8e8e8' }}>
                              {tallas.map(t => (
                                colores.map(c => (
                                  <th key={`${t}_${c}`} className="px-2 py-1.5 text-center text-[8px] font-bold uppercase tracking-wider border-r" style={{ borderColor: borderC, color: textSec }}>
                                    {c}
                                  </th>
                                ))
                              ))}
                            </tr>
                          )}
                        </thead>
                        <tbody>
                          {filas.length === 0 ? (
                            <tr>
                              <td colSpan={colsCount} className="px-4 py-8 text-center text-xs opacity-40" style={{ color: textSec }}>
                                Sin stock registrado
                              </td>
                            </tr>
                          ) : (
                            filas.map((fila, idx) => {
                              const esMiTienda = myStoreId && fila.almacen.id === myStoreId
                              return (
                              <tr key={fila.almacen.id} className="border-t" style={{ borderColor: borderC, background: esMiTienda ? (isDark ? '#1a1a4a' : '#eef2ff') : (idx % 2 === 1 ? (isDark ? '#1e1e1e' : '#f5f5f5') : 'transparent') }}>
                                <td className="px-4 py-2 border-r font-medium" style={{ borderColor: borderC, color: textMain }}>
                                  {fila.almacen.nombre}{esMiTienda && <span className="ml-1.5 text-[8px] font-black uppercase px-1.5 py-0.5 bg-indigo-600 text-white">Tu tienda</span>}
                                </td>
                                {hasVariantes && columnas.map(col => (
                                  <td key={col.key} className="px-4 py-2 text-center border-r" style={{ borderColor: borderC }}>
                                    {fila.stockPorCol[col.key] > 0
                                      ? <span className="font-bold" style={{ color: (fila.stockPorCol[col.key] <= stockMinProd) ? '#dc2626' : textMain }}>{fila.stockPorCol[col.key]}</span>
                                      : <span className="opacity-20" style={{ color: textSec }}>—</span>
                                    }
                                  </td>
                                ))}
                                <td className="px-4 py-2 text-center">
                                  <span className="font-black" style={{ color: fila.total === 0 ? textSec : (fila.total <= stockMinProd ? '#dc2626' : textMain), opacity: fila.total === 0 ? 0.3 : 1 }}>
                                    {fila.total}
                                  </span>
                                </td>
                              </tr>
                              )
                            })
                          )}
                          {/* Total */}
                          <tr className="border-t-2" style={{ borderTopColor: borderC, background: isDark ? '#222222' : '#e8e8e8' }}>
                            <td className="px-4 py-2 border-r font-black text-[10px] uppercase tracking-wider" style={{ borderColor: borderC, color: textMain }}>
                              Total
                            </td>
                            {hasVariantes && columnas.map(col => (
                              <td key={col.key} className="px-4 py-2 text-center border-r font-black" style={{ borderColor: borderC, color: textMain }}>
                                {totalPorCol[col.key] || 0}
                              </td>
                            ))}
                            <td className="px-4 py-2 text-center font-black" style={{ color: totalGeneral <= stockMinProd && totalGeneral > 0 ? '#dc2626' : textMain }}>
                              {totalGeneral}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })() : (
                <div className="px-4 py-8 text-center" style={{ background: isDark ? '#1a1a1a' : '#fafafa' }}>
                  <Store size={24} className="mx-auto mb-2 opacity-20" style={{ color: textSec }} />
                  <p className="text-xs font-semibold opacity-50" style={{ color: textSec }}>Selecciona un producto para ver la disponibilidad por tienda</p>
                </div>
              )}
            </div>
          </>
        )}

        {buscando && (
          <div className="px-4 py-6 text-center border-b" style={{ borderColor: borderC }}>
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600 mx-auto mb-2" />
            <p className="text-xs opacity-40" style={{ color: textSec }}>Buscando...</p>
          </div>
        )}
      </div>



      {/* ── PENDIENTES DE RECEPCIÓN ───────────────────────────────────────────── */}
      {entrantesPendientes.length > 0 && (
        <div className="border-b border-l border-r" style={{ borderColor: borderC, background: cardBg }}>
          <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: borderC, background: headBg }}>
            <div className="flex items-center gap-2">
              <Package size={14} className="text-indigo-600" />
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: textMain }}>
                Por aceptar ({entrantesPendientes.length})
              </span>
            </div>
            <span className="text-[10px] opacity-50" style={{ color: textSec }}>
              Solo la tienda de recepción mueve el stock al aceptar
            </span>
          </div>
          <div className="divide-y max-h-64 overflow-y-auto" style={{ borderColor: borderC }}>
            {entrantesPendientes.map(t => {
              const canAccept = !!(myStoreId && t.almacenDestino === myStoreId)
              return (
                <div key={t.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: textMain }}>
                      {t.productoNombre || getNombreProducto(t.productoId)}
                      <span className="ml-2 text-indigo-600 font-black">{t.cantidad} uds.</span>
                    </p>
                    <p className="text-[11px] opacity-60" style={{ color: textSec }}>
                      {getNombreAlmacen(t.almacenOrigen)} → {getNombreAlmacen(t.almacenDestino)} · {formatFecha(t.createdAt || t.fecha)}
                    </p>
                    {Array.isArray(t.lineas) && t.lineas.length > 1 && (
                      <p className="text-[10px] mt-0.5 opacity-50" style={{ color: textSec }}>
                        {t.lineas.length} variantes
                      </p>
                    )}
                    {!canAccept && isEmpresaView && (
                      <p className="text-[10px] mt-1 text-amber-600 font-semibold">
                        Cambia a la tienda «{getNombreAlmacen(t.almacenDestino)}» para aceptar
                      </p>
                    )}
                  </div>
                  {canAccept && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        disabled={enviando}
                        onClick={() => handleRechazarDesdeLista(t)}
                        className="px-3 py-1.5 border text-[10px] font-bold uppercase text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        style={{ borderColor: borderC }}
                      >
                        Rechazar
                      </button>
                      <button
                        disabled={enviando}
                        onClick={() => handleAceptarDesdeLista(t)}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold uppercase disabled:opacity-50"
                      >
                        Aceptar
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── HISTORIAL ──────────────────────────────────────────────────────────── */}
      {filteredTransferencias.length > 0 && (
        <div className="border-b border-l border-r" style={{ borderColor: borderC, background: cardBg }}>
          <div className="px-4 py-3 border-b flex items-center justify-between gap-3" style={{ borderColor: borderC, background: headBg }}>
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: textMain }}>Historial</span>
            <div className="relative max-w-xs flex-1">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 opacity-40" size={12} />
              <input
                type="text"
                placeholder="Filtrar..."
                value={filterTr}
                onChange={e => setFilterTr(e.target.value)}
                className="w-full pl-7 pr-2 py-1 border text-xs outline-none"
                style={{ borderColor: borderC, background: inputBg, color: textMain }}
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[640px]">
              <thead>
                <tr style={{ background: headBg }}>
                  {['Producto', 'Origen', 'Destino', 'Cant.', 'Estado', 'Fecha'].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-[9px] font-black uppercase tracking-wider opacity-50" style={{ color: textSec }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredTransferencias.slice(0, 40).map(t => (
                  <tr key={t.id} className="border-t" style={{ borderColor: borderC }}>
                    <td className="px-3 py-2 font-medium" style={{ color: textMain }}>{t.productoNombre || getNombreProducto(t.productoId)}</td>
                    <td className="px-3 py-2" style={{ color: textSec }}>{getNombreAlmacen(t.almacenOrigen)}</td>
                    <td className="px-3 py-2" style={{ color: textSec }}>{getNombreAlmacen(t.almacenDestino)}</td>
                    <td className="px-3 py-2 font-bold" style={{ color: textMain }}>{t.cantidad}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 text-[10px] font-bold ${
                        isPendiente(t.estado) ? 'bg-amber-100 text-amber-700' :
                        isCompletada(t.estado) ? 'bg-emerald-100 text-emerald-700' :
                        t.estado === 'RECHAZADA' ? 'bg-rose-100 text-rose-700' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {t.estado || '—'}
                      </span>
                    </td>
                    <td className="px-3 py-2 opacity-60" style={{ color: textSec }}>{formatFecha(t.createdAt || t.fecha)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL NUEVA TRANSFERENCIA
      ══════════════════════════════════════════════════════════════════════════ */}
      {showNewModal && (
        <div className="apli-xfer-modal-overlay fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 pb-[calc(4.85rem+env(safe-area-inset-bottom,0px))] sm:pb-4 bg-black/60 backdrop-blur-sm">
          <div className="apli-xfer-modal w-full max-w-xl shadow-2xl overflow-hidden rounded-t-2xl sm:rounded-none max-h-[calc(100dvh-4.85rem-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] flex flex-col" style={{ background: cardBg }}>

            {/* Header modal */}
            <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: borderC, background: headBg }}>
              <div className="flex items-center gap-2">
                <ArrowLeftRight size={16} className="text-indigo-600" />
                <div>
                  <span className="font-bold text-sm block" style={{ color: textMain }}>Nueva Transferencia</span>
                  <span className="text-[10px] opacity-50" style={{ color: textSec }}>No descuenta stock hasta que la recepción acepte</span>
                </div>
              </div>
              <button onClick={() => setShowNewModal(false)} className="p-1 hover:bg-gray-200 transition-colors opacity-50 hover:opacity-100">
                <X size={16} style={{ color: textMain }} />
              </button>
            </div>

            {/* Body modal */}
            <div className="flex-1 min-h-0 overflow-y-auto">

              {/* Origen / Destino */}
              <div className="grid grid-cols-1 sm:grid-cols-2 border-b" style={{ borderColor: borderC }}>
                <div className="p-4 sm:border-r" style={{ borderColor: borderC }}>
                  <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>Tienda de salida *</p>
                  {isEmpresaView ? (
                    <select value={form.almacenOrigen} onChange={e => setForm({ ...form, almacenOrigen: e.target.value })}
                      className="w-full px-2 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }}>
                      <option value="">Seleccionar...</option>
                      {almacenes.map(l => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                    </select>
                  ) : (
                    <div className="w-full px-2 py-2 border text-sm flex items-center gap-2 font-semibold" style={{ borderColor: borderC, background: isDark ? '#1a1a2e' : '#f3f4f6', color: textMain }}>
                      <Store size={13} className="opacity-50" />
                      {getNombreAlmacen(form.almacenOrigen) || 'Tu tienda actual'}
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>Tienda de recepción *</p>
                  <select value={form.almacenDestino} onChange={e => setForm({ ...form, almacenDestino: e.target.value })}
                    className="w-full px-2 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }}>
                    <option value="">Seleccionar...</option>
                    {almacenes.filter(l => l.id !== form.almacenOrigen).map(l => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                  </select>
                </div>
              </div>

              {/* Producto */}
              <div className="p-4 border-b relative" style={{ borderColor: borderC }} ref={busquedaRef}>
                <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>Producto *</p>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-30" size={13} />
                  <input type="text" placeholder="Buscar por nombre o código..."
                    value={busquedaProducto}
                    onChange={e => { setBusquedaProducto(e.target.value); setMostrarSugerencias(true); if (!e.target.value) setForm({ ...form, productoId: '' }) }}
                    onFocus={() => setMostrarSugerencias(busquedaProducto.trim().length > 0)}
                    onKeyDown={handleKeyDownProducto}
                    className="w-full pl-8 pr-4 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                </div>
                {mostrarSugerencias && productosSugeridos.length > 0 && (
                  <div className="absolute z-[100] left-4 right-4 border shadow-xl overflow-hidden max-h-44 overflow-y-auto" style={{ borderColor: borderC, background: cardBg }}>
                    {productosSugeridos.map((prod, idx) => {
                      const stockDisp = stockDisponibleOrigen(prod.id, form.almacenOrigen)
                      return (
                        <div key={prod.id} onClick={() => handleSeleccionarProducto(prod)}
                          className="px-3 py-2.5 cursor-pointer flex justify-between items-center border-b last:border-0 hover:bg-indigo-50 transition-colors"
                          style={{ borderColor: borderC, background: indiceSeleccionado === idx ? (isDark ? '#1a1a4a' : '#eef2ff') : 'transparent' }}>
                          <div>
                            <p className="text-sm font-semibold" style={{ color: textMain }}>{prod.nombre}</p>
                            <p className="text-[10px] opacity-40" style={{ color: textSec }}>{prod.codigoInterno || 'Sin código'}</p>
                          </div>
                          <span className={`text-xs font-bold px-2 py-0.5 ${stockDisp > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400'}`}>
                            {stockDisp} uds.
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Cantidades / Variantes */}
              {form.productoId && variantColsModal.length > 0 ? (
                <div className="p-4 border-b" style={{ borderColor: borderC }}>
                  <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>
                    Cantidades por variante *
                  </p>
                  <p className="text-[10px] mb-3 opacity-50" style={{ color: textSec }}>
                    Solo se descontará la variante y la cantidad que indiques
                  </p>
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {variantColsModal.map(col => {
                      const disp = stockDisponibleOrigen(form.productoId, form.almacenOrigen, col)
                      const qty = parseFloat(varianteQtys[col.key]) || 0
                      const excedido = qty > disp
                      const sinStock = disp <= 0
                      return (
                        <div key={col.key} className="flex items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate" style={{ color: textMain }}>{col.label}</p>
                            <p
                              className="text-[10px] font-bold"
                              style={{ color: sinStock ? '#dc2626' : (excedido ? '#dc2626' : '#059669') }}
                            >
                              Disponible: {disp} uds.
                              {excedido ? ' — excede el stock' : ''}
                            </p>
                          </div>
                          <input
                            type="number"
                            min="0"
                            max={Math.max(0, disp)}
                            step="1"
                            placeholder="0"
                            disabled={sinStock}
                            value={varianteQtys[col.key] || ''}
                            onChange={e => {
                              const raw = e.target.value
                              if (raw === '') {
                                setVarianteQtys(prev => ({ ...prev, [col.key]: '' }))
                                return
                              }
                              // Permitir tipear para ver el rojo, pero no negativos
                              const n = Math.max(0, parseFloat(raw) || 0)
                              setVarianteQtys(prev => ({ ...prev, [col.key]: String(n) }))
                            }}
                            className={`w-24 px-2 py-1.5 border text-sm outline-none font-bold ${
                              excedido
                                ? 'border-red-500 bg-red-50 text-red-700 focus:border-red-600 focus:ring-1 focus:ring-red-400'
                                : 'focus:border-indigo-400'
                            }`}
                            style={excedido ? undefined : { borderColor: borderC, background: inputBg, color: textMain }}
                          />
                        </div>
                      )
                    })}
                  </div>
                  {variantColsModal.some(col => (parseFloat(varianteQtys[col.key]) || 0) > stockDisponibleOrigen(form.productoId, form.almacenOrigen, col)) && (
                    <p className="mt-2 text-[11px] font-bold text-red-600">
                      Hay cantidades mayores al stock. Corrige las casillas en rojo para poder enviar.
                    </p>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-wider mb-1 opacity-50" style={{ color: textSec }}>Fecha</p>
                      <input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })}
                        className="w-full px-2 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                    </div>
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-wider mb-1 opacity-50" style={{ color: textSec }}>Total a enviar</p>
                      <p className="text-sm font-black" style={{ color: textMain }}>
                        {variantColsModal.reduce((s, col) => s + (parseFloat(varianteQtys[col.key]) || 0), 0)} uds.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 border-b" style={{ borderColor: borderC }}>
                  <div className="p-4 sm:border-r" style={{ borderColor: borderC }}>
                    <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>Cantidad *</p>
                    <input type="number" min="1" placeholder="0" value={form.cantidad} onChange={e => setForm({ ...form, cantidad: e.target.value })}
                      className="w-full px-2 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                    {form.productoId && form.almacenOrigen && (
                      <p className="text-[10px] mt-1 opacity-50" style={{ color: textSec }}>
                        Disp. origen: {stockDisponibleOrigen(form.productoId, form.almacenOrigen)}
                      </p>
                    )}
                  </div>
                  <div className="p-4">
                    <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>Fecha</p>
                    <input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })}
                      className="w-full px-2 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                  </div>
                </div>
              )}

              {/* Prioridad + Motivo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 border-b" style={{ borderColor: borderC }}>
                <div className="p-4 sm:border-r" style={{ borderColor: borderC }}>
                  <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>Prioridad</p>
                  <select value={form.prioridad} onChange={e => setForm({ ...form, prioridad: e.target.value })}
                    className="w-full px-2 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }}>
                    <option value="Alta">Alta</option>
                    <option value="Media">Media</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>
                <div className="p-4">
                  <p className="text-[9px] font-black uppercase tracking-wider mb-2 opacity-50" style={{ color: textSec }}>Motivo</p>
                  <input type="text" placeholder="ej. Reposición de stock" value={form.motivo} onChange={e => setForm({ ...form, motivo: e.target.value })}
                    className="w-full px-2 py-2 border text-sm outline-none focus:border-indigo-400" style={{ borderColor: borderC, background: inputBg, color: textMain }} />
                </div>
              </div>
            </div>

            {/* Footer modal */}
            <div className="apli-xfer-modal-footer px-4 sm:px-5 py-3 border-t flex flex-col-reverse sm:flex-row sm:justify-end gap-2 shrink-0 sticky bottom-0 sm:static" style={{ borderColor: borderC, background: headBg }}>
              <button onClick={() => setShowNewModal(false)} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 border text-xs font-bold opacity-60 hover:opacity-100 transition-colors" style={{ borderColor: borderC, color: textMain }}>
                Cancelar
              </button>
              <button onClick={handleGuardarTransferencia} disabled={transferBloqueada}
                className="w-full sm:w-auto justify-center px-5 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed">
                <Truck size={13} /> {enviando ? 'Enviando...' : (transferVariantesInvalidas ? 'Stock insuficiente' : 'Enviar a recepción')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Transferencias
