import { useState, useEffect, useRef } from 'react'
import { Plus, Search, Edit, Trash2, Package, TrendingUp, DollarSign, ShoppingCart, Columns, X, HelpCircle, Info, Upload, Image as ImageIcon, Copy } from 'lucide-react'
import { useCurrency } from '../contexts/CurrencyContext'
  import { getProductos, saveProducto, updateProducto, deleteProducto, getUnidadesMedida, saveUnidadMedida, saveMovimientoKardex, updateStockAlmacen, getStockAlmacen, getCategorias, saveCategoria, listenToProductos, listenToStockAlmacen, resolveTallasColoresTienda } from '../utils/firebaseUtils'
import { getCurrentDate, getCurrentDateSync, formatDate } from '../utils/dateUtils'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'

/** Vista empresa = ver todas las tiendas */
const isEmpresaLocation = (loc) => !loc || loc.id === 'all'

/** Si hay tallas/colores en la lista pero ninguno marcado, se tratan como activos (alta = variante). */
const activateListedVariants = (list) => {
  const arr = (list || []).map((item) => {
    if (typeof item === 'string') return { nombre: item, seleccionado: true }
    return { ...item, seleccionado: !!item.seleccionado }
  }).filter((x) => x.nombre)
  if (arr.length > 0 && !arr.some((x) => x.seleccionado)) {
    return arr.map((x) => ({ ...x, seleccionado: true }))
  }
  return arr
}
const getProductoTiendaId = (producto) => {
  if (!producto) return null
  const raw = producto.tienda ?? producto.tiendaId ?? producto.tienda_id
  if (raw == null || raw === '') return null
  return typeof raw === 'object' ? (raw.id ?? null) : String(raw)
}

/**
 * Visible en Platos y Bebidas de una tienda si:
 * - pertenece a esa tienda, o
 * - tiene stock en esa tienda (p.ej. tras transferencia), o
 * - vista empresa
 */
const productoVisibleEnTienda = (producto, currentLocation, defaultStoreId = '', storeIds = []) => {
  if (isEmpresaLocation(currentLocation)) return true
  const tiendaProd = getProductoTiendaId(producto)
  if (tiendaProd && tiendaProd === currentLocation.id) return true
  const almacenes = Array.isArray(producto.almacenesConRegistro) ? producto.almacenesConRegistro : []
  if (currentLocation?.id && almacenes.some((id) => String(id) === String(currentLocation.id))) return true
  if (tiendaProd) return false
  const ids = storeIds.length > 0 ? storeIds : (defaultStoreId ? [defaultStoreId] : [])
  if (ids.length > 1) return false
  return defaultStoreId ? currentLocation.id === defaultStoreId : false
}

/** Timestamp de llegada de un registro de stock */
const stockArrivalMs = (s) => {
  if (!s) return 0
  if (s.createdAt?.seconds) return s.createdAt.seconds * 1000
  if (typeof s.createdAt?.toDate === 'function') {
    try { return s.createdAt.toDate().getTime() } catch (_) { /* ignore */ }
  }
  if (typeof s.createdAt === 'string' || typeof s.createdAt === 'number') {
    const t = new Date(s.createdAt).getTime()
    return Number.isFinite(t) ? t : 0
  }
  if (s.updatedAt?.seconds) return s.updatedAt.seconds * 1000
  return 0
}

/**
 * En vista tienda: el número visible es el orden de llegada a ESA tienda (1…∞),
 * no el numeroProducto global de la tienda de origen.
 */
const applyNumerosPorLlegadaTienda = (productos, stocks, tiendaId) => {
  if (!tiendaId || tiendaId === 'all') {
    return (productos || []).map((p) => ({
      ...p,
      numeroMostrar: p.idVisual || (p.esCopia ? `${p.numeroProducto || p.id}C` : (p.numeroProducto || p.id)),
    }))
  }

  const meta = new Map()
  for (const s of stocks || []) {
    const sid = String(s.almacenId || s.tiendaId || '')
    if (sid !== String(tiendaId)) continue
    const pid = s.productoId
    if (!pid) continue
    const prev = meta.get(pid) || { llegada: Infinity, numeroEnTienda: null }
    const nRaw = s.numeroEnTienda
    if (nRaw != null && nRaw !== '') {
      const n = parseInt(nRaw, 10)
      if (!Number.isNaN(n) && (prev.numeroEnTienda == null || n < prev.numeroEnTienda)) {
        prev.numeroEnTienda = n
      }
    }
    const ts = stockArrivalMs(s)
    if (ts > 0 && ts < prev.llegada) prev.llegada = ts
    meta.set(pid, prev)
  }

  const enriched = (productos || []).map((p) => {
    const m = meta.get(p.id) || { llegada: Infinity, numeroEnTienda: null }
    return { ...p, _llegada: m.llegada, _numTienda: m.numeroEnTienda }
  })

  const used = new Set(
    enriched.filter((p) => p._numTienda != null).map((p) => p._numTienda)
  )
  const pending = enriched
    .filter((p) => p._numTienda == null)
    .sort((a, b) => {
      if (a._llegada !== b._llegada) return a._llegada - b._llegada
      return String(a.id).localeCompare(String(b.id))
    })

  let next = 1
  for (const p of pending) {
    while (used.has(next)) next += 1
    p._numTienda = next
    used.add(next)
    next += 1
  }

  return enriched
    .map((p) => {
      const { _llegada, _numTienda, ...rest } = p
      const idVisual = rest.idVisual || (rest.esCopia ? `${_numTienda}C` : null)
      return {
        ...rest,
        numeroProductoGlobal: rest.numeroProducto,
        numeroMostrar: idVisual || _numTienda,
        ordenLlegadaTienda: _llegada === Infinity ? null : _llegada,
      }
    })
    .sort((a, b) => {
      const na = parseInt(String(a.numeroMostrar).replace(/C$/i, ''), 10) || 0
      const nb = parseInt(String(b.numeroMostrar).replace(/C$/i, ''), 10) || 0
      if (na !== nb) return na - nb
      return String(a.numeroMostrar).localeCompare(String(b.numeroMostrar))
    })
}

const Productos = () => {
  const { formatCurrency } = useCurrency()
  const { companyId } = useAuth()
  const { currentLocation, locations } = useAppLocation()
  const storeIds = (locations || [])
    .filter((l) => {
      const t = String(l.type || l.tipo || '').toLowerCase()
      return t === 'store' || t === 'tienda'
    })
    .map((l) => l.id)
    .filter(Boolean)
  const defaultStoreId = storeIds[0] || ''
  const [productos, setProductos] = useState([])
  const [loading, setLoading] = useState(true)
  const [categoriasCatalogo, setCategoriasCatalogo] = useState([])
  const [nuevaCategoriaTexto, setNuevaCategoriaTexto] = useState('')

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('Todas')
  const [showColumnsModal, setShowColumnsModal] = useState(false)
  const [showNewProductModal, setShowNewProductModal] = useState(false)
  const [showNewUnitModal, setShowNewUnitModal] = useState(false)
  const [showNewBrandModal, setShowNewBrandModal] = useState(false)
  const [showMoreFields, setShowMoreFields] = useState(false)
  const [showImageModal, setShowImageModal] = useState(false)
  const [selectedImageProduct, setSelectedImageProduct] = useState(null)
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const [activeTab, setActiveTab] = useState('general')
  const [newBrand, setNewBrand] = useState('')
  const [marcas, setMarcas] = useState(['Marca 1', 'Marca 2', 'Marca 3'])
  const [editingProductId, setEditingProductId] = useState(null)
  const [isSavingProduct, setIsSavingProduct] = useState(false)
  const savingProductRef = useRef(false)
  const [unidadesMedida, setUnidadesMedida] = useState([])
  const [activeStat, setActiveStat] = useState(null)
  const toggleStat = (key) => setActiveStat(prev => prev === key ? null : key)
  const statsRef = useRef(null)

  const emptyProductForm = {
    codigoInterno: '',
    codigoInternoModo: 'Automático',
    codigoBarra: '',
    nombre: '',
    descripcion: '',
    categoria: 'Estándar',
    stockMinimo: 0,
    ventaConInventario: 'Si',
    stockInicial: 0,
    almacen: 'PRINCIPAL',
    precio: 0,
    stock: 0,
    vendidos: 0,
    estado: 'Activo',
    unidad: 'Unidad',
    precioCompra: 0,
    precioVenta: 0,
    margen: 0,
    imagenes: [],
    tallas: [],
    colores: [],
    nuevaTalla: '',
    nuevoColor: '',
    nuevoColorNombre: '',
    costoUnitario: 0,
    presentaciones: [{ presentacion: 'Unidad', cantidad: 1, precioUnitario: '', precioVenta: 0 }],
    mostrarStockEmbalaje: '',
    marca: '',
    impuesto: 'IGV',
    impuestoPorcentaje: 18,
    cualidad: 'MEDIBLE',
    afectacionImpuesto: 'GRAVABLE',
    productoBolsaICBPER: 'No',
    trabajaTallaColor: 'Si',
    garantiaMeses: 12,
    garantiaDescripcion: '',
    garantiaAcciones: ['reparar'],
    genero: 'Unisex',
    edadMin: '',
    edadMax: '',
    especie: '',
    sexoAnimal: ''
  }

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (statsRef.current && !statsRef.current.contains(event.target)) {
        setActiveStat(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const [newUnit, setNewUnit] = useState({
    nombre: '',
    abreviatura: '',
    cantidad: '',
    presentacion: 'SI'
  })
  const [newProduct, setNewProduct] = useState({
    codigoInterno: '',
    codigoInternoModo: 'Automático',
    codigoBarra: '',
    nombre: '',
    descripcion: '',
    categoria: 'Estándar',
    stockMinimo: 0,
    ventaConInventario: 'Si',
    stockInicial: 0,
    almacen: 'PRINCIPAL',
    precio: 0,
    stock: 0,
    vendidos: 0,
    estado: 'Activo',
    unidad: 'Unidad',
    precioCompra: 0,
    precioVenta: 0,
    margen: 0,
    imagenes: [],
    tallas: [], // Array de objetos { nombre: string, seleccionado: boolean }
    colores: [],
    nuevaTalla: '',
    nuevoColor: '',
    nuevoColorNombre: '',
    costoUnitario: 0,
    presentaciones: [{ presentacion: 'Unidad', cantidad: 1, precioUnitario: '', precioVenta: 0 }],
    mostrarStockEmbalaje: '',
    marca: '',
    impuesto: 'IGV',
    impuestoPorcentaje: 18,
    cualidad: 'MEDIBLE',
    afectacionImpuesto: 'GRAVABLE',
    productoBolsaICBPER: 'No',
    trabajaTallaColor: 'Si',
    garantiaMeses: 12,
    garantiaDescripcion: '',
    garantiaAcciones: ['reparar'] // Array de acciones: reparar, cambiar, reembolsar
  })
  
  // Definir todas las columnas disponibles
  const allColumns = [
    { key: 'acciones', label: 'Acciones', required: true },
    { key: 'id', label: 'ID', required: false },
    { key: 'imagenes', label: 'Imágenes', required: false },
    { key: 'nombre', label: 'Nombre del Producto', required: true },
    { key: 'descripcion', label: 'Descripción', required: false },
    { key: 'categoria', label: 'Categoría', required: false },
    { key: 'precio', label: 'Precio', required: false },
    { key: 'stock', label: 'Stock', required: false },
    { key: 'vendidos', label: 'Vendidos', required: false },
    { key: 'estado', label: 'Estado', required: false },
  ]

  // Estado inicial de columnas visibles (cargar desde localStorage o usar valores por defecto)
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const saved = localStorage.getItem('productos_visible_columns')
    if (saved) {
      return JSON.parse(saved)
    }
    // Valores por defecto: todas las columnas visibles excepto descripción
    return {
      acciones: true,
      id: true,
      imagenes: true,
      nombre: true,
      descripcion: false,
      categoria: true,
      precio: true,
      stock: true,
      vendidos: true,
      estado: true,
    }
  })

  // Productos + stock en tiempo real (sin recargar la página)
  useEffect(() => {
    if (!companyId) return undefined

    let productosData = []
    let stocksPorAlmacen = []
    let pending = 2
    let alive = true

    const apply = () => {
      if (!alive) return
      let maxNumero = 0
      const productosConNumeros = productosData.map(producto => {
        if (producto.numeroProducto) {
          maxNumero = Math.max(maxNumero, producto.numeroProducto)
        }
        return producto
      })

      let contador = maxNumero
      const productosNormalizados = productosConNumeros.map(producto => {
        if (!producto.numeroProducto) {
          contador++
          return { ...producto, numeroProducto: contador }
        }
        return producto
      })

        let productosFinales = productosNormalizados.map(producto => {
          let precioFinal = producto.precio || 0

          const stocksProducto = stocksPorAlmacen.filter(s => s.productoId === producto.id)
          const almacenesConRegistro = [...new Set(
            stocksProducto
              .filter(s => (parseFloat(s.cantidad) || 0) > 0)
              .map(s => s.almacenId || s.tiendaId)
              .filter(Boolean)
          )]

          const stocksParaMostrar = (!isEmpresaLocation(currentLocation) && currentLocation?.id)
            ? stocksProducto.filter(s => String(s.almacenId || s.tiendaId || '') === String(currentLocation.id))
            : stocksProducto

          const stockRealCalculado = stocksParaMostrar
            .reduce((sum, s) => sum + (parseFloat(s.cantidad) || 0), 0)

          if (precioFinal === 0 && producto.presentaciones && producto.presentaciones.length > 0) {
            const presentacionUnidad = producto.presentaciones.find(p => p.presentacion === 'Unidad')
            const primeraPresentacion = presentacionUnidad || producto.presentaciones[0]
            if (primeraPresentacion && primeraPresentacion.precioVenta && primeraPresentacion.precioVenta > 0) {
              precioFinal = parseFloat(primeraPresentacion.precioVenta) || 0
            }
          }

          return {
            ...producto,
            precio: precioFinal,
            // En tienda: solo stock_almacen de esa tienda (0 si aún no llegó nada).
            // No caer al stock de catálogo (variantesStock global) — eso hace parecer que “llegó todo”.
            stock: (!isEmpresaLocation(currentLocation) && currentLocation?.id)
              ? stockRealCalculado
              : (stockRealCalculado > 0 ? stockRealCalculado : (parseFloat(producto.stock) || 0)),
            stockVariantesTienda: stocksParaMostrar.filter(s => (parseFloat(s.cantidad) || 0) > 0),
            almacenesConRegistro,
            presentaciones: (producto.presentaciones || []).map(p => ({
              ...p,
              precioUnitario: p.precioUnitario === 0 ? '' : p.precioUnitario
            }))
          }
        })

        // Vista tienda: ID = orden de llegada a esa tienda (1…∞), no el ID de origen
        const tiendaIdVista = (!isEmpresaLocation(currentLocation) && currentLocation?.id)
          ? currentLocation.id
          : null
        productosFinales = applyNumerosPorLlegadaTienda(
          productosFinales,
          stocksPorAlmacen,
          tiendaIdVista
        )

        setProductos(productosFinales)
      if (pending <= 0) setLoading(false)
    }

    setLoading(true)

    const unsubProductos = listenToProductos(companyId, (list) => {
      productosData = list || []
      pending = Math.max(0, pending - 1)
      apply()
    })
    const unsubStock = listenToStockAlmacen(companyId, (list) => {
      stocksPorAlmacen = list || []
      pending = Math.max(0, pending - 1)
      apply()
    })

    return () => {
      alive = false
      try { unsubProductos() } catch (_) {}
      try { unsubStock() } catch (_) {}
    }
  }, [companyId, currentLocation?.id])

  // Categorías personalizadas (Almuerzos, Jugos, Carta, etc.)
  useEffect(() => {
    const loadCategorias = async () => {
      try {
        const data = await getCategorias(companyId)
        setCategoriasCatalogo(data || [])
      } catch (error) {
        console.error('Error al cargar categorías:', error)
      }
    }
    loadCategorias()
  }, [companyId])

  // Cargar unidades de medida desde Firebase al montar el componente
  useEffect(() => {
    const loadUnidadesMedida = async () => {
      try {
        const unidadesData = await getUnidadesMedida()
        setUnidadesMedida(unidadesData)
      } catch (error) {
        console.error('Error al cargar unidades de medida:', error)
      }
    }
    
    loadUnidadesMedida()
  }, [])

  // SKU automático a partir de nombre / género / tallas / colores
  useEffect(() => {
    if (newProduct.codigoInternoModo !== 'Automático') return
    const parts = []
    if (newProduct.nombre) {
      const words = newProduct.nombre
        .toUpperCase()
        .split(/\s+/)
        .filter((w) => w.length > 0)
        .map((w) => w.replace(/[^A-Z0-9]/g, '').slice(0, 4))
        .filter(Boolean)
      if (words.length) parts.push(words.slice(0, 3).join('-'))
    }
    if (newProduct.genero && newProduct.genero !== 'Unisex') {
      parts.push(String(newProduct.genero).slice(0, 1).toUpperCase())
    }
    const tallasSel = (newProduct.tallas || [])
      .filter((t) => t?.seleccionado)
      .map((t) => String(t.nombre || t).replace(/\s+/g, ''))
      .filter(Boolean)
    if (tallasSel.length) parts.push(tallasSel.slice(0, 2).join(''))
    const coloresSel = (newProduct.colores || [])
      .filter((c) => c?.seleccionado)
      .map((c) => String(c.nombre || c).replace(/\s+/g, '').slice(0, 3).toUpperCase())
      .filter(Boolean)
    if (coloresSel.length) parts.push(coloresSel.slice(0, 2).join(''))
    const sku = parts.join('-').replace(/-+/g, '-').replace(/^-|-$/g, '')
    setNewProduct((prev) =>
      prev.codigoInterno === sku ? prev : { ...prev, codigoInterno: sku }
    )
  }, [
    newProduct.codigoInternoModo,
    newProduct.nombre,
    newProduct.genero,
    newProduct.tallas,
    newProduct.colores,
  ])

  // Guardar en localStorage cuando cambien las columnas visibles
  useEffect(() => {
    localStorage.setItem('productos_visible_columns', JSON.stringify(visibleColumns))
  }, [visibleColumns])

  const handleToggleColumn = (columnKey) => {
    const column = allColumns.find(col => col.key === columnKey)
    // No permitir ocultar columnas requeridas
    if (column && column.required) {
      return
    }
    setVisibleColumns(prev => ({
      ...prev,
      [columnKey]: !prev[columnKey]
    }))
  }

  const filteredProductos = productos.filter(producto => {
    if (!productoVisibleEnTienda(producto, currentLocation, defaultStoreId || '', storeIds)) return false
    const matchesSearch = (producto.nombre || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         ((producto.descripcion || '').toLowerCase().includes(searchTerm.toLowerCase()))
    const matchesCategory = selectedCategory === 'Todas' || producto.categoria === selectedCategory
    return matchesSearch && matchesCategory
  })

  const categorias = ['Todas', ...new Set(productos.map(p => p.categoria).filter(Boolean))]
  const categoriasProductos = [
    ...new Set([
      ...categoriasCatalogo.map((c) => c.nombre).filter(Boolean),
      ...productos.map((p) => p.categoria).filter(Boolean),
      ...(newProduct.categoria ? [newProduct.categoria] : [])
    ])
  ].sort((a, b) => a.localeCompare(b, 'es'))

  const ensureCategoriaGuardada = async (nombre) => {
    const clean = String(nombre || '').trim()
    if (!clean) return
    const exists = categoriasCatalogo.some((c) => c.nombre?.toLowerCase() === clean.toLowerCase())
      || productos.some((p) => p.categoria?.toLowerCase() === clean.toLowerCase())
    if (exists) return
    try {
      const saved = await saveCategoria({ nombre: clean, activa: true, color: '#6366f1', icono: '📦' }, companyId)
      setCategoriasCatalogo((prev) => [...prev, saved])
    } catch (err) {
      console.error('No se pudo guardar categoría nueva:', err)
    }
  }

  const generateBarcode = () => {
    // Generar código de barra aleatorio (EAN-13)
    const barcode = '7' + Math.floor(Math.random() * 100000000000).toString().padStart(11, '0')
    setNewProduct(prev => ({ ...prev, codigoBarra: barcode }))
  }

  /** Normaliza nombre para comparar duplicados (sin tildes, mayúsculas, espacios) */
  const normalizeNombreProducto = (nombre) =>
    String(nombre || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')

  /** true si ya existe otro producto con el mismo nombre (excluye excludeId al editar) */
  const nombreProductoDuplicado = (nombre, excludeId = null) => {
    const key = normalizeNombreProducto(nombre)
    if (!key) return false
    return productos.some((p) => {
      if (excludeId && p.id === excludeId) return false
      return normalizeNombreProducto(p.nombre) === key
    })
  }

  const handleAddProduct = async (e) => {
    e.preventDefault()
    if (savingProductRef.current) return
    if (!newProduct.nombre.trim()) {
      alert('El nombre del producto es requerido')
      return
    }
    if (nombreProductoDuplicado(newProduct.nombre, editingProductId)) {
      alert('Ya existe un producto con ese nombre. Usa un nombre distinto.')
      return
    }
    if (!newProduct.garantiaAcciones || newProduct.garantiaAcciones.length === 0) {
      alert('Por favor selecciona al menos una acción de garantía')
      return
    }

    savingProductRef.current = true
    setIsSavingProduct(true)

    // Snapshot: el modal se cierra ya; el guardado sigue en segundo plano
    const snap = {
      ...newProduct,
      presentaciones: (newProduct.presentaciones || []).map((p) => ({ ...p })),
      imagenes: (newProduct.imagenes || []).map((img) => ({ ...img })),
      tallas: (newProduct.tallas || []).map((t) => (typeof t === 'string' ? t : { ...t })),
      colores: (newProduct.colores || []).map((c) => (typeof c === 'string' ? c : { ...c })),
      garantiaAcciones: [...(newProduct.garantiaAcciones || [])],
    }
    const editingId = editingProductId
    const stockFinal = snap.ventaConInventario === 'Si'
      ? parseInt(snap.stockInicial) || 0
      : parseInt(snap.stock) || 0

    setShowNewProductModal(false)
    setShowMoreFields(false)
    setActiveTab('general')
    setEditingProductId(null)
    setNewProduct({ ...emptyProductForm })

    try {
      await ensureCategoriaGuardada(snap.categoria)
      if (editingId) {
        const productoAnterior = productos.find(p => p.id === editingId)
        let nuevoPrecio = parseFloat(snap.precioVenta) || parseFloat(snap.precio) || 0
        if (snap.presentaciones && snap.presentaciones.length > 0) {
          const presentacionUnidad = snap.presentaciones.find(p => p.presentacion === 'Unidad')
          const primeraPresentacion = presentacionUnidad || snap.presentaciones[0]
          if (primeraPresentacion && primeraPresentacion.precioVenta) {
            nuevoPrecio = parseFloat(primeraPresentacion.precioVenta) || nuevoPrecio
          }
        }

        let precioHistorial = productoAnterior?.precioHistorial || []
        if (productoAnterior && productoAnterior.precio !== nuevoPrecio) {
          precioHistorial = [
            ...precioHistorial,
            { precio: nuevoPrecio, fecha: getCurrentDateSync(), usuario: 'Admin' }
          ]
        }

        const presentacionesNormalizadas = (snap.presentaciones || []).map(p => ({
          ...p,
          precioUnitario: p.precioUnitario === '' ? 0 : (parseFloat(p.precioUnitario) || 0),
          precioVenta: parseFloat(p.precioVenta) || 0,
          cantidad: parseFloat(p.cantidad) || 0
        }))
        const imagenesLimpias = (snap.imagenes || []).map(img => ({
          id: img.id,
          preview: img.preview,
          nombre: img.nombre
        }))

        const storeIdSave = (!isEmpresaLocation(currentLocation) && currentLocation?.id) ? currentLocation.id : null
        const productoActualizado = {
          codigoInterno: snap.codigoInterno.trim() || `PROD-${editingId}`,
          codigoBarra: snap.codigoBarra.trim(),
          nombre: snap.nombre.trim(),
          categoria: snap.categoria,
          precio: nuevoPrecio,
          stock: stockFinal,
          vendidos: parseInt(snap.vendidos) || 0,
          estado: snap.estado,
          descripcion: snap.descripcion.trim(),
          stockMinimo: parseInt(snap.stockMinimo) || 0,
          ventaConInventario: snap.ventaConInventario,
          almacen: snap.almacen,
          unidad: snap.unidad,
          precioCompra: parseFloat(snap.precioCompra) || 0,
          precioVenta: parseFloat(snap.precioVenta) || 0,
          margen: parseFloat(snap.margen) || 0,
          imagenes: imagenesLimpias,
          precioHistorial,
          tallas: activateListedVariants(snap.tallas),
          colores: activateListedVariants(snap.colores),
          ...(storeIdSave ? {
            variantesConfigPorTienda: {
              ...(productoAnterior?.variantesConfigPorTienda || {}),
              [storeIdSave]: {
                tallas: activateListedVariants(snap.tallas),
                colores: activateListedVariants(snap.colores),
              },
            },
          } : {}),
          presentaciones: presentacionesNormalizadas,
          marca: snap.marca || '',
          impuesto: snap.impuesto || 'IGV',
          impuestoPorcentaje: snap.impuestoPorcentaje || 18,
          cualidad: snap.cualidad || 'MEDIBLE',
          afectacionImpuesto: snap.afectacionImpuesto || 'GRAVABLE',
          productoBolsaICBPER: snap.productoBolsaICBPER || 'No',
          trabajaTallaColor: snap.trabajaTallaColor || 'Si',
          garantiaMeses: parseInt(snap.garantiaMeses) || 12,
          garantiaDescripcion: snap.garantiaDescripcion || '',
          garantiaAcciones: snap.garantiaAcciones || ['reparar'],
          genero: snap.genero || '',
          edadMin: snap.edadMin != null ? String(snap.edadMin) : '',
          edadMax: snap.edadMax != null ? String(snap.edadMax) : '',
          especie: snap.especie || '',
          sexoAnimal: snap.sexoAnimal || ''
        }

        const productoActualizadoConId = await updateProducto(editingId, productoActualizado)
        setProductos(prev => prev.map(p => p.id === editingId ? { ...productoActualizadoConId, stock: stockFinal } : p))
      } else {
        let nuevoPrecio = parseFloat(snap.precioVenta) || parseFloat(snap.precio) || 0
        if (snap.presentaciones && snap.presentaciones.length > 0) {
          const presentacionUnidad = snap.presentaciones.find(p => p.presentacion === 'Unidad')
          const primeraPresentacion = presentacionUnidad || snap.presentaciones[0]
          if (primeraPresentacion && primeraPresentacion.precioVenta) {
            nuevoPrecio = parseFloat(primeraPresentacion.precioVenta) || nuevoPrecio
          }
        }

        const presentacionesNormalizadas = (snap.presentaciones || []).map(p => ({
          ...p,
          precioUnitario: p.precioUnitario === '' ? 0 : (parseFloat(p.precioUnitario) || 0),
          precioVenta: parseFloat(p.precioVenta) || 0,
          cantidad: parseFloat(p.cantidad) || 0
        }))
        const imagenesLimpias = (snap.imagenes || []).map(img => ({
          id: img.id,
          preview: img.preview,
          nombre: img.nombre
        }))

        const producto = {
          codigoInterno: snap.codigoInterno.trim() || '',
          codigoBarra: snap.codigoBarra.trim(),
          nombre: snap.nombre.trim(),
          categoria: snap.categoria,
          precio: nuevoPrecio,
          stock: stockFinal,
          vendidos: parseInt(snap.vendidos) || 0,
          estado: snap.estado,
          descripcion: snap.descripcion.trim(),
          stockMinimo: parseInt(snap.stockMinimo) || 0,
          ventaConInventario: snap.ventaConInventario,
          almacen: snap.almacen,
          unidad: snap.unidad,
          precioCompra: parseFloat(snap.precioCompra) || 0,
          precioVenta: parseFloat(snap.precioVenta) || 0,
          margen: parseFloat(snap.margen) || 0,
          imagenes: imagenesLimpias,
          precioHistorial: [{
            precio: nuevoPrecio,
            fecha: getCurrentDateSync(),
            usuario: 'Admin'
          }],
          tallas: activateListedVariants(snap.tallas),
          colores: activateListedVariants(snap.colores),
          presentaciones: presentacionesNormalizadas,
          marca: snap.marca || '',
          impuesto: snap.impuesto || 'IGV',
          impuestoPorcentaje: snap.impuestoPorcentaje || 18,
          cualidad: snap.cualidad || 'MEDIBLE',
          afectacionImpuesto: snap.afectacionImpuesto || 'GRAVABLE',
          productoBolsaICBPER: snap.productoBolsaICBPER || 'No',
          trabajaTallaColor: snap.trabajaTallaColor || 'Si',
          garantiaMeses: parseInt(snap.garantiaMeses) || 12,
          garantiaDescripcion: snap.garantiaDescripcion || '',
          garantiaAcciones: snap.garantiaAcciones || ['reparar'],
          genero: snap.genero || '',
          edadMin: snap.edadMin != null ? String(snap.edadMin) : '',
          edadMax: snap.edadMax != null ? String(snap.edadMax) : '',
          especie: snap.especie || '',
          sexoAnimal: snap.sexoAnimal || ''
        }

        const productoGuardado = await saveProducto(producto)
        if (stockFinal > 0) {
          try {
            await saveMovimientoKardex({
              productoId: productoGuardado.id,
              almacenId: snap.almacen || 'PRINCIPAL',
              tipo: 'Entrada',
              cantidad: stockFinal,
              motivo: 'Inventario Inicial',
              referencia: 'Alta de Producto',
              fecha: getCurrentDateSync().split('T')[0],
              lote: '',
              serie: '',
              vencimiento: ''
            })
            await updateStockAlmacen(productoGuardado.id, snap.almacen || 'PRINCIPAL', stockFinal)
          } catch (errorStock) {
            console.error('Error al registrar stock inicial en kardex:', errorStock)
          }
        }
        setProductos(prev => [...prev, productoGuardado])
      }
    } catch (error) {
      console.error('Error al guardar producto:', error)
      console.error('Detalles del error:', error.message, error.code)
      let errorMessage = 'Error al guardar el producto. Por favor, intenta nuevamente.'
      if (error.code === 'permission-denied') {
        errorMessage = 'Error: No tienes permisos para guardar productos. Verifica las reglas de seguridad de Firebase.'
      } else if (error.code === 'unavailable') {
        errorMessage = 'Error: Firebase no está disponible. Verifica tu conexión a internet.'
      } else if (error.message) {
        errorMessage = `Error: ${error.message}`
      }
      alert(errorMessage)
    } finally {
      savingProductRef.current = false
      setIsSavingProduct(false)
    }
  }

  const handleEditProduct = (producto) => {
    const storeId = (!isEmpresaLocation(currentLocation) && currentLocation?.id) ? currentLocation.id : null
    const resolved = storeId
      ? resolveTallasColoresTienda(producto, storeId, producto.stockVariantesTienda || [])
      : { tallas: producto.tallas || [], colores: producto.colores || [] }

    setNewProduct({
      codigoInterno: producto.codigoInterno || '',
      codigoInternoModo: producto.codigoInterno ? 'Manual' : 'Automático',
      codigoBarra: producto.codigoBarra || '',
      nombre: producto.nombre || '',
      descripcion: producto.descripcion || '',
      categoria: producto.categoria || 'Estándar',
      stockMinimo: producto.stockMinimo || 0,
      ventaConInventario: producto.ventaConInventario || 'Si',
      stockInicial: producto.stock || 0,
      almacen: producto.almacen || 'PRINCIPAL',
      precio: producto.precio || 0,
      stock: producto.stock || 0,
      vendidos: producto.vendidos || 0,
      estado: producto.estado || 'Activo',
      unidad: producto.unidad || 'Unidad',
      precioCompra: producto.precioCompra || 0,
      precioVenta: producto.precioVenta || producto.precio || 0,
      margen: producto.margen || 0,
      imagenes: producto.imagenes || [],
      tallas: activateListedVariants(resolved.tallas),
      colores: activateListedVariants(resolved.colores),
      nuevaTalla: '',
      nuevoColor: '',
      nuevoColorNombre: '',
      costoUnitario: producto.costoUnitario || 0,
      presentaciones: (producto.presentaciones && producto.presentaciones.length > 0) 
        ? producto.presentaciones.map(p => ({
            ...p,
            precioUnitario: (p.precioUnitario === 0 || p.precioUnitario === null || p.precioUnitario === undefined) ? '' : p.precioUnitario
          }))
        : [{ presentacion: 'Unidad', cantidad: 1, precioUnitario: '', precioVenta: 0 }],
      mostrarStockEmbalaje: producto.mostrarStockEmbalaje || '',
      marca: producto.marca || '',
      impuesto: producto.impuesto || 'IGV',
      impuestoPorcentaje: producto.impuestoPorcentaje || 18,
      cualidad: producto.cualidad || 'MEDIBLE',
      afectacionImpuesto: producto.afectacionImpuesto || 'GRAVABLE',
      productoBolsaICBPER: producto.productoBolsaICBPER || 'No',
      trabajaTallaColor: producto.trabajaTallaColor || 'Si',
      garantiaMeses: producto.garantiaMeses || 12,
      garantiaDescripcion: producto.garantiaDescripcion || '',
      garantiaAcciones: producto.garantiaAcciones || (producto.garantiaAccion ? [producto.garantiaAccion] : ['reparar']),
      genero: producto.genero || 'Unisex',
      edadMin: producto.edadMin != null ? String(producto.edadMin) : '',
      edadMax: producto.edadMax != null ? String(producto.edadMax) : '',
      especie: producto.especie || '',
      sexoAnimal: producto.sexoAnimal || ''
    })
    setEditingProductId(producto.id)
    setShowNewProductModal(true)
    setActiveTab('general')
  }

  // Función para actualizar el historial cuando se guarda un producto editado
  const updatePriceHistory = (productoId, nuevoPrecio) => {
    setProductos(prevProductos => {
      return prevProductos.map(p => {
        if (p.id === productoId) {
          const precioAnterior = p.precio
          if (precioAnterior !== nuevoPrecio) {
            return {
              ...p,
              precioHistorial: [
                ...(p.precioHistorial || [{
                  precio: precioAnterior,
                  fecha: getCurrentDateSync(),
                  usuario: 'Admin'
                }]),
                {
                  precio: nuevoPrecio,
                  fecha: getCurrentDateSync(),
                  usuario: 'Admin'
                }
              ]
            }
          }
        }
        return p
      })
    })
  }

  const handleDuplicateProduct = async (producto) => {
    try {
      let nombreCopia = `${producto.nombre} (Copia)`
      let n = 2
      while (nombreProductoDuplicado(nombreCopia)) {
        nombreCopia = `${producto.nombre} (Copia ${n})`
        n += 1
        if (n > 50) {
          alert('No se pudo generar un nombre único para la copia.')
          return
        }
      }

      const baseNum = String(producto.numeroMostrar ?? producto.numeroProducto ?? '')
        .replace(/C+$/i, '')
      const idVisual = baseNum ? `${baseNum}C` : 'C'
      const storeId = (!isEmpresaLocation(currentLocation) && currentLocation?.id)
        ? currentLocation.id
        : (producto.tiendaId || producto.almacen || defaultStoreId || '')

      const {
        id: _omitId,
        createdAt: _c,
        updatedAt: _u,
        stockVariantesTienda: _sv,
        almacenesConRegistro: _ar,
        numeroMostrar: _nm,
        ordenLlegadaTienda: _ol,
        numeroProductoGlobal: _npg,
        ...rest
      } = producto

      const creado = await saveProducto({
        ...rest,
        nombre: nombreCopia,
        codigoInterno: producto.codigoInterno
          ? `${producto.codigoInterno}-COPY`
          : undefined,
        codigoBarra: '',
        vendidos: 0,
        stock: 0,
        stockActual: 0,
        imagenes: producto.imagenes ? [...producto.imagenes] : [],
        precioHistorial: [{
          precio: producto.precio,
          fecha: getCurrentDateSync(),
          usuario: 'Admin'
        }],
        esCopia: true,
        origenProductoId: producto.id,
        idVisual,
        tiendaId: storeId || null,
        almacen: storeId || producto.almacen || 'PRINCIPAL',
        // Copia = documento independiente; tallas/colores activos de esta tienda
        variantesConfigPorTienda: storeId ? {
          [storeId]: {
            tallas: (producto.tallas || []).map(t =>
              typeof t === 'string' ? { nombre: t, seleccionado: true } : { ...t, seleccionado: !!t.seleccionado }
            ),
            colores: (producto.colores || []).map(c =>
              typeof c === 'string' ? { nombre: c, hex: '#000000', seleccionado: true } : { ...c, seleccionado: !!c.seleccionado }
            ),
          },
        } : (producto.variantesConfigPorTienda || {}),
      }, companyId)

      setProductos(prev => [...prev, {
        ...creado,
        numeroMostrar: idVisual,
        stock: 0,
        stockVariantesTienda: [],
        almacenesConRegistro: storeId ? [storeId] : [],
      }])
      alert(`Copia creada con ID ${idVisual}. Puedes eliminarla sin afectar el producto original.`)
    } catch (error) {
      console.error('Error al duplicar producto:', error)
      alert('Error al crear la copia. Por favor, intenta nuevamente.')
    }
  }

  const handleDeleteProduct = async (productoId) => {
    const producto = productos.find(p => p.id === productoId)
    const storeId = (!isEmpresaLocation(currentLocation) && currentLocation?.id)
      ? currentLocation.id
      : null

    // Copia (ID …C): borrar documento completo — no toca el original
    // Producto compartido en vista tienda: solo quitar stock de ESTA tienda
    const esCopia = !!(producto?.esCopia || producto?.origenProductoId || String(producto?.idVisual || producto?.numeroMostrar || '').endsWith('C'))

    const msg = esCopia || !storeId
      ? '¿Está seguro de que desea eliminar este producto?'
      : '¿Quitar este producto solo de esta tienda? El catálogo en otras tiendas no se borrará.'

    if (!window.confirm(msg)) return

    try {
      if (esCopia || !storeId) {
        await deleteProducto(productoId, companyId)
        setProductos(productos.filter(p => p.id !== productoId))
      } else {
        // Borrado local de tienda: eliminar stock_almacen de esta tienda
        const stocks = await getStockAlmacen(storeId, companyId)
        const mine = (stocks || []).filter(s => String(s.productoId) === String(productoId))
        for (const s of mine) {
          const qty = parseFloat(s.cantidad) || 0
          if (qty !== 0) {
            await updateStockAlmacen(
              productoId,
              storeId,
              s.variantId || 'UNICO',
              -qty,
              companyId,
              { talla: s.talla, color: s.color, presentacion: s.presentacion }
            )
          }
        }
        // Si el producto “pertenecía” solo a esta tienda, sí borrar doc
        const tiendaProd = producto?.tiendaId || producto?.almacen
        if (tiendaProd && String(tiendaProd) === String(storeId)) {
          await deleteProducto(productoId, companyId)
        }
        setProductos(productos.filter(p => {
          if (p.id !== productoId) return true
          // ocultar en esta tienda
          return false
        }))
      }
    } catch (error) {
      console.error('Error al eliminar producto:', error)
      alert('Error al eliminar el producto. Por favor, intenta nuevamente.')
    }
  }

  const addNuevaPresentacion = () => {
    setNewProduct(prev => ({
      ...prev,
      presentaciones: [...prev.presentaciones, { presentacion: 'Unidad', cantidad: 1, precioUnitario: '', precioVenta: 0 }]
    }))
  }

  const addNuevaUnidadMedida = () => {
    setShowNewUnitModal(true)
  }

  const handleNewUnitChange = (e) => {
    const { name, value } = e.target
    setNewUnit(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleConfirmNewUnit = async () => {
    if (!newUnit.nombre.trim() || !newUnit.abreviatura.trim()) {
      alert('El nombre y la abreviatura son requeridos')
      return
    }
    
    if (!newUnit.cantidad || parseFloat(newUnit.cantidad) <= 0) {
      alert('La cantidad debe ser mayor a 0')
      return
    }
    
    try {
      // Guardar la nueva unidad en Firestore
      const unidadGuardada = await saveUnidadMedida({
        nombre: newUnit.nombre.trim(),
        abreviatura: newUnit.abreviatura.trim(),
        valor_posicional: parseFloat(newUnit.cantidad) || 1,
        presentacion: newUnit.presentacion === 'SI'
      })
      
      // Actualizar el estado local con la nueva unidad
      setUnidadesMedida([...unidadesMedida, unidadGuardada])
      
      alert('Unidad de medida guardada exitosamente')
      
      // Resetear formulario y cerrar modal
      setNewUnit({
        nombre: '',
        abreviatura: '',
        cantidad: '',
        presentacion: 'SI'
      })
      setShowNewUnitModal(false)
    } catch (error) {
      console.error('Error al guardar unidad de medida:', error)
      alert('Error al guardar la unidad de medida. Por favor, intenta nuevamente.')
    }
  }

  const handleCancelNewUnit = () => {
    setNewUnit({
      nombre: '',
      abreviatura: '',
      cantidad: '',
      presentacion: 'SI'
    })
    setShowNewUnitModal(false)
  }

  const handleConfirmNewBrand = () => {
    if (!newBrand.trim()) {
      alert('Por favor ingrese un nombre de marca')
      return
    }
    
    const marcaNombre = newBrand.trim()
    if (!marcas.includes(marcaNombre)) {
      setMarcas([...marcas, marcaNombre])
      setNewProduct(prev => ({ ...prev, marca: marcaNombre }))
      setNewBrand('')
      setShowNewBrandModal(false)
    } else {
      alert('Esta marca ya existe')
    }
  }

  // Función para obtener el multiplicador según la presentación
  const getMultiplicadorPresentacion = (presentacion) => {
    // Primero buscar en las unidades guardadas en Firestore
    const unidadGuardada = unidadesMedida.find(u => u.nombre === presentacion)
    if (unidadGuardada && (unidadGuardada.valor_posicional || unidadGuardada.cantidad)) {
      return parseFloat(unidadGuardada.valor_posicional || unidadGuardada.cantidad) || 1
    }
    
    // Si no está en las unidades guardadas, usar valores predeterminados
    switch (presentacion) {
      case 'Unidad':
        return 1
      case 'Docena':
        return 12
      case 'Ciento':
        return 100
      case 'Millar':
        return 1000
      case 'Caja':
        return 1 // Se usará la cantidad si está definida
      default:
        return 1
    }
  }

  // Función para obtener la cantidad según la presentación
  const getCantidadPresentacion = (presentacion) => {
    // Primero buscar en las unidades guardadas en Firestore
    const unidadGuardada = unidadesMedida.find(u => u.nombre === presentacion)
    if (unidadGuardada && (unidadGuardada.valor_posicional || unidadGuardada.cantidad)) {
      return parseFloat(unidadGuardada.valor_posicional || unidadGuardada.cantidad) || 1
    }
    
    // Si no está en las unidades guardadas, usar valores predeterminados
    switch (presentacion) {
      case 'Unidad':
        return 1
      case 'Docena':
        return 12
      case 'Ciento':
        return 100
      case 'Millar':
        return 1000
      case 'Caja':
        return 1 // Para Caja, mantener la cantidad manual
      default:
        return 1
    }
  }

  const updatePresentacion = (index, field, value) => {
    setNewProduct(prev => {
      const updated = [...prev.presentaciones]
      const presentacion = updated[index]
      
      // Si se actualiza precioUnitario, calcular automáticamente precioVenta
      if (field === 'precioUnitario') {
        const precioUnitario = parseFloat(value) || 0
        const multiplicador = presentacion.presentacion === 'Caja' && presentacion.cantidad > 0
          ? presentacion.cantidad
          : getMultiplicadorPresentacion(presentacion.presentacion)
        const precioVenta = precioUnitario * multiplicador
        
        updated[index] = { 
          ...presentacion, 
          precioUnitario: value === '' ? '' : precioUnitario,
          precioVenta: precioVenta
        }
        
        // Si es la presentación "Unidad" o la primera, actualizar también el precio principal
        if (presentacion.presentacion === 'Unidad' || index === 0) {
          return {
            ...prev,
            presentaciones: updated,
            precio: precioVenta,
            precioVenta: precioVenta
          }
        }
      } 
      // Si se cambia la presentación y hay precioUnitario, recalcular precioVenta
      else if (field === 'presentacion') {
        // Actualizar automáticamente la cantidad según el valor posicional de la presentación
        const nuevaCantidad = value === 'Caja' 
          ? presentacion.cantidad // Para Caja, mantener la cantidad manual
          : getCantidadPresentacion(value)
        
        const precioUnitario = parseFloat(presentacion.precioUnitario) || 0
        const multiplicador = value === 'Caja' && nuevaCantidad > 0
          ? nuevaCantidad
          : getMultiplicadorPresentacion(value)
        const precioVenta = precioUnitario * multiplicador
        
        updated[index] = { 
          ...presentacion, 
          presentacion: value,
          cantidad: nuevaCantidad,
          precioVenta: precioVenta
        }
        
        // Si es la presentación "Unidad" o la primera, actualizar también el precio principal
        if (value === 'Unidad' || index === 0) {
          return {
            ...prev,
            presentaciones: updated,
            precio: precioVenta,
            precioVenta: precioVenta
          }
        }
      }
      // Si se cambia la cantidad y es Caja, recalcular precioVenta
      else if (field === 'cantidad' && presentacion.presentacion === 'Caja') {
        const precioUnitario = parseFloat(presentacion.precioUnitario) || 0
        const cantidad = parseFloat(value) || 0
        const precioVenta = precioUnitario * cantidad
        
        updated[index] = { 
          ...presentacion, 
          cantidad: cantidad,
          precioVenta: precioVenta
        }
      }
      else {
        updated[index] = { ...presentacion, [field]: value }
      }
      
      return { ...prev, presentaciones: updated }
    })
  }

  const removePresentacion = (index) => {
    if (newProduct.presentaciones.length > 1) {
      setNewProduct(prev => ({
        ...prev,
        presentaciones: prev.presentaciones.filter((_, i) => i !== index)
      }))
    }
  }

  const handleAddTalla = () => {
    if (!newProduct.nuevaTalla.trim()) {
      alert('Por favor ingrese una talla')
      return
    }
    const tallaNombre = newProduct.nuevaTalla.trim().toUpperCase()
    if (!newProduct.tallas.find(t => t.nombre === tallaNombre)) {
      setNewProduct(prev => ({
        ...prev,
        tallas: [...prev.tallas, { nombre: tallaNombre, seleccionado: true }],
        nuevaTalla: ''
      }))
    } else {
      alert('Esta talla ya existe')
    }
  }

  const handleAddColor = () => {
    if (!newProduct.nuevoColorNombre.trim()) {
      alert('Por favor ingrese un nombre de color')
      return
    }
    const colorNombre = newProduct.nuevoColorNombre.trim().toUpperCase()
    const colorHex = newProduct.nuevoColor || '#000000'
    
    if (!newProduct.colores.find(c => c.nombre === colorNombre)) {
      setNewProduct(prev => ({
        ...prev,
        colores: [...prev.colores, { nombre: colorNombre, hex: colorHex, seleccionado: true }],
        nuevoColor: '',
        nuevoColorNombre: ''
      }))
    } else {
      alert('Este color ya existe')
    }
  }

  const handleToggleTalla = (tallaNombre) => {
    // Seleccionar/deseleccionar la talla
    setNewProduct(prev => ({
      ...prev,
      tallas: prev.tallas.map(t =>
        t.nombre === tallaNombre ? { ...t, seleccionado: !t.seleccionado } : t
      )
    }))
  }

  const handleRemoveTalla = (tallaNombre) => {
    // Eliminar la talla de la lista
    setNewProduct(prev => ({
      ...prev,
      tallas: prev.tallas.filter(t => t.nombre !== tallaNombre)
    }))
  }

  const handleRemoveColor = (colorNombre) => {
    // Eliminar el color de la lista
    setNewProduct(prev => ({
      ...prev,
      colores: prev.colores.filter(c => c.nombre !== colorNombre)
    }))
  }

  const handleToggleColor = (colorNombre) => {
    setNewProduct(prev => ({
      ...prev,
      colores: prev.colores.map(c =>
        c.nombre === colorNombre ? { ...c, seleccionado: !c.seleccionado } : c
      )
    }))
  }

  const getColorHex = (colorName) => {
    const colorMap = {
      'BLANCO': '#FFFFFF',
      'NEGRO': '#000000',
      'ROJO': '#FF0000',
      'AZUL': '#0000FF',
      'VERDE': '#00FF00',
      'AMARILLO': '#FFFF00',
      'ROSADO': '#FF69B4',
      'NARANJA': '#FFA500',
      'MORADO': '#800080',
      'LILA': '#C8A2C8',
      'CELESTE': '#87CEEB',
      'DORADO': '#FFD700',
      'PLATA': '#C0C0C0',
      'GRIS': '#808080',
      'BEIGE': '#F5F5DC',
      'CREMA': '#FFFDD0',
      'CORAL': '#FF7F50',
      'FUCSIA': '#FF00FF',
      'PIEL': '#FDBE87',
      'PERLA': '#F8F6F0',
      'CROMADA': '#C0C0C0',
      'TRANSPARENTE': '#FFFFFF',
      'PLOMO': '#808080',
      'PLOMO AZULADO': '#708090',
      'AMARILLO NEON': '#FFFF00',
      'MIXTO': '#808080',
      'GRAFITO': '#2F4F4F',
      'MOSTAZA': '#FFDB58',
      'CARTON': '#D2B48C',
      'ORD ROSA': '#FFB6C1',
      'CÁLIDO AMARILLO': '#FFD700',
      'VIOLETA': '#8A2BE2'
    }
    return colorMap[colorName.toUpperCase()] || '#000000'
  }

  const fileInputRef = useRef(null)

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files)
    const validFiles = files.filter(file => {
      const isValidType = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'].includes(file.type)
      const isValidSize = file.size <= 5 * 1024 * 1024 // 5MB
      return isValidType && isValidSize
    })

    if (validFiles.length !== files.length) {
      alert('Algunos archivos no son válidos. Solo se permiten JPG, PNG, GIF y máximo 5MB por archivo.')
    }

    validFiles.forEach(file => {
      const reader = new FileReader()
      reader.onloadend = () => {
        setNewProduct(prev => ({
          ...prev,
          imagenes: [...prev.imagenes, {
            id: Date.now() + Math.random(),
            preview: reader.result, // data-URL temporal; al guardar se sube a Storage
            nombre: file.name
          }]
        }))
      }
      reader.readAsDataURL(file)
    })

    // Limpiar el input para permitir seleccionar el mismo archivo nuevamente
    e.target.value = ''
  }

  const handleRemoveImage = (imageId) => {
    setNewProduct(prev => ({
      ...prev,
      imagenes: prev.imagenes.filter(img => img.id !== imageId)
    }))
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    
    const files = Array.from(e.dataTransfer.files)
    const imageFiles = files.filter(file => file.type.startsWith('image/'))
    
    if (imageFiles.length > 0) {
      const event = {
        target: {
          files: imageFiles
        }
      }
      handleImageUpload(event)
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setNewProduct(prev => {
      const updated = {
        ...prev,
        [name]: value
      }
      
      // Calcular margen automáticamente si cambian precio de compra o venta
      if (name === 'precioCompra' || name === 'precioVenta') {
        const precioCompra = parseFloat(name === 'precioCompra' ? value : prev.precioCompra) || 0
        const precioVenta = parseFloat(name === 'precioVenta' ? value : prev.precioVenta) || 0
        if (precioCompra > 0) {
          updated.margen = ((precioVenta - precioCompra) / precioCompra * 100).toFixed(2)
        } else {
          updated.margen = 0
        }
      }
      
      return updated
    })
  }
  const totalProductos = productos.length
  const productosActivos = productos.filter(p => p.estado === 'Activo').length
  const totalStock = productos.reduce((sum, p) => sum + p.stock, 0)
  const totalVendidos = productos.reduce((sum, p) => sum + p.vendidos, 0)
  const valorInventario = productos.reduce((sum, p) => sum + (p.precio * p.stock), 0)

  const getEstadoColor = (estado) => {
    switch (estado) {
      case 'Activo':
        return 'bg-green-100 text-green-800'
      case 'Inactivo':
        return 'bg-gray-100 text-gray-800'
      case 'Agotado':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getCategoriaColor = (categoria) => {
    const key = String(categoria || '').toLowerCase()
    if (key.includes('premium') || key.includes('carta')) return 'bg-purple-100 text-purple-800'
    if (key.includes('enterprise') || key.includes('men')) return 'bg-blue-100 text-blue-800'
    if (key.includes('básico') || key.includes('basico') || key.includes('jugo') || key.includes('gaseosa')) return 'bg-yellow-100 text-yellow-800'
    if (key.includes('almuerzo') || key.includes('desayuno')) return 'bg-orange-100 text-orange-800'
    return 'bg-primary-100 text-primary-800'
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Cargando productos...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Productos</h1>

        </div>
        <div className="flex items-center space-x-3 mt-4 sm:mt-0">
          <button 
            onClick={() => setShowColumnsModal(true)}
            className="bg-green-600 hover:bg-green-700 text-white w-10 h-10 rounded-lg flex items-center justify-center transition-colors"
            title="Columnas"
          >
            <Columns size={20} />
          </button>
          <button 
            onClick={() => {
              setEditingProductId(null)
              setNewProduct({
                codigoInterno: '',
                codigoInternoModo: 'Automático',
                codigoBarra: '',
                nombre: '',
                descripcion: '',
                categoria: 'Estándar',
                stockMinimo: 0,
                ventaConInventario: 'Si',
                stockInicial: 0,
                almacen: 'PRINCIPAL',
                precio: 0,
                stock: 0,
                vendidos: 0,
                estado: 'Activo',
                unidad: 'Unidad',
                precioCompra: 0,
                precioVenta: 0,
                margen: 0,
                imagenes: [],
                tallas: [],
                colores: [],
                nuevaTalla: '',
                nuevoColor: '',
                nuevoColorNombre: '',
                costoUnitario: 0,
                presentaciones: [{ presentacion: 'Unidad', cantidad: 1, precioUnitario: '', precioVenta: 0 }],
                mostrarStockEmbalaje: '',
                marca: '',
                impuesto: 'IGV',
                impuestoPorcentaje: 18,
                cualidad: 'MEDIBLE',
                afectacionImpuesto: 'GRAVABLE',
                productoBolsaICBPER: 'No',
                trabajaTallaColor: 'Si'
              })
              setShowNewProductModal(true)
              setActiveTab('general')
              setShowMoreFields(false)
            }}
            className="bg-primary-600 hover:bg-primary-700 text-white w-10 h-10 rounded-lg flex items-center justify-center transition-colors"
            title="Nuevo Producto"
          >
            <Plus size={20} />
          </button>
        </div>
      </div>

      {/* Stats */}
      <div ref={statsRef} className="flex flex-wrap gap-8 mb-8">
        {[
          { key: 'total', label: 'PRODUCTO', value: totalProductos, icon: Package, color: 'text-primary-600', bg: 'bg-primary-50', border: 'border-primary-100' },
          { key: 'activos', label: 'ACTIVOS', value: productosActivos, icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' },
          { key: 'stock', label: 'STOCK', value: totalStock, icon: Package, color: 'text-secondary-600', bg: 'bg-secondary-50', border: 'border-secondary-100' },
          { key: 'vendidos', label: 'VENDIDOS', value: totalVendidos, icon: ShoppingCart, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100' },
          { key: 'valor', label: 'VALOR', value: formatCurrency(valorInventario), icon: DollarSign, color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100' },
        ].map((stat, index, arr) => (
          <div
            key={stat.key}
            className="relative cursor-pointer group"
            onClick={(e) => {
              e.stopPropagation();
              toggleStat(stat.key);
            }}
          >
            {/* Icon and label container */}
            <div className="flex flex-col items-center gap-1">
              <div className={`p-3 rounded-2xl border ${stat.bg} ${stat.border} ${stat.color} shadow-sm hover:shadow-md transition-all`}>
                <stat.icon size={22} />
              </div>
              <span className="text-[10px] font-medium text-gray-500 uppercase tracking-wider">{stat.label}</span>
            </div>
            
            {/* Popover on click */}
            <div className={`absolute top-full ${index === 0 ? 'left-0' : index === arr.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'} mt-2 z-50 transition-opacity duration-200 ${activeStat === stat.key ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
              <div className={`absolute top-0 ${index === 0 ? 'left-5' : index === arr.length - 1 ? 'right-5' : 'left-1/2 -translate-x-1/2'} -mt-1 w-2 h-2 bg-slate-800 rotate-45`}></div>
              <div className="relative bg-slate-800 text-white text-xs rounded-xl px-4 py-2.5 text-center shadow-xl whitespace-nowrap">
                <p className="font-medium text-slate-300 uppercase tracking-wider text-[10px]">{stat.label}</p>
                <p className="text-xl font-bold leading-tight">{stat.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Search and Filters */}
      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Buscar productos..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent w-full"
            />
          </div>
          <div className="flex space-x-2">
            <select 
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              {categorias.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b-2 border-gray-200">
                {visibleColumns.acciones && (
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Acciones
                  </th>
                )}
                {visibleColumns.id && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    ID
                  </th>
                )}
                {visibleColumns.imagenes && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Imágenes
                  </th>
                )}
                {visibleColumns.nombre && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Nombre del Producto
                  </th>
                )}
                {visibleColumns.descripcion && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Descripción
                  </th>
                )}
                {visibleColumns.categoria && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Categoría
                  </th>
                )}
                {visibleColumns.precio && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Precio
                  </th>
                )}
                {visibleColumns.stock && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Stock
                  </th>
                )}
                {visibleColumns.vendidos && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Vendidos
                  </th>
                )}
                {visibleColumns.estado && (
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Estado
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredProductos.length === 0 ? (
                <tr>
                  <td colSpan={Object.values(visibleColumns).filter(v => v).length} className="px-6 py-8 text-center text-gray-500">
                    No se encontraron productos
                  </td>
                </tr>
              ) : (
                filteredProductos.map((producto) => (
                  <tr key={producto.id} className="hover:bg-gray-50 transition-colors border-b border-gray-100">
                    {visibleColumns.acciones && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center justify-center space-x-2">
                          <button 
                            onClick={() => handleEditProduct(producto)}
                            className="text-primary-600 hover:text-primary-900 p-2 hover:bg-primary-50 rounded-lg transition-colors"
                            title="Editar"
                          >
                            <Edit size={18} />
                          </button>
                          <button 
                            onClick={() => handleDuplicateProduct(producto)}
                            className="text-blue-600 hover:text-blue-900 p-2 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Duplicar"
                          >
                            <Copy size={18} />
                          </button>
                          <button 
                            onClick={() => handleDeleteProduct(producto.id)}
                            className="text-red-600 hover:text-red-900 p-2 hover:bg-red-50 rounded-lg transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    )}
                    {visibleColumns.id && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {producto.numeroMostrar ?? (producto.numeroProducto ?? producto.id)}
                        </div>
                      </td>
                    )}
                    {visibleColumns.imagenes && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {producto.imagenes && producto.imagenes.length > 0 ? (
                            <div className="flex -space-x-2">
                              {producto.imagenes.slice(0, 3).map((imagen, index) => (
                                <div
                                  key={imagen.id || index}
                                  onClick={() => {
                                    setSelectedImageProduct(producto)
                                    setSelectedImageIndex(index)
                                    setShowImageModal(true)
                                  }}
                                  className="w-10 h-10 rounded-lg border-2 border-white overflow-hidden bg-gray-100 cursor-pointer hover:opacity-80 transition-opacity"
                                  title={`${imagen.nombre || 'Imagen'} - Click para ver detalles`}
                                >
                                  <img
                                    src={imagen.preview || imagen}
                                    alt={imagen.nombre || `Imagen ${index + 1}`}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      e.target.style.display = 'none'
                                    }}
                                  />
                                </div>
                              ))}
                              {producto.imagenes.length > 3 && (
                                <div 
                                  onClick={() => {
                                    setSelectedImageProduct(producto)
                                    setSelectedImageIndex(0)
                                    setShowImageModal(true)
                                  }}
                                  className="w-10 h-10 rounded-lg border-2 border-white bg-gray-200 flex items-center justify-center text-xs font-medium text-gray-600 cursor-pointer hover:bg-gray-300 transition-colors"
                                  title="Ver todas las imágenes"
                                >
                                  +{producto.imagenes.length - 3}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="w-10 h-10 rounded-lg border-2 border-gray-200 bg-gray-100 flex items-center justify-center">
                              <ImageIcon className="text-gray-400" size={20} />
                            </div>
                          )}
                        </div>
                      </td>
                    )}
                    {visibleColumns.nombre && (
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">{producto.nombre}</div>
                        {!visibleColumns.descripcion && (
                          <div className="text-xs text-gray-500 mt-1 max-w-xs truncate">{producto.descripcion}</div>
                        )}
                      </td>
                    )}
                    {visibleColumns.descripcion && (
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900 max-w-xs">{producto.descripcion}</div>
                      </td>
                    )}
                    {visibleColumns.categoria && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 text-xs font-medium rounded-full ${getCategoriaColor(producto.categoria)}`}>
                          {producto.categoria}
                        </span>
                      </td>
                    )}
                    {visibleColumns.precio && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-semibold text-gray-900">
                          {formatCurrency(producto.precio)}
                        </div>
                      </td>
                    )}
                    {visibleColumns.stock && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <div className="flex items-center">
                            <span className={`text-sm font-semibold ${producto.stock < 20 ? 'text-red-600' : producto.stock < 50 ? 'text-yellow-600' : 'text-green-600'}`}>
                              {producto.stock}
                            </span>
                            <span className="text-xs text-gray-500 ml-1">unid.</span>
                          </div>
                          {(() => {
                            const tSel = (producto.tallas || []).filter((t) => typeof t === 'string' || t?.seleccionado)
                            const cSel = (producto.colores || []).filter((c) => typeof c === 'string' || c?.seleccionado)
                            const configuradas = tSel.length && cSel.length
                              ? tSel.length * cSel.length
                              : (tSel.length || cSel.length || 0)
                            const split = (producto.stockVariantesTienda || []).filter((s) =>
                              (parseFloat(s.cantidad) || 0) > 0 && (s.talla || s.color)
                            )
                            const n = split.length > 1 ? split.length : configuradas
                            if (!n) return null
                            const tNames = tSel.map((t) => (typeof t === 'string' ? t : t.nombre)).filter(Boolean)
                            const cNames = cSel.map((c) => (typeof c === 'string' ? c : c.nombre)).filter(Boolean)
                            return (
                            <span
                              className="text-xs text-teal-600 mt-0.5"
                              title={[tNames.join(', '), cNames.join(', ')].filter(Boolean).join(' × ') || undefined}
                            >
                              {n} variante{n !== 1 ? 's' : ''}
                            </span>
                            )
                          })()}
                        </div>
                      </td>
                    )}
                    {visibleColumns.vendidos && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{producto.vendidos}</div>
                      </td>
                    )}
                    {visibleColumns.estado && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 text-xs font-medium rounded-full ${getEstadoColor(producto.estado)}`}>
                          {producto.estado}
                        </span>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Columnas */}
      {showColumnsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header del Modal */}
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Configurar Columnas</h2>
              <button
                onClick={() => setShowColumnsModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Contenido del Modal */}
            <div className="px-6 py-4 overflow-y-auto flex-1">
              <div className="mb-4">
                <p className="text-sm text-gray-600">Selecciona las columnas que deseas mostrar en la tabla</p>
              </div>
              
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-4 pb-2 border-b border-gray-200 font-semibold text-sm text-gray-700">
                  <div>Columna</div>
                  <div className="text-center">Activo</div>
                  <div className="text-center">Mostrar</div>
                </div>
                
                {allColumns.map((column) => {
                  const isRequired = column.required
                  return (
                    <div 
                      key={column.key} 
                      className="grid grid-cols-3 gap-4 py-3 border-b border-gray-100 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center">
                        <span className={`text-sm ${isRequired ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
                          {column.label}
                          {isRequired && <span className="text-red-500 ml-1">*</span>}
                        </span>
                      </div>
                      <div className="flex items-center justify-center">
                        <input
                          type="checkbox"
                          checked={visibleColumns[column.key] || false}
                          disabled={isRequired}
                          onChange={() => handleToggleColumn(column.key)}
                          className={`w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500 ${
                            isRequired ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        />
                      </div>
                      <div className="flex items-center justify-center">
                        <input
                          type="checkbox"
                          checked={visibleColumns[column.key] || false}
                          disabled={isRequired}
                          onChange={() => handleToggleColumn(column.key)}
                          className={`w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500 ${
                            isRequired ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Footer del Modal */}
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end space-x-3">
              <button
                onClick={() => setShowColumnsModal(false)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-colors font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => setShowColumnsModal(false)}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-medium"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Nuevo Producto */}
      {showNewProductModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header del Modal */}
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">
                {editingProductId ? 'Editar producto:' : 'Datos del producto:'}
              </h2>
              <button
                onClick={() => {
                  setShowNewProductModal(false)
                  setActiveTab('general')
                  setShowMoreFields(false)
                  setEditingProductId(null)
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Tabs */}
            <div className="border-b border-gray-200 px-6">
              <div className="flex space-x-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('general')}
                  className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                    activeTab === 'general'
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Datos generales
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('precios')}
                  className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                    activeTab === 'precios'
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Unidades y precios
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('garantia')}
                  className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                    activeTab === 'garantia'
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Garantía
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('imagenes')}
                  className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                    activeTab === 'imagenes'
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Imágenes
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tallas')}
                  className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                    activeTab === 'tallas'
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Tallas y Colores
                </button>
              </div>
            </div>

            {/* Contenido del Modal */}
            <form onSubmit={handleAddProduct} className="px-6 py-4 overflow-y-auto flex-1">
              {/* Tab: Datos generales */}
              {activeTab === 'general' && (
                <div className="space-y-4">
                  {/* Código Interno */}
                  <div>
                    <div className="flex justify-between items-center mb-1 gap-3">
                      <label className="block text-sm font-medium text-gray-700">
                        Código interno (SKU)
                      </label>
                      <div
                        className="inline-flex items-center rounded-full border border-gray-200 bg-gray-100 p-0.5 shrink-0"
                        role="group"
                        aria-label="Modo SKU"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setNewProduct((p) => ({ ...p, codigoInternoModo: 'Manual' }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold leading-none transition-colors ${
                            newProduct.codigoInternoModo !== 'Automático'
                              ? 'bg-white text-gray-900 shadow-sm'
                              : 'text-gray-500 hover:text-gray-700'
                          }`}
                        >
                          Manual
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNewProduct((p) => ({ ...p, codigoInternoModo: 'Automático' }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold leading-none transition-colors ${
                            newProduct.codigoInternoModo === 'Automático'
                              ? 'bg-primary-500 text-white shadow-sm'
                              : 'text-gray-500 hover:text-gray-700'
                          }`}
                        >
                          Automático
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      name="codigoInterno"
                      value={newProduct.codigoInterno}
                      onChange={handleInputChange}
                      readOnly={newProduct.codigoInternoModo === 'Automático'}
                      className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                        newProduct.codigoInternoModo === 'Automático' ? 'bg-gray-50 text-gray-500' : ''
                      }`}
                      placeholder="Código interno del producto"
                    />
                    {newProduct.codigoInternoModo === 'Automático' && (
                      <p className="mt-1 text-xs text-gray-500">
                        El SKU se genera automáticamente combinando el nombre, género, tallas y colores.
                      </p>
                    )}
                  </div>

                  {/* Código de barra */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Código de barra
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        name="codigoBarra"
                        value={newProduct.codigoBarra}
                        onChange={handleInputChange}
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        placeholder="Código de barra"
                      />
                      <button
                        type="button"
                        onClick={generateBarcode}
                        className="px-4 py-2 bg-primary-100 hover:bg-primary-200 text-primary-700 rounded-lg transition-colors text-sm font-medium"
                      >
                        Generar código de barra
                      </button>
                    </div>
                  </div>

                  {/* Nombre */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Nombre <span className="text-red-500">*</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        name="nombre"
                        value={newProduct.nombre}
                        onChange={handleInputChange}
                        required
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        placeholder="Nombre del producto"
                      />
                      <button
                        type="button"
                        onClick={() => setShowMoreFields(!showMoreFields)}
                        className="px-3 py-2 bg-primary-100 hover:bg-primary-200 text-primary-700 rounded-lg transition-colors text-sm"
                      >
                        {showMoreFields ? 'ver menos...' : 'ver más...'}
                      </button>
                    </div>
                  </div>

                  {/* Descripción */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Descripción
                    </label>
                    <textarea
                      name="descripcion"
                      value={newProduct.descripcion}
                      onChange={handleInputChange}
                      rows={3}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="Descripción del producto"
                    />
                  </div>

                  {/* Campos adicionales (ver más) */}
                  {showMoreFields && (
                    <>
                      {/* Marca */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Marca
                        </label>
                        <div className="flex gap-2">
                          <select
                            name="marca"
                            value={newProduct.marca}
                            onChange={handleInputChange}
                            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                          >
                            <option value="">Seleccione</option>
                            {marcas.map((marca, index) => (
                              <option key={index} value={marca}>{marca}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setShowNewBrandModal(true)}
                            className="w-10 h-10 bg-green-600 hover:bg-green-700 text-white rounded-lg flex items-center justify-center transition-colors"
                            title="Agregar nueva marca"
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                      </div>

                      {/* Impuesto */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Impuesto
                        </label>
                        <div className="flex gap-2">
                          <select
                            name="impuesto"
                            value={newProduct.impuesto}
                            onChange={handleInputChange}
                            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                          >
                            <option value="IGV">IGV</option>
                            <option value="EXONERADO">EXONERADO</option>
                            <option value="INAfecto">INAfecto</option>
                          </select>
                          <input
                            type="number"
                            name="impuestoPorcentaje"
                            value={newProduct.impuestoPorcentaje}
                            onChange={handleInputChange}
                            min="0"
                            max="100"
                            className="w-24 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                            placeholder="18"
                          />
                          <span className="flex items-center text-sm text-gray-500">%</span>
                        </div>
                      </div>

                      {/* Cualidad */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Cualidad
                        </label>
                        <select
                          name="cualidad"
                          value={newProduct.cualidad}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        >
                          <option value="MEDIBLE">MEDIBLE</option>
                          <option value="NO_MEDIBLE">NO MEDIBLE</option>
                        </select>
                      </div>

                      {/* Afectación del Impuesto */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Afectación del Impuesto
                        </label>
                        <select
                          name="afectacionImpuesto"
                          value={newProduct.afectacionImpuesto}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        >
                          <option value="GRAVABLE">GRAVABLE</option>
                          <option value="EXONERADO">EXONERADO</option>
                          <option value="INAfecto">INAfecto</option>
                        </select>
                      </div>

                      {/* Producto Bolsa con Imp. ICBPER */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Producto Bolsa con Imp. ICBPER
                        </label>
                        <div className="flex gap-4">
                          <label className="flex items-center">
                            <input
                              type="radio"
                              name="productoBolsaICBPER"
                              value="Si"
                              checked={newProduct.productoBolsaICBPER === 'Si'}
                              onChange={handleInputChange}
                              className="mr-2"
                            />
                            <span className="text-sm text-gray-700">Si</span>
                          </label>
                          <label className="flex items-center">
                            <input
                              type="radio"
                              name="productoBolsaICBPER"
                              value="No"
                              checked={newProduct.productoBolsaICBPER === 'No'}
                              onChange={handleInputChange}
                              className="mr-2"
                            />
                            <span className="text-sm text-gray-700">No</span>
                          </label>
                        </div>

                      </div>

                      {/* Trabaja talla y color */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Trabaja talla y color
                        </label>
                        <div className="flex gap-4">
                          <label className="flex items-center">
                            <input
                              type="radio"
                              name="trabajaTallaColor"
                              value="Si"
                              checked={newProduct.trabajaTallaColor === 'Si'}
                              onChange={handleInputChange}
                              className="mr-2"
                            />
                            <span className="text-sm text-gray-700">Si</span>
                          </label>
                          <label className="flex items-center">
                            <input
                              type="radio"
                              name="trabajaTallaColor"
                              value="No"
                              checked={newProduct.trabajaTallaColor === 'No'}
                              onChange={handleInputChange}
                              className="mr-2"
                            />
                            <span className="text-sm text-gray-700">No</span>
                          </label>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Categoría */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Categoría
                    </label>
                    <input
                      type="text"
                      name="categoria"
                      list="categorias-producto-list"
                      value={newProduct.categoria}
                      onChange={handleInputChange}
                      placeholder="Ej. Almuerzos, Desayunos, Jugos, Carta..."
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                    <datalist id="categorias-producto-list">
                      {categoriasProductos.map(cat => (
                        <option key={cat} value={cat} />
                      ))}
                    </datalist>
                    <p className="text-xs text-gray-500 mt-1">
                      Escribe el nombre libremente o elige uno existente. Se usará también en Mesas.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={nuevaCategoriaTexto}
                        onChange={(e) => setNuevaCategoriaTexto(e.target.value)}
                        placeholder="Crear categoría nueva..."
                        className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const nombre = nuevaCategoriaTexto.trim()
                          if (!nombre) return
                          await ensureCategoriaGuardada(nombre)
                          setNewProduct((prev) => ({ ...prev, categoria: nombre }))
                          setNuevaCategoriaTexto('')
                        }}
                        className="px-3 py-1.5 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                      >
                        Crear
                      </button>
                    </div>
                  </div>

                  {/* Stock Mínimo */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Stock Mínimo
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        name="stockMinimo"
                        value={newProduct.stockMinimo}
                        onChange={handleInputChange}
                        min="0"
                        className="w-32 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        placeholder="0"
                      />
                      <span className="text-sm text-gray-500">cant.</span>
                    </div>
                  </div>

                  {/* Venta con inventario */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Venta con inventario
                    </label>
                    <div className="flex gap-4">
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="ventaConInventario"
                          value="Si"
                          checked={newProduct.ventaConInventario === 'Si'}
                          onChange={handleInputChange}
                          className="mr-2"
                        />
                        <span className="text-sm text-gray-700">Si</span>
                      </label>
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="ventaConInventario"
                          value="No"
                          checked={newProduct.ventaConInventario === 'No'}
                          onChange={handleInputChange}
                          className="mr-2"
                        />
                        <span className="text-sm text-gray-700">No</span>
                      </label>
                    </div>
                  </div>

                  {/* Stock Inicial */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Stock Inicial
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        name="stockInicial"
                        value={newProduct.stockInicial}
                        onChange={handleInputChange}
                        min="0"
                        disabled={newProduct.ventaConInventario === 'No'}
                        className={`w-32 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent ${
                          newProduct.ventaConInventario === 'No' ? 'bg-gray-100 cursor-not-allowed' : ''
                        }`}
                        placeholder="0"
                      />
                      <span className="text-sm text-gray-500">Cant.</span>
                    </div>
                    {newProduct.ventaConInventario === 'Si' && (
                      <p className="text-xs text-red-600 mt-1">
                        * Solo para productos habilitados control inventario
                      </p>
                    )}
                  </div>

                  {/* Almacén */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Almacén
                    </label>
                    <select
                      name="almacen"
                      value={newProduct.almacen}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    >
                      <option value="PRINCIPAL">PRINCIPAL</option>
                      <option value="SECUNDARIO">SECUNDARIO</option>
                      <option value="BODEGA">BODEGA</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Tab: Unidades y precios */}
              {activeTab === 'precios' && (
                <div className="space-y-6">
                  {/* Costo unitario */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Costo unitario:
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          name="costoUnitario"
                          value={newProduct.costoUnitario}
                          onChange={handleInputChange}
                          min="0"
                          step="0.01"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                          placeholder="0.00"
                        />
                      </div>
                      <button
                        type="button"
                        className="p-2 text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                        title="Información sobre costo unitario"
                      >
                        <HelpCircle size={20} />
                      </button>
                    </div>
                  </div>

                  {/* Botones de acción */}
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={addNuevaPresentacion}
                      className="flex items-center space-x-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-medium"
                    >
                      <Plus size={18} />
                      <span>Nuevo precio (F7)</span>
                    </button>
                    <button
                      type="button"
                      onClick={addNuevaUnidadMedida}
                      className="flex items-center space-x-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors font-medium"
                    >
                      <Plus size={18} />
                      <span>Nuevo U.Medida</span>
                    </button>
                  </div>

                  {/* Tabla de precios */}
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                            Presentación
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                            Cantidad
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                            Precio unitario
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">
                            Precio de venta
                          </th>
                          <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {newProduct.presentaciones.map((presentacion, index) => (
                          <tr key={index} className="hover:bg-gray-50">
                            <td className="px-4 py-3">
                              <select
                                value={presentacion.presentacion}
                                onChange={(e) => updatePresentacion(index, 'presentacion', e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                              >
                                <option value="Unidad">Unidad</option>
                                <option value="Docena">Docena</option>
                                <option value="Ciento">Ciento</option>
                                <option value="Millar">Millar</option>
                                <option value="Caja">Caja</option>
                                {unidadesMedida
                                  .filter(u => u.presentacion !== false)
                                  .map((unidad) => (
                                    <option key={unidad.id} value={unidad.nombre}>
                                      {unidad.nombre} {unidad.abreviatura ? `(${unidad.abreviatura})` : ''}
                                    </option>
                                  ))}
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                value={presentacion.cantidad}
                                onChange={(e) => updatePresentacion(index, 'cantidad', parseFloat(e.target.value) || 0)}
                                min="0"
                                step="0.01"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="relative">
                                <input
                                  type="number"
                                  value={presentacion.precioUnitario === '' || presentacion.precioUnitario === 0 ? '' : presentacion.precioUnitario}
                                  onChange={(e) => {
                                    const value = e.target.value === '' ? '' : e.target.value
                                    updatePresentacion(index, 'precioUnitario', value)
                                  }}
                                  min="0"
                                  step="0.01"
                                  placeholder="0.00"
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                                />
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="relative flex-1">
                                  <input
                                    type="number"
                                    value={presentacion.precioVenta}
                                    onChange={(e) => updatePresentacion(index, 'precioVenta', parseFloat(e.target.value) || 0)}
                                    min="0"
                                    step="0.01"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                                  />
                                </div>
                                <button
                                  type="button"
                                  className="w-8 h-8 bg-green-100 hover:bg-green-200 text-green-700 rounded-full flex items-center justify-center transition-colors"
                                  title="Información del precio"
                                >
                                  <Info size={16} />
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-center">
                              {newProduct.presentaciones.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removePresentacion(index)}
                                  className="text-red-600 hover:text-red-800 p-1"
                                  title="Eliminar presentación"
                                >
                                  <X size={18} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mostrar Stock x Embalaje */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Mostrar Stock x Embalaje:
                    </label>
                    <select
                      name="mostrarStockEmbalaje"
                      value={newProduct.mostrarStockEmbalaje}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    >
                      <option value="">--Seleccione--</option>
                      <option value="Si">Si</option>
                      <option value="No">No</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Tab: Garantía */}
              {activeTab === 'garantia' && (
                <div className="space-y-6">
                  {/* Plazo de garantía en meses */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Plazo de Garantía (meses):
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        name="garantiaMeses"
                        value={newProduct.garantiaMeses}
                        onChange={handleInputChange}
                        min="0"
                        step="1"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        placeholder="12"
                      />
                      <span className="text-sm text-gray-500">meses</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Tiempo de garantía que se aplicará automáticamente al vender este producto
                    </p>
                  </div>

                  {/* Descripción de garantía */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Descripción de la Garantía:
                    </label>
                    <textarea
                      name="garantiaDescripcion"
                      value={newProduct.garantiaDescripcion}
                      onChange={handleInputChange}
                      rows={4}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="Ej: Garantía de 12 meses contra defectos de fabricación. No cubre daños por mal uso..."
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Describe los términos y condiciones de la garantía para este producto
                    </p>
                  </div>

                  {/* Acciones de garantía */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Acciones de Garantía:
                    </label>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newProduct.garantiaAcciones?.includes('reparar') || false}
                          onChange={(e) => {
                            const acciones = newProduct.garantiaAcciones || []
                            if (e.target.checked) {
                              setNewProduct(prev => ({
                                ...prev,
                                garantiaAcciones: [...acciones, 'reparar']
                              }))
                            } else {
                              setNewProduct(prev => ({
                                ...prev,
                                garantiaAcciones: acciones.filter(a => a !== 'reparar')
                              }))
                            }
                          }}
                          className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                        />
                        <span className="text-sm text-gray-700">Reparar</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newProduct.garantiaAcciones?.includes('cambiar') || false}
                          onChange={(e) => {
                            const acciones = newProduct.garantiaAcciones || []
                            if (e.target.checked) {
                              setNewProduct(prev => ({
                                ...prev,
                                garantiaAcciones: [...acciones, 'cambiar']
                              }))
                            } else {
                              setNewProduct(prev => ({
                                ...prev,
                                garantiaAcciones: acciones.filter(a => a !== 'cambiar')
                              }))
                            }
                          }}
                          className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                        />
                        <span className="text-sm text-gray-700">Cambiar</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newProduct.garantiaAcciones?.includes('reembolsar') || false}
                          onChange={(e) => {
                            const acciones = newProduct.garantiaAcciones || []
                            if (e.target.checked) {
                              setNewProduct(prev => ({
                                ...prev,
                                garantiaAcciones: [...acciones, 'reembolsar']
                              }))
                            } else {
                              setNewProduct(prev => ({
                                ...prev,
                                garantiaAcciones: acciones.filter(a => a !== 'reembolsar')
                              }))
                            }
                          }}
                          className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                        />
                        <span className="text-sm text-gray-700">Reembolsar</span>
                      </label>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">
                      Selecciona una o más acciones que estarán disponibles cuando se active la garantía de este producto
                    </p>
                  </div>

                  {/* Información adicional */}
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-start gap-2">
                      <Info size={20} className="text-blue-600 mt-0.5" />
                      <div className="text-sm text-blue-800">
                        <p className="font-medium mb-1">Información sobre Garantías</p>
                        <p className="text-blue-700">
                          La garantía se aplicará automáticamente cuando se registre una venta de este producto. 
                          El plazo se calculará desde la fecha de venta y podrás gestionarla desde el módulo de Garantías.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab: Imágenes */}
              {activeTab === 'imagenes' && (
                <div className="space-y-4">
                  {/* Área de carga */}
                  <div
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-primary-500 hover:bg-primary-50 transition-colors"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/jpg,image/png,image/gif"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                    <Upload className="mx-auto text-gray-400 mb-2" size={48} />
                    <p className="text-sm text-gray-600 mb-2">Arrastra imágenes aquí o haz clic para seleccionar</p>
                    <button
                      type="button"
                      className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors inline-flex items-center space-x-2"
                    >
                      <ImageIcon size={18} />
                      <span>Seleccionar Imágenes</span>
                    </button>
                    <p className="text-xs text-gray-500 mt-2">Formatos soportados: JPG, PNG, GIF. Tamaño máximo: 5MB por archivo</p>
                  </div>

                  {/* Galería de imágenes */}
                  {newProduct.imagenes.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium text-gray-700 mb-3">
                        Imágenes subidas ({newProduct.imagenes.length})
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {newProduct.imagenes.map((imagen) => (
                          <div key={imagen.id} className="relative group">
                            <div className="aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-100">
                              <img
                                src={imagen.preview}
                                alt={imagen.nombre}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRemoveImage(imagen.id)
                              }}
                              className="absolute top-2 right-2 bg-red-600 hover:bg-red-700 text-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Eliminar imagen"
                            >
                              <X size={16} />
                            </button>
                            <p className="text-xs text-gray-500 mt-1 truncate" title={imagen.nombre}>
                              {imagen.nombre}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Tallas y Colores */}
              {activeTab === 'tallas' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Sección de Tallas */}
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        INGRESE TALLA
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newProduct.nuevaTalla}
                          onChange={(e) => setNewProduct(prev => ({ ...prev, nuevaTalla: e.target.value }))}
                          onKeyPress={(e) => e.key === 'Enter' && handleAddTalla()}
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                          placeholder="Ej: TALLA 2, L, M, 40CM X 60CM"
                        />
                        <button
                          type="button"
                          onClick={handleAddTalla}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-medium"
                        >
                          Guardar
                        </button>
                      </div>
                    </div>
                    
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                      <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                          <tr>
                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700"></th>
                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">Talla</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {newProduct.tallas.length === 0 ? (
                            <tr>
                              <td colSpan="3" className="px-4 py-4 text-center text-sm text-gray-500">
                                No hay tallas agregadas
                              </td>
                            </tr>
                          ) : (
                            newProduct.tallas.map((talla, index) => (
                              <tr key={index} className="hover:bg-gray-50">
                                <td className="px-4 py-2">
                                  <input
                                    type="checkbox"
                                    checked={talla.seleccionado || false}
                                    onChange={() => handleToggleTalla(talla.nombre)}
                                    className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500 cursor-pointer"
                                  />
                                </td>
                                <td className="px-4 py-2 text-sm text-gray-900">{talla.nombre}</td>
                                <td className="px-4 py-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTalla(talla.nombre)}
                                    className="text-red-600 hover:text-red-800 p-1 hover:bg-red-50 rounded transition-colors"
                                    title="Eliminar talla"
                                  >
                                    <X size={16} />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Sección de Colores */}
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        INGRESE COLOR
                      </label>
                      <div className="flex flex-col gap-2 mb-2">
                        <input
                          type="text"
                          value={newProduct.nuevoColorNombre}
                          onChange={(e) => setNewProduct(prev => ({ ...prev, nuevoColorNombre: e.target.value }))}
                          onKeyPress={(e) => e.key === 'Enter' && handleAddColor()}
                          className="w-full min-w-0 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                          placeholder="Nombre del color, ej: BLANCO"
                          autoComplete="off"
                        />
                        <div className="flex gap-2 items-center">
                          <div className="apli-color-swatch">
                            <input
                              type="color"
                              value={newProduct.nuevoColor || '#000000'}
                              onChange={(e) => setNewProduct(prev => ({ ...prev, nuevoColor: e.target.value }))}
                              className="block h-full w-full cursor-pointer border-0 p-0"
                              title="Elegir color"
                            />
                          </div>
                          <span className="text-xs text-gray-500 flex-1 min-w-0">Toca el recuadro para elegir el color</span>
                          <button
                            type="button"
                            onClick={handleAddColor}
                            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-medium shrink-0"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    </div>
                    
                    <div className="border border-gray-200 rounded-lg overflow-hidden max-h-96 overflow-y-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                          <tr>
                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700"></th>
                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">Color</th>
                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">Nombre</th>
                            <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {newProduct.colores.length === 0 ? (
                            <tr>
                              <td colSpan="4" className="px-4 py-4 text-center text-sm text-gray-500">
                                No hay colores agregados
                              </td>
                            </tr>
                          ) : (
                            newProduct.colores.map((color, index) => (
                              <tr key={index} className="hover:bg-gray-50">
                                <td className="px-4 py-2">
                                  <input
                                    type="checkbox"
                                    checked={color.seleccionado || false}
                                    onChange={() => handleToggleColor(color.nombre)}
                                    className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500 cursor-pointer"
                                  />
                                </td>
                                <td className="px-4 py-2">
                                  <div
                                    className="w-6 h-6 rounded-full border border-gray-300"
                                    style={{ backgroundColor: color.hex || getColorHex(color.nombre) }}
                                  ></div>
                                </td>
                                <td className="px-4 py-2 text-sm text-gray-900">{color.nombre}</td>
                                <td className="px-4 py-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveColor(color.nombre)}
                                    className="text-red-600 hover:text-red-800 p-1 hover:bg-red-50 rounded transition-colors"
                                    title="Eliminar color"
                                  >
                                    <X size={16} />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Footer del Modal */}
              <div className="mt-6 pt-4 border-t border-gray-200 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewProductModal(false)
                    setActiveTab('general')
                    setShowMoreFields(false)
                    setEditingProductId(null)
                  }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors font-medium flex items-center space-x-2"
                >
                  <X size={18} />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-lg transition-colors font-medium"
                >
                  {isSavingProduct ? 'Guardando…' : (editingProductId ? 'Actualizar' : 'Guardar')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Nueva Unidad */}
      {showNewUnitModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            {/* Header del Modal */}
            <div className="px-6 py-4 bg-primary-600 text-white flex items-center justify-between rounded-t-lg">
              <h2 className="text-lg font-bold">Nueva Unidad</h2>
              <button
                onClick={handleCancelNewUnit}
                className="text-white hover:text-gray-200 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Contenido del Modal */}
            <div className="px-6 py-4 space-y-4">
              {/* Nombre */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nombre:
                </label>
                <input
                  type="text"
                  name="nombre"
                  value={newUnit.nombre}
                  onChange={handleNewUnitChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Ingrese el nombre de la unidad"
                />
              </div>

              {/* Abreviatura */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Abreviatura:
                </label>
                <input
                  type="text"
                  name="abreviatura"
                  value={newUnit.abreviatura}
                  onChange={handleNewUnitChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Ingrese la abreviatura"
                />
              </div>

              {/* Cantidad (Valor posicional) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Valor posicional (Cantidad):
                </label>
                <input
                  type="number"
                  name="cantidad"
                  value={newUnit.cantidad}
                  onChange={handleNewUnitChange}
                  min="1"
                  step="1"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Ej: 1, 10, 100, 1000"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Ejemplo: Unidad = 1, Decena = 10, Centena = 100, Millar = 1000
                </p>
              </div>

              {/* Presentación */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Presentación:
                </label>
                <select
                  name="presentacion"
                  value={newUnit.presentacion}
                  onChange={handleNewUnitChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="SI">SI</option>
                  <option value="NO">NO</option>
                </select>
              </div>
            </div>

            {/* Footer del Modal */}
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end space-x-3 rounded-b-lg">
              <button
                type="button"
                onClick={handleConfirmNewUnit}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors font-medium"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={handleCancelNewUnit}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-medium"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Nueva Marca */}
      {showNewBrandModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            {/* Header del Modal */}
            <div className="px-6 py-4 bg-primary-600 text-white flex items-center justify-between rounded-t-lg">
              <h2 className="text-lg font-bold">Nueva Marca</h2>
              <button
                onClick={() => {
                  setShowNewBrandModal(false)
                  setNewBrand('')
                }}
                className="text-white hover:text-gray-200 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Contenido del Modal */}
            <div className="px-6 py-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nueva Marca
                </label>
                <input
                  type="text"
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleConfirmNewBrand()}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Ingrese el nombre de la marca"
                  autoFocus
                />
              </div>
            </div>

            {/* Footer del Modal */}
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end space-x-3 rounded-b-lg">
              <button
                type="button"
                onClick={handleConfirmNewBrand}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors font-medium"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewBrandModal(false)
                  setNewBrand('')
                }}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-medium"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Imagen en Pantalla Completa */}
      {showImageModal && selectedImageProduct && selectedImageProduct.imagenes && selectedImageProduct.imagenes.length > 0 && (
        <div className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full mx-4 max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header del Modal */}
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">{selectedImageProduct.nombre}</h2>
              <button
                onClick={() => {
                  setShowImageModal(false)
                  setSelectedImageProduct(null)
                  setSelectedImageIndex(0)
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Contenido del Modal */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Imagen */}
                <div className="space-y-4">
                  <div className="bg-gray-100 rounded-lg overflow-hidden">
                    <img
                      src={selectedImageProduct.imagenes[selectedImageIndex]?.preview || selectedImageProduct.imagenes[selectedImageIndex]}
                      alt={selectedImageProduct.imagenes[selectedImageIndex]?.nombre || `Imagen ${selectedImageIndex + 1}`}
                      className="w-full h-auto max-h-96 object-contain mx-auto"
                    />
                  </div>
                  
                  {/* Navegación de imágenes */}
                  {selectedImageProduct.imagenes.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {selectedImageProduct.imagenes.map((imagen, index) => (
                        <button
                          key={imagen.id || index}
                          onClick={() => setSelectedImageIndex(index)}
                          className={`flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border-2 transition-all ${
                            index === selectedImageIndex
                              ? 'border-primary-600 ring-2 ring-primary-200'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <img
                            src={imagen.preview || imagen}
                            alt={imagen.nombre || `Imagen ${index + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Información del Producto e Historial */}
                <div className="space-y-6">
                  {/* Información del Producto */}
                  <div className="card">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Información del Producto</h3>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Código:</span>
                        <span className="text-sm font-medium text-gray-900">{selectedImageProduct.codigoInterno || `PROD-${selectedImageProduct.id}`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Categoría:</span>
                        <span className="text-sm font-medium text-gray-900">{selectedImageProduct.categoria}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Precio Actual:</span>
                        <span className="text-sm font-semibold text-primary-600">{formatCurrency(selectedImageProduct.precio)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Stock:</span>
                        <span className="text-sm font-medium text-gray-900">{selectedImageProduct.stock} unidades</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Estado:</span>
                        <span className={`text-sm font-medium px-2 py-1 rounded-full ${getEstadoColor(selectedImageProduct.estado)}`}>
                          {selectedImageProduct.estado}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Historial de Precios */}
                  <div className="card">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Historial de Precios</h3>
                    {selectedImageProduct.precioHistorial && selectedImageProduct.precioHistorial.length > 0 ? (
                      <div className="space-y-3">
                        <div className="bg-primary-50 p-3 rounded-lg">
                          <div className="text-xs text-gray-600 mb-1">Precio Inicial</div>
                          <div className="text-lg font-bold text-primary-700">
                            {formatCurrency(selectedImageProduct.precioHistorial[0].precio)}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            Desde: {new Date(selectedImageProduct.precioHistorial[0].fecha).toLocaleDateString('es-ES', { 
                              year: 'numeric', 
                              month: 'long', 
                              day: 'numeric' 
                            })}
                          </div>
                        </div>
                        
                        <div className="text-sm text-gray-600 mb-2">
                          Total de modificaciones: <span className="font-semibold">{selectedImageProduct.precioHistorial.length - 1}</span>
                        </div>

                        <div className="border-t border-gray-200 pt-3">
                          <div className="text-xs font-semibold text-gray-700 mb-2">Cambios de Precio:</div>
                          <div className="space-y-2 max-h-64 overflow-y-auto">
                            {selectedImageProduct.precioHistorial.map((historial, index) => (
                              <div
                                key={index}
                                className={`flex items-center justify-between p-2 rounded ${
                                  index === 0 ? 'bg-green-50' : 'bg-gray-50'
                                }`}
                              >
                                <div className="flex-1">
                                  <div className="text-sm font-medium text-gray-900">
                                    {formatCurrency(historial.precio)}
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    {new Date(historial.fecha).toLocaleDateString('es-ES', { 
                                      year: 'numeric', 
                                      month: 'short', 
                                      day: 'numeric' 
                                    })}
                                  </div>
                                </div>
                                {index > 0 && (
                                  <div className="text-xs text-gray-600">
                                    {historial.precio > selectedImageProduct.precioHistorial[index - 1].precio ? (
                                      <span className="text-green-600">↑ +{formatCurrency(historial.precio - selectedImageProduct.precioHistorial[index - 1].precio)}</span>
                                    ) : (
                                      <span className="text-red-600">↓ {formatCurrency(historial.precio - selectedImageProduct.precioHistorial[index - 1].precio)}</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-gray-500 text-center py-4">
                        No hay historial de precios disponible
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer del Modal */}
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end">
              <button
                onClick={() => {
                  setShowImageModal(false)
                  setSelectedImageProduct(null)
                  setSelectedImageIndex(0)
                }}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-colors font-medium"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Productos

