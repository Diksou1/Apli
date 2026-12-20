import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Save, RotateCcw, X, Plus, Search, FileText, DollarSign, Calendar, User, ShoppingCart, CheckSquare, Square, ChevronLeft, ChevronRight, GripVertical, Edit, UserPlus, Scan, Image, Trash } from 'lucide-react'
import { useCurrency } from '../contexts/CurrencyContext'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { getCurrentDateSync, formatDate, getNetworkTime } from '../utils/dateUtils'
import { saveVenta, getProductos, getClientes, saveCliente, updateProducto, getAlmacenes, getStockAlmacen, updateStockAlmacen, buildStockVariantId } from '../utils/firebaseUtils'
import { increment } from 'firebase/firestore'
import { getAllUsers } from '../utils/adminUtils'
import { extractInvoiceFromImage, archivoAImagenOcr, dataUrlAArchivoJpeg } from '../services/ocrService'

// Helper function to map Spanish color names to Hex colors
const obtenerColorHex = (nombreColor) => {
  if (!nombreColor) return 'transparent';
  const colorMap = {
    'negro': '#000000',
    'blanco': '#FFFFFF',
    'gris': '#9ca3af',
    'rojo': '#ef4444',
    'azul': '#3b82f6',
    'verde': '#22c55e',
    'amarillo': '#eab308',
    'naranja': '#f97316',
    'rosa': '#ec4899',
    'celeste': '#38bdf8',
    'beige': '#fef3c7',
    'marron': '#78350f',
    'morado': '#a855f7',
    'plata': '#d1d5db',
    'oro': '#fbbf24'
  };
  const colorNormalizado = nombreColor.toLowerCase().trim();
  return colorMap[colorNormalizado] || '#e5e7eb'; // Default gray if not found
}

const normalizarTexto = (valor) => String(valor || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ')
  .trim()

const aliasColorOCR = (color) => {
  const c = normalizarTexto(color)
  if (!c) return []
  const grupos = {
    blanco: ['blanco', 'blanca', 'bla', 'white', 'wht'],
    negro: ['negro', 'negra', 'neg', 'black'],
    rojo: ['rojo', 'roja', 'red'],
    azul: ['azul', 'blue'],
    verde: ['verde', 'green'],
    gris: ['gris', 'gray', 'grey'],
    beige: ['beige'],
    rosa: ['rosa', 'pink'],
    celeste: ['celeste'],
    marron: ['marron', 'brown'],
    morado: ['morado', 'lila', 'purple'],
    plata: ['plata', 'silver'],
    oro: ['oro', 'gold']
  }
  for (const key of Object.keys(grupos)) {
    if (grupos[key].includes(c) || c.startsWith(key)) return grupos[key]
  }
  return [c, c.slice(0, 3)]
}

const parsearDescripcionOCR = (descripcion) => {
  const crudo = String(descripcion || '').trim()
  let nombre = crudo
  let talla = ''
  let color = ''
  const paren = crudo.match(/\(([^)]+)\)\s*$/)
  const extra = paren ? paren[1] : crudo
  const tallaMatch = extra.match(/\bt(?:alla)?\s*[.:]?\s*(\d+(?:\.\d+)?)/i)
  if (tallaMatch) talla = tallaMatch[1]
  const partes = extra.split(/[-–|]/).map((p) => p.trim()).filter(Boolean)
  if (partes.length >= 2) {
    color = partes[partes.length - 1].replace(/^(?:color|c)\s*[.:]?\s*/i, '')
  }
  if (!color) {
    const colorMatch = extra.match(/\b(blanc[oa]|negr[oa]|rojo|roja|azul|verde|gris|beige|rosa|celeste|marron|morado|plata|oro)\b/i)
    if (colorMatch) color = colorMatch[1]
  }
  if (paren) nombre = crudo.replace(/\s*\([^)]*\)\s*$/, '').trim()
  return { nombre, talla, color }
}

const precioCatalogo = (prod) => {
  const n = Number(prod?.precio ?? prod?.precioVenta ?? prod?.presentaciones?.[0]?.precioVenta ?? 0)
  return Number.isFinite(n) ? n : 0
}

const varianteCatalogo = (prod, talla, color) => {
  const vars = prod?.variantesStock || prod?.variantes || []
  if (!vars.length) return null
  const aliases = aliasColorOCR(color)
  const t = String(talla || '')
  const coincideTalla = (v) => !t || String(v.talla || '') === t || String(v.talla || '').replace(/^t\s*/i, '') === t
  const coincideColor = (v) => {
    if (!aliases.length) return true
    const vc = normalizarTexto(v.color)
    return aliases.some((a) => vc === a || vc.includes(a) || a.includes(vc))
  }
  return vars.find((v) => coincideTalla(v) && coincideColor(v))
    || vars.find((v) => coincideTalla(v))
    || null
}

const emparejarProductoOCR = (descripcion, precioOcr, catalogo) => {
  const { nombre, talla, color } = parsearDescripcionOCR(descripcion)
  const objetivo = normalizarTexto(nombre)
  const lista = Array.isArray(catalogo) ? catalogo : []
  const descN = normalizarTexto(descripcion)
  const exactos = lista.filter((prod) => normalizarTexto(prod.nombre) === objetivo)
  let candidatos = exactos.length > 0
    ? exactos
    : lista.filter((prod) => {
      const n = normalizarTexto(prod.nombre)
      return n && objetivo && (objetivo.startsWith(n) || n.startsWith(objetivo))
    })
  if (candidatos.length === 0) {
    candidatos = lista.filter((prod) => {
      const n = normalizarTexto(prod.nombre)
      return n && n.length >= 4 && descN.includes(n)
    })
  }
  if (candidatos.length === 0) return { producto: null, variante: null, nombreExacto: nombre, talla, color }

  let mejor = candidatos[0]
  let mejorScore = -1
  candidatos.forEach((prod) => {
    let score = exactos.includes(prod) ? 100 : 40
    const pPrecio = precioCatalogo(prod)
    if (precioOcr > 0 && pPrecio > 0) {
      const diff = Math.abs(pPrecio - precioOcr)
      if (diff < 0.05) score += 90
      else if (diff < 1) score += 50
      else score -= Math.min(80, diff)
    }
    const codigo = normalizarTexto(prod.codigoInterno || prod.codigo || prod.codigoBarra || '')
    const aliases = aliasColorOCR(color)
    if (aliases.some((a) => a.length >= 2 && (codigo.includes(a) || normalizarTexto(prod.nombre).includes(a)))) score += 45
    if (talla && (codigo.includes(`t${talla}`) || codigo.includes(talla))) score += 25
    if (varianteCatalogo(prod, talla, color)) score += 35
    if (score > mejorScore) {
      mejorScore = score
      mejor = prod
    }
  })
  return {
    producto: mejor,
    variante: varianteCatalogo(mejor, talla, color),
    nombreExacto: mejor?.nombre || nombre,
    talla,
    color
  }
}

// Helper function to extract a clean name for a user
const obtenerNombreUsuario = (u) => {
  if (!u) return 'VENDEDOR';
  if (u.name) return u.name;
  if (u.displayName) return u.displayName;
  if (u.email) {
    const prefix = u.email.split('@')[0];
    const namePart = prefix.split('_')[0]; // Remove anything after underscore
    return namePart.charAt(0).toUpperCase() + namePart.slice(1).toLowerCase();
  }
  return 'VENDEDOR';
};

const RealizarVenta = ({ modoComprobante } = {}) => {
  const { formatCurrency } = useCurrency()
  const { companyId, user } = useAuth()
  const { currentLocation } = useAppLocation()
  const navigate = useNavigate()
  const location = useLocation()
  const tipoFijo = modoComprobante
    || (location.pathname.includes('/ventas/boleta') ? 'BOLETA' : null)
    || (new URLSearchParams(location.search).get('tipo') === 'BOLETA' ? 'BOLETA' : null)
    || null
  const [currentDate, setCurrentDate] = useState(new Date())
  const [productos, setProductos] = useState([])
  const [productosSeleccionados, setProductosSeleccionados] = useState([])
  const [verTallaColor, setVerTallaColor] = useState(false)
  const [mostrarDetalle, setMostrarDetalle] = useState(false)

  // Estado para clientes, vendedores y almacenes
  const [clientes, setClientes] = useState([])
  const [vendedores, setVendedores] = useState([])
  const [almacenes, setAlmacenes] = useState([])
  const [busquedaCliente, setBusquedaCliente] = useState('')
  const [clientesSugeridos, setClientesSugeridos] = useState([])
  const [mostrarSugerenciasCliente, setMostrarSugerenciasCliente] = useState(false)
  const [indiceSeleccionadoCliente, setIndiceSeleccionadoCliente] = useState(-1)
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null)
  const [showNuevoClienteModal, setShowNuevoClienteModal] = useState(false)
  const [showOCRModal, setShowOCRModal] = useState(false)
  const busquedaClienteRef = useRef(null)

  // Estado para el buscador de productos
  const [busquedaProducto, setBusquedaProducto] = useState('')
  const [productosSugeridos, setProductosSugeridos] = useState([])
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false)
  const [indiceSeleccionado, setIndiceSeleccionado] = useState(-1)
  const busquedaRef = useRef(null)

  // Estado para el producto seleccionado para agregar
  const [productoSeleccionado, setProductoSeleccionado] = useState(null)
  const [cantidadProducto, setCantidadProducto] = useState('1')
  const [precioUnitario, setPrecioUnitario] = useState(0)
  const [costoUnitario, setCostoUnitario] = useState(0)
  const [precioUnitarioSeleccionado, setPrecioUnitarioSeleccionado] = useState(0)
  // Strings para poder borrar el 0 y escribir (ej. 10, no 010)
  const [descuentoPorcentaje, setDescuentoPorcentaje] = useState('')
  const [descuentoMonto, setDescuentoMonto] = useState('')
  const [subtotalItem, setSubtotalItem] = useState(0)
  const [presentacionSeleccionada, setPresentacionSeleccionada] = useState(null)
  const [editandoProducto, setEditandoProducto] = useState(null) // ID del producto que se está editando
  const [indiceEditando, setIndiceEditando] = useState(null) // Índice del producto que se está editando
  const [varianteSeleccionada, setVarianteSeleccionada] = useState(null)
  const [tallaFiltro, setTallaFiltro] = useState(null)
  const [mostrarModalVariante, setMostrarModalVariante] = useState(false)

  // Estado para el panel deslizante
  const [panelAbierto, setPanelAbierto] = useState(false)
  const [arrastrando, setArrastrando] = useState(false)
  const [posicionPanel, setPosicionPanel] = useState(0)
  const panelRef = useRef(null)
  const inicioArrastreRef = useRef(null)

  // Estado del formulario de facturación
  const [formData, setFormData] = useState({
    local: 'PRINCIPAL',
    almacen: 'PRINCIPAL',
    fecha: getCurrentDateSync(),
    vendedor: obtenerNombreUsuario(user),
    moneda: 'Soles',
    tipoCambio: 0,
    subtotal: 0,
    descuento: 0,
    impuesto: 0,
    icbper: 0,
    total: 0,
    retencion: '',
    totalRetenido: 0,
    formaPago: 'Contado',
    tipoComprobante: tipoFijo || 'NOTA VENTA',
    direccionCliente: '',
    fechaEntrega: getCurrentDateSync(),
    numeroOrdenCompra: '',
    totalProductos: 0,
    anotacion: ''
  })

  // Obtener fecha actual de la red
  useEffect(() => {
    const updateDate = async () => {
      try {
        const networkDate = await getNetworkTime()
        setCurrentDate(networkDate)
        const fechaStr = networkDate.toISOString().split('T')[0]
        setFormData(prev => ({
          ...prev,
          fecha: fechaStr,
          fechaEntrega: fechaStr
        }))
      } catch (error) {
        console.error('Error al obtener fecha de la red:', error)
      }
    }
    updateDate()
    const interval = setInterval(updateDate, 60000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!tipoFijo) return
    setFormData(prev => prev.tipoComprobante === tipoFijo ? prev : { ...prev, tipoComprobante: tipoFijo })
  }, [tipoFijo])

  // Cargar productos
  useEffect(() => {
    const loadProductos = async () => {
      try {
        const productosData = await getProductos(companyId)
        setProductos(productosData)
      } catch (error) {
        console.error('Error al cargar productos:', error)
      }
    }
    if (companyId) {
      loadProductos()
    }
  }, [companyId])

  // Cargar clientes, vendedores y almacenes
  useEffect(() => {
    const fetchData = async () => {
      if (!companyId) return
      try {
        const [clientesData, usuariosData, almacenesData] = await Promise.all([
          getClientes(companyId),
          getAllUsers(),
          getAlmacenes(companyId)
        ])

        setClientes(clientesData || [])
        setAlmacenes(almacenesData || [])

        // Filtrar usuarios
        const usuariosEmpresa = usuariosData.filter(u => u.companyId === companyId);
        setVendedores(usuariosEmpresa);

        // Asegurar un almacén real (evita almacenId undefined al guardar)
        const locId = currentLocation?.id && currentLocation.id !== 'all' ? currentLocation.id : ''
        const preferido =
          (locId && (almacenesData || []).some((a) => a.id === locId) && locId) ||
          (almacenesData || [])[0]?.id ||
          'PRINCIPAL'
        setFormData((prev) => {
          const actual = String(prev.almacen || '').trim()
          const valido = actual && ((almacenesData || []).some((a) => a.id === actual) || actual === 'PRINCIPAL')
          return valido ? prev : { ...prev, almacen: preferido, local: prev.local || preferido }
        })
        
      } catch (error) {
        console.error('Error al cargar datos iniciales:', error)
      }
    }
    fetchData()
  }, [companyId, currentLocation?.id])

  // Filtrar productos según la búsqueda
  useEffect(() => {
    if (busquedaProducto.trim() === '') {
      setProductosSugeridos([])
      setMostrarSugerencias(false)
      return
    }

    const terminoBusqueda = busquedaProducto.toLowerCase().trim()
    const palabras = terminoBusqueda.split(' ').filter(p => p.length > 0)

    // Filtrar productos que coincidan con todas las palabras
    const productosFiltrados = productos.filter(producto => {
      const nombreProducto = (producto.nombre || '').toLowerCase()
      const descripcionProducto = (producto.descripcion || '').toLowerCase()
      const codigoInterno = (producto.codigoInterno || '').toLowerCase()
      const codigoBarra = (producto.codigoBarra || '').toLowerCase()

      // Verificar si todas las palabras están presentes en algún campo
      return palabras.every(palabra =>
        nombreProducto.includes(palabra) ||
        descripcionProducto.includes(palabra) ||
        codigoInterno.includes(palabra) ||
        codigoBarra.includes(palabra)
      )
    }).slice(0, 10) // Limitar a 10 sugerencias

    setProductosSugeridos(productosFiltrados)
    setMostrarSugerencias(productosFiltrados.length > 0)
    setIndiceSeleccionado(-1)
  }, [busquedaProducto, productos])

  // Filtrar clientes según la búsqueda
  useEffect(() => {
    if (busquedaCliente.trim() === '') {
      setClientesSugeridos([])
      return
    }

    if (!clientes || clientes.length === 0) {
      setClientesSugeridos([])
      return
    }

    const terminosBusqueda = busquedaCliente.toLowerCase().split(' ').filter(term => term.length > 0)

    const filtered = clientes.filter(cliente => {
      if (!cliente) return false

      const nombre = cliente.nombres?.toLowerCase() || cliente.nombre?.toLowerCase() || ''
      const apellidos = cliente.apellidos?.toLowerCase() || ''
      const documento = cliente.numeroDocumento?.toLowerCase() || cliente.documento?.toLowerCase() || ''
      const email = cliente.correoElectronico?.toLowerCase() || cliente.email?.toLowerCase() || ''
      const telefono = cliente.telefono?.toLowerCase() || ''
      const razonSocial = cliente.razonSocial?.toLowerCase() || cliente.empresa?.toLowerCase() || ''

      return terminosBusqueda.every(term =>
        nombre.includes(term) ||
        apellidos.includes(term) ||
        documento.includes(term) ||
        email.includes(term) ||
        telefono.includes(term) ||
        razonSocial.includes(term)
      )
    }).slice(0, 10)

    setClientesSugeridos(filtered)
    setIndiceSeleccionadoCliente(-1)
  }, [busquedaCliente, clientes])

  // Cerrar sugerencias al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (busquedaRef.current && !busquedaRef.current.contains(event.target)) {
        setMostrarSugerencias(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Calcular totales cuando cambian los productos seleccionados
  useEffect(() => {
    const TASA_IMPUESTO = 0.1525 // Impuesto a la renta 15.25%

    // Calcular el total de todos los productos (precio con impuesto incluido × cantidad - descuento)
    const totalProductos = productosSeleccionados.reduce((sum, p) => {
      const precioConImpuesto = parseFloat(p.precio) || 0
      const cantidad = parseInt(p.cantidad) || 1
      const descuento = parseFloat(p.descuento) || 0
      return sum + ((precioConImpuesto * cantidad) - descuento)
    }, 0)

    // Descuento general de la venta (adicional al descuento por producto)
    const descuentoGeneral = parseFloat(formData.descuento) || 0

    // Total después de descuento general
    const totalDespuesDescuento = totalProductos - descuentoGeneral

    // Subtotal sin impuesto = Total - (Total × tasa de impuesto)
    const subtotalSinImpuesto = totalDespuesDescuento - (totalDespuesDescuento * TASA_IMPUESTO)

    // Impuesto = Total - Subtotal
    const impuesto = totalDespuesDescuento - subtotalSinImpuesto

    // ICBPER (Impuesto a la Bolsa Plástica)
    const icbper = parseFloat(formData.icbper) || 0

    // Total final = subtotal + impuesto + ICBPER (que debe ser igual a totalDespuesDescuento + ICBPER)
    const total = subtotalSinImpuesto + impuesto + icbper

    setFormData(prev => ({
      ...prev,
      subtotal: subtotalSinImpuesto,
      impuesto,
      total,
      totalProductos: productosSeleccionados.reduce(
        (sum, p) => sum + (parseInt(p.cantidad, 10) || 1),
        0
      )
    }))
  }, [productosSeleccionados, formData.descuento, formData.icbper])

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleAgregarProducto = () => {
    // Aquí se abriría un modal para buscar y seleccionar productos
    // Por ahora, agregamos un producto de ejemplo
    const nuevoProducto = {
      id: Date.now(),
      nombre: 'Producto',
      cantidad: 1,
      precio: 0,
      subtotal: 0
    }
    setProductosSeleccionados([...productosSeleccionados, nuevoProducto])
  }

  const handleEliminarProducto = (index) => {
    setProductosSeleccionados(productosSeleccionados.filter((_, i) => i !== index))
    // Si se elimina el producto que se estaba editando, cancelar la edición
    if (indiceEditando === index) {
      setEditandoProducto(null)
      setIndiceEditando(null)
      setProductoSeleccionado(null)
      setPanelAbierto(false)
    } else if (indiceEditando !== null && indiceEditando > index) {
      // Ajustar el índice si se eliminó un producto antes del que se está editando
      setIndiceEditando(indiceEditando - 1)
    }
  }

  // Manejar edición de producto
  const handleEditarProducto = (producto, index) => {
    // Buscar el producto original en la lista de productos o usar el guardado
    const productoOriginal = productos.find(p => p.id === producto.id) || producto.productoOriginal || producto

    // Cargar los datos del producto en el panel de edición
    setProductoSeleccionado(productoOriginal)
    setCantidadProducto(String(producto.cantidad || 1))
    setPrecioUnitario(producto.precio || 0)
    setCostoUnitario(producto.productoOriginal?.precioCompra || productoOriginal?.precioCompra || 0)
    setPrecioUnitarioSeleccionado(producto.precio || 0)
    setDescuentoPorcentaje(
      producto.descuentoPorcentaje != null && producto.descuentoPorcentaje !== ''
        ? String(producto.descuentoPorcentaje)
        : ''
    )
    setDescuentoMonto(
      producto.descuento != null && producto.descuento !== ''
        ? String(Math.round((Number(producto.descuento) || 0) * 100) / 100)
        : ''
    )

    // Buscar la presentación seleccionada
    let pres = null
    if (productoOriginal?.presentaciones) {
      pres = productoOriginal.presentaciones.find(p => p.presentacion === producto.presentacion) || null
    }
    if (!pres && productoOriginal?.presentaciones?.length > 0) {
      pres = productoOriginal.presentaciones[0]
    }
    setPresentacionSeleccionada(pres)

    // Marcar que estamos editando este producto usando el índice para identificación única
    setEditandoProducto(producto.id)
    setIndiceEditando(index)

    // Abrir el panel
    setPanelAbierto(true)
    setVarianteSeleccionada(producto.variante || null)
    setTallaFiltro(producto.variante?.talla || null)

    // Enfocar el buscador después de un pequeño delay para que el panel se abra
    setTimeout(() => {
      busquedaRef.current?.focus()
    }, 100)
  }

  // Manejar selección de producto desde sugerencias
  const handleSeleccionarProducto = (producto) => {
    // Mostrar el panel de detalles del producto
    const precioInicial = producto.precio || producto.presentaciones?.[0]?.precioVenta || 0
    const presentacionInicial = producto.presentaciones?.[0] || null

    setProductoSeleccionado(producto)
    setCantidadProducto('1')
    setPrecioUnitario(precioInicial)
    setCostoUnitario(producto.precioCompra || 0)
    setPrecioUnitarioSeleccionado(precioInicial)
    setDescuentoPorcentaje('')
    setDescuentoMonto('')
    setSubtotalItem(precioInicial)
    setPresentacionSeleccionada(presentacionInicial)
    setVarianteSeleccionada(null)
    setTallaFiltro(null)

    if (producto.trabajaTallaColor === 'Si' && producto.variantesStock && producto.variantesStock.length > 0) {
      setMostrarModalVariante(true)
    } else {
      handleAgregarDirecto(producto)
    }

    setBusquedaProducto('')
    setMostrarSugerencias(false)
  }

  const handleAgregarDirecto = (producto, variante = null) => {
    const precioInicial = producto.precio || producto.presentaciones?.[0]?.precioVenta || 0;
    const presentacionInicial = producto.presentaciones?.[0] || null;
    const cantidadNumerica = 1;
    const TASA_IMPUESTO = 0.1525;
    const precioSinImpuesto = precioInicial - (precioInicial * TASA_IMPUESTO);

    if (producto.trabajaTallaColor === 'Si' && variante) {
      const cantidadDisponible = parseInt(variante.cantidad) || 0;
      const productoYaEnCarrito = productosSeleccionados.find(p => 
        p.id === producto.id && 
        p.variante?.talla === variante.talla && 
        p.variante?.color === variante.color
      );
      const cantidadExistente = productoYaEnCarrito ? (parseInt(productoYaEnCarrito.cantidad) || 0) : 0;
      
      if (cantidadNumerica + cantidadExistente > cantidadDisponible) {
        alert(`No hay stock suficiente para esta variante. Stock disponible: ${cantidadDisponible}`);
        return;
      }
    }

    const indexEnCarrito = productosSeleccionados.findIndex(p => 
      p.id === producto.id && 
      p.presentacion === presentacionInicial?.presentacion &&
      p.variante?.talla === variante?.talla &&
      p.variante?.color === variante?.color
    );

    let nuevosProductos = [...productosSeleccionados];
    if (indexEnCarrito >= 0) {
      nuevosProductos[indexEnCarrito].cantidad += cantidadNumerica;
      nuevosProductos[indexEnCarrito].subtotalSinImpuesto = nuevosProductos[indexEnCarrito].precioSinImpuesto * nuevosProductos[indexEnCarrito].cantidad;
      nuevosProductos[indexEnCarrito].subtotal = Math.max(0, nuevosProductos[indexEnCarrito].subtotalSinImpuesto);
    } else {
      const nuevoProducto = {
        id: producto.id,
        nombre: producto.nombre,
        codigo: producto.codigo,
        cantidad: cantidadNumerica,
        precio: precioInicial,
        precioSinImpuesto: precioSinImpuesto,
        costoUnitario: producto.precioCompra || 0,
        subtotalSinImpuesto: precioSinImpuesto * cantidadNumerica,
        subtotal: Math.max(0, precioSinImpuesto * cantidadNumerica),
        descuento: 0,
        descuentoPorcentaje: 0,
        impuestoAplicado: TASA_IMPUESTO,
        presentacion: presentacionInicial?.presentacion || 'Unidad',
        presentacionObj: presentacionInicial,
        imagen: producto.imagen || '',
        categoria: producto.categoria || '',
        unidadMedida: producto.unidadMedida || 'NIU',
        trabajaTallaColor: producto.trabajaTallaColor || 'No',
        variante: variante,
        productoOriginal: producto
      };
      nuevosProductos.push(nuevoProducto);
    }

    setProductosSeleccionados(nuevosProductos);
    setPanelAbierto(false);
    setProductoSeleccionado(null);
  }

  // Calcular subtotal del item cuando cambian cantidad, precio o descuento
  // El precio ingresado ya incluye el impuesto, por lo que debemos extraerlo
  useEffect(() => {
    if (productoSeleccionado) {
      // El precio ingresado incluye el impuesto (15.25%)
      // Extraer el impuesto: precio con impuesto - (precio con impuesto * tasa de impuesto)
      const TASA_IMPUESTO = 0.1525 // 15.25%
      const cantidadNumerica = parseFloat(cantidadProducto) || 0
      const descuentoNum = parseFloat(descuentoMonto) || 0
      const precioSinImpuesto = precioUnitarioSeleccionado - (precioUnitarioSeleccionado * TASA_IMPUESTO)
      const subtotalSinImpuesto = precioSinImpuesto * cantidadNumerica
      const subtotal = subtotalSinImpuesto - descuentoNum
      setSubtotalItem(Math.max(0, subtotal))
    }
  }, [cantidadProducto, precioUnitarioSeleccionado, descuentoMonto, productoSeleccionado])

  // Calcular descuento cuando cambia el porcentaje
  useEffect(() => {
    if (!productoSeleccionado) return
    if (descuentoPorcentaje === '' || descuentoPorcentaje === '.') return
    const pct = parseFloat(descuentoPorcentaje)
    if (!Number.isFinite(pct)) return
    if (pct > 0) {
      const cantidadNumerica = parseFloat(cantidadProducto) || 0
      const monto = Math.round((precioUnitarioSeleccionado * cantidadNumerica * pct) / 100 * 100) / 100
      setDescuentoMonto(String(monto))
    } else if (pct === 0) {
      setDescuentoMonto('0')
    }
  }, [descuentoPorcentaje, precioUnitarioSeleccionado, cantidadProducto, productoSeleccionado])

  // Manejar cambio de presentación
  const handleCambiarPresentacion = (presentacion) => {
    setPresentacionSeleccionada(presentacion)
    const nuevoPrecio = presentacion?.precioVenta || productoSeleccionado?.precio || 0
    setPrecioUnitarioSeleccionado(nuevoPrecio)
    setPrecioUnitario(nuevoPrecio)
  }

  // Agregar o actualizar producto a la venta
  const handleAgregarProductoAVenta = () => {
    if (!productoSeleccionado) return

    // Validar que haya cantidad
    const cantidadNumerica = parseFloat(cantidadProducto) || 0
    if (cantidadNumerica <= 0 || cantidadProducto === '' || cantidadProducto === null) {
      alert('La cantidad debe ser mayor a 0')
      return
    }

    // Validar que haya precio
    if (precioUnitarioSeleccionado <= 0) {
      alert('El precio unitario debe ser mayor a 0')
      return
    }

    // Validar variante si el producto trabaja con talla y color
    if (productoSeleccionado.trabajaTallaColor === 'Si') {
      if (!varianteSeleccionada) {
        alert('Debe seleccionar una variante (Talla y Color)')
        return
      }
      
      const cantidadDisponible = parseInt(varianteSeleccionada.cantidad) || 0
      
      const productoYaEnCarrito = productosSeleccionados.find(p => 
        p.id === productoSeleccionado.id && 
        p.variante?.talla === varianteSeleccionada.talla && 
        p.variante?.color === varianteSeleccionada.color
      )
      
      const cantidadExistente = editandoProducto === null && productoYaEnCarrito ? (parseInt(productoYaEnCarrito.cantidad) || 0) : 0
      const cantidadTotalIntentada = cantidadNumerica + cantidadExistente

      if (cantidadTotalIntentada > cantidadDisponible) {
        alert(`No hay stock suficiente para esta variante. Stock disponible: ${cantidadDisponible}`)
        return
      }
    }

    const descuentoMontoNum = Math.round((parseFloat(descuentoMonto) || 0) * 100) / 100
    const descuentoPctNum = parseFloat(descuentoPorcentaje) || 0
    const TASA_IMPUESTO = 0.1525 // Impuesto a la renta 15.25%

    // El precio ingresado incluye el impuesto, extraer el precio sin impuesto
    // Fórmula: precio sin impuesto = precio con impuesto - (precio con impuesto * tasa)
    const precioSinImpuesto = precioUnitarioSeleccionado - (precioUnitarioSeleccionado * TASA_IMPUESTO)
    const subtotalSinImpuesto = (precioSinImpuesto * cantidadNumerica) - descuentoMontoNum

    // Si estamos editando un producto, actualizarlo usando el índice
    if (editandoProducto !== null && indiceEditando !== null) {
      setProductosSeleccionados(productosSeleccionados.map((p, index) => {
        // Buscar el producto que coincide con el índice que estamos editando
        if (index === indiceEditando) {
          return {
            ...p,
            cantidad: cantidadNumerica,
            precio: precioUnitarioSeleccionado, // Precio con impuesto (para mostrar)
            precioSinImpuesto: precioSinImpuesto, // Precio sin impuesto (para cálculos)
            subtotal: Math.max(0, subtotalSinImpuesto),
            descuento: descuentoMontoNum,
            descuentoPorcentaje: descuentoPctNum,
            presentacion: presentacionSeleccionada?.presentacion || 'Unidad',
            variante: varianteSeleccionada || p.variante,
            nombre: productoSeleccionado.nombre // Asegurar que el nombre se mantiene
          }
        }
        return p
      }))

      // Limpiar estado de edición
      setEditandoProducto(null)
      setIndiceEditando(null)
    } else {
      const productoExistente = productosSeleccionados.find(p => {
        const mismaPresentacion = p.presentacion === (presentacionSeleccionada?.presentacion || 'Unidad')
        const mismaVariante = p.variante?.talla === varianteSeleccionada?.talla && p.variante?.color === varianteSeleccionada?.color
        return p.id === productoSeleccionado.id && mismaPresentacion && mismaVariante
      })

      if (productoExistente) {
        // Si el producto ya existe, aumentar la cantidad y recalcular subtotal
        const nuevaCantidad = productoExistente.cantidad + cantidadNumerica
        const nuevoPrecioSinImpuesto = precioUnitarioSeleccionado - (precioUnitarioSeleccionado * TASA_IMPUESTO)
        const nuevoSubtotalSinImpuesto = (nuevoPrecioSinImpuesto * nuevaCantidad) - descuentoMontoNum

        setProductosSeleccionados(productosSeleccionados.map(p => {
          const mismaPresentacion = p.presentacion === (presentacionSeleccionada?.presentacion || 'Unidad')
          const mismaVariante = p.variante?.talla === varianteSeleccionada?.talla && p.variante?.color === varianteSeleccionada?.color
          
          return p.id === productoSeleccionado.id && mismaPresentacion && mismaVariante
            ? {
              ...p,
              cantidad: nuevaCantidad,
              precio: precioUnitarioSeleccionado, // Precio con impuesto (para mostrar)
              precioSinImpuesto: nuevoPrecioSinImpuesto, // Precio sin impuesto (para cálculos)
              subtotal: Math.max(0, nuevoSubtotalSinImpuesto),
              descuento: descuentoMontoNum,
              descuentoPorcentaje: descuentoPctNum
            }
            : p
        }))
      } else {
        // Agregar nuevo producto con toda la información
        const nuevoProducto = {
          id: productoSeleccionado.id,
          nombre: productoSeleccionado.nombre,
          cantidad: cantidadNumerica,
          precio: precioUnitarioSeleccionado, // Precio con impuesto (para mostrar)
          precioSinImpuesto: precioSinImpuesto, // Precio sin impuesto (para cálculos)
          subtotal: Math.max(0, subtotalSinImpuesto),
          descuento: descuentoMontoNum,
          descuentoPorcentaje: descuentoPctNum,
          presentacion: presentacionSeleccionada?.presentacion || 'Unidad',
          variante: varianteSeleccionada || null,
          productoOriginal: productoSeleccionado // Guardar referencia completa del producto
        }
        setProductosSeleccionados([...productosSeleccionados, nuevoProducto])
      }
    }

    // Limpiar formulario después de agregar/editar
    setProductoSeleccionado(null)
    setCantidadProducto('1')
    setPrecioUnitario(0)
    setCostoUnitario(0)
    setPrecioUnitarioSeleccionado(0)
    setDescuentoPorcentaje('')
    setDescuentoMonto('')
    setSubtotalItem(0)
    setPresentacionSeleccionada(null)
    setVarianteSeleccionada(null)
    setTallaFiltro(null)
    setPanelAbierto(false)
    setEditandoProducto(null) // Asegurar que se limpia el estado de edición
    setIndiceEditando(null) // Limpiar también el índice
    busquedaRef.current?.focus()
  }

  // Manejar selección de cliente
  const handleSeleccionarCliente = (cliente) => {
    setClienteSeleccionado(cliente)
    const nombreCompleto = `${cliente.nombres || cliente.nombre || ''} ${cliente.apellidos || ''}`.trim()
    setBusquedaCliente(nombreCompleto)
    setMostrarSugerenciasCliente(false)

    // Actualizar formData con los datos del cliente
    setFormData(prev => ({
      ...prev,
      cliente: nombreCompleto,
      clienteId: cliente.id,
      direccionCliente: cliente.direccionPrincipal || cliente.direccion || ''
    }))
  }

  // Cerrar sugerencias de cliente al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (busquedaClienteRef.current && !busquedaClienteRef.current.contains(event.target)) {
        setMostrarSugerenciasCliente(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Manejar teclado en el buscador
  const handleKeyDown = (e) => {
    if (!mostrarSugerencias || productosSugeridos.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndiceSeleccionado(prev =>
        prev < productosSugeridos.length - 1 ? prev + 1 : prev
      )
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndiceSeleccionado(prev => prev > 0 ? prev - 1 : -1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (indiceSeleccionado >= 0 && indiceSeleccionado < productosSugeridos.length) {
        handleSeleccionarProducto(productosSugeridos[indiceSeleccionado])
      } else if (productosSugeridos.length > 0) {
        handleSeleccionarProducto(productosSugeridos[0])
      }
    } else if (e.key === 'Escape') {
      setMostrarSugerencias(false)
    }
  }

  // Toggle del panel
  const togglePanel = () => {
    setPanelAbierto(!panelAbierto)
  }

  // Manejar inicio del arrastre
  const handleMouseDown = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setArrastrando(true)
    inicioArrastreRef.current = e.clientX
    document.body.style.cursor = 'grabbing'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  // Manejar movimiento del arrastre
  const handleMouseMove = (e) => {
    if (!arrastrando || !inicioArrastreRef.current) return

    const deltaX = inicioArrastreRef.current - e.clientX

    // Si se arrastra hacia la izquierda más de 80px, ocultar el panel
    if (deltaX > 80) {
      setPanelAbierto(false)
      setArrastrando(false)
      inicioArrastreRef.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      return
    }
  }

  // Manejar fin del arrastre
  const handleMouseUp = () => {
    setArrastrando(false)
    inicioArrastreRef.current = null
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    document.removeEventListener('mousemove', handleMouseMove)
    document.removeEventListener('mouseup', handleMouseUp)
  }

  const handleGuardar = async () => {
    // Validaciones
    if (productosSeleccionados.length === 0) {
      alert('Debe agregar al menos un producto a la venta')
      return
    }

    if (!formData.vendedor || formData.vendedor.trim() === '') {
      alert('Debe seleccionar un vendedor')
      return
    }

    const almacenIdVenta =
      String(formData.almacen || '').trim() ||
      (currentLocation?.id && currentLocation.id !== 'all' ? currentLocation.id : '') ||
      almacenes[0]?.id ||
      'PRINCIPAL'

    if (!almacenIdVenta) {
      alert('Debe seleccionar un almacén / tienda antes de guardar la venta')
      return
    }

    try {
      // Preparar productos para guardar (sin referencias circulares)
      const productosParaGuardar = productosSeleccionados.map(p => ({
        productoId: p.id,
        codigoInterno: p.productoOriginal?.codigoInterno || '',
        codigoBarra: p.productoOriginal?.codigoBarra || '',
        nombre: p.nombre,
        cantidad: parseInt(p.cantidad) || 1,
        precioUnitario: parseFloat(p.precio) || 0,
        costoUnitario: p.productoOriginal?.precioCompra || 0,
        descuentoPorcentaje: p.descuentoPorcentaje || 0,
        descuentoMonto: parseFloat(p.descuento) || 0,
        subtotal: parseFloat(p.subtotal) || 0,
        presentacion: p.presentacion || 'Unidad',
        unidad: p.productoOriginal?.unidad || 'UNIDAD',
        variante: p.variante || null,
        talla: p.variante?.talla || p.talla || null,
        color: p.variante?.color || p.color || null
      }))

      // Calcular totales finales
      const TASA_IMPUESTO = 0.1525 // Impuesto a la renta 15.25%

      // Calcular el total de todos los productos (precio con impuesto incluido × cantidad - descuento)
      const totalProductos = productosSeleccionados.reduce((sum, p) => {
        const precioConImpuesto = parseFloat(p.precio) || 0
        const cantidad = parseInt(p.cantidad) || 1
        const descuento = parseFloat(p.descuento) || 0
        return sum + ((precioConImpuesto * cantidad) - descuento)
      }, 0)

      const descuentoGeneral = parseFloat(formData.descuento) || 0
      const totalDespuesDescuento = totalProductos - descuentoGeneral

      // Subtotal sin impuesto = Total - (Total × tasa de impuesto)
      const subtotalFinal = totalDespuesDescuento - (totalDespuesDescuento * TASA_IMPUESTO)

      // Base imponible = subtotal (precio sin impuesto)
      const baseImponible = subtotalFinal

      // Impuesto = Total - Subtotal
      const impuestoFinal = totalDespuesDescuento - subtotalFinal

      const icbperFinal = parseFloat(formData.icbper) || 0
      const totalFinal = subtotalFinal + impuestoFinal + icbperFinal

      // Estructura completa de la venta
      const ventaData = {
        // Información básica
        fecha: formData.fecha,
        fechaEntrega: formData.fechaEntrega,
        estado: 'Completada',

        // Información del vendedor y local
        vendedor: formData.vendedor,
        local: formData.local || almacenIdVenta,
        almacen: almacenIdVenta,
        almacenId: almacenIdVenta,

        // Información de facturación
        moneda: formData.moneda,
        tipoCambio: parseFloat(formData.tipoCambio) || 0,
        tipoComprobante: formData.tipoComprobante,

        // Productos
        productos: productosParaGuardar,
        // Unidades vendidas (suma de cantidades), no solo líneas del carrito
        totalProductos: productosSeleccionados.reduce(
          (sum, p) => sum + (parseInt(p.cantidad, 10) || 1),
          0
        ),

        // Totales
        subtotal: subtotalFinal,
        descuento: descuentoGeneral,
        baseImponible: baseImponible,
        impuesto: impuestoFinal,
        icbper: icbperFinal,
        total: totalFinal,

        // Retención
        retencion: formData.retencion || '',
        totalRetenido: parseFloat(formData.totalRetenido) || 0,

        // Forma de pago
        formaPago: formData.formaPago,

        // Información adicional
        direccionCliente: formData.direccionCliente || '',
        numeroOrdenCompra: formData.numeroOrdenCompra || '',
        anotacion: formData.anotacion || '',

        // Información del cliente (si se agrega en el futuro)
        cliente: formData.cliente || '',
        clienteId: formData.clienteId || '',

        // Metadatos
        createdAt: new Date().toISOString()
      }

      // Guardar en Firebase
      await saveVenta(ventaData, companyId)

      // Actualizar el stock de los productos vendidos
      const productos = await getProductos(companyId)
      let stocksPorAlmacen = []
      try {
        stocksPorAlmacen = await getStockAlmacen(null, companyId)
      } catch (err) {
        console.warn("No se pudo cargar stock detallado para actualizar", err)
      }

      for (const productoVendido of productosSeleccionados) {
        const productoId = productoVendido.id || productoVendido.productoId
        const cantidadVendida = parseInt(productoVendido.cantidad) || 1
        if (!productoId || cantidadVendida <= 0) continue

        // Buscar el producto original en la base de datos
        const productoOriginal = productos.find(p => p.id === productoId)

        if (productoOriginal) {
          // Descontar variantesStock si aplica (array: sigue siendo lectura-modificación)
          let variantesStockActualizado = null
          if (productoVendido.variante && productoVendido.variante.talla && productoVendido.variante.color) {
            variantesStockActualizado = (productoOriginal.variantesStock || []).map(v => {
              if (v.talla === productoVendido.variante.talla && v.color === productoVendido.variante.color) {
                return {
                  ...v,
                  cantidad: Math.max(0, (parseInt(v.cantidad) || 0) - cantidadVendida)
                };
              }
              return v;
            });
          }

          // Incremento atómico: evita que 2 ventas seguidas dejen vendidos=1 y stock mal
          await updateProducto(productoId, {
            stock: increment(-cantidadVendida),
            vendidos: increment(cantidadVendida),
            ...(variantesStockActualizado ? { variantesStock: variantesStockActualizado } : {})
          }, companyId)

          // Refrescar copia local por si el mismo producto aparece 2 veces en el carrito
          productoOriginal.stock = Math.max(0, (parseInt(productoOriginal.stock) || 0) - cantidadVendida)
          productoOriginal.vendidos = (parseInt(productoOriginal.vendidos) || 0) + cantidadVendida
          if (variantesStockActualizado) productoOriginal.variantesStock = variantesStockActualizado
          
          // Deducir stock de los almacenes (firma: productoId, almacenId, variantId, delta, companyId, meta)
          const talla = productoVendido.variante?.talla || productoVendido.talla || null
          const color = productoVendido.variante?.color || productoVendido.color || null
          const presentacion = productoVendido.presentacion || null
          const variantId = buildStockVariantId(productoId, talla, color, presentacion !== 'Unidad' ? presentacion : null)
          const meta = { talla, color, presentacion }

          let restanteParaDescontar = cantidadVendida
          const matchAlmacen = (s) => {
            const sid = String(s.almacenId || s.tiendaId || '')
            return sid && sid === String(almacenIdVenta) && s.productoId === productoId
          }
          const matchVariant = (s) => {
            const sVid = s.variantId || 'UNICO'
            if (variantId === 'UNICO') return !s.variantId || s.variantId === 'UNICO'
            return sVid === variantId || (talla && color && s.talla === talla && s.color === color)
          }

          const stockAlmacenSeleccionado = stocksPorAlmacen.find((s) => matchAlmacen(s) && matchVariant(s))
            || stocksPorAlmacen.find((s) => matchAlmacen(s))
            // Fallback: mismo producto aunque el id de tienda en el form no coincida exacto
            || stocksPorAlmacen.find((s) => s.productoId === productoId && (parseInt(s.cantidad) || 0) > 0 && matchVariant(s))
            || stocksPorAlmacen.find((s) => s.productoId === productoId && (parseInt(s.cantidad) || 0) > 0)

          if (stockAlmacenSeleccionado) {
            const cantAlmacen = parseInt(stockAlmacenSeleccionado.cantidad) || 0
            const aDescontar = Math.min(cantAlmacen, restanteParaDescontar)
            const sidAlmacen = String(stockAlmacenSeleccionado.almacenId || stockAlmacenSeleccionado.tiendaId || almacenIdVenta)
            if (aDescontar > 0 && sidAlmacen) {
              await updateStockAlmacen(
                productoId,
                sidAlmacen,
                stockAlmacenSeleccionado.variantId || variantId,
                -aDescontar,
                companyId,
                meta
              )
              stockAlmacenSeleccionado.cantidad = cantAlmacen - aDescontar
              restanteParaDescontar -= aDescontar
            }
          }

          // Si aún queda por descontar, descontar de otros almacenes que tengan stock
          if (restanteParaDescontar > 0) {
            const otrosStocks = stocksPorAlmacen.filter((s) => {
              const sid = String(s.almacenId || s.tiendaId || '')
              return sid && sid !== String(almacenIdVenta) && s.productoId === productoId && (parseInt(s.cantidad) || 0) > 0
            })
            for (const s of otrosStocks) {
              if (restanteParaDescontar <= 0) break
              const sid = String(s.almacenId || s.tiendaId || '')
              if (!sid) continue
              const cantAlmacen = parseInt(s.cantidad) || 0
              const aDescontar = Math.min(cantAlmacen, restanteParaDescontar)
              if (aDescontar <= 0) continue
              await updateStockAlmacen(
                productoId,
                sid,
                s.variantId || variantId,
                -aDescontar,
                companyId,
                { talla: s.talla || talla, color: s.color || color, presentacion: s.presentacion || presentacion }
              )
              s.cantidad = cantAlmacen - aDescontar
              restanteParaDescontar -= aDescontar
            }
          }

          // Si no había registros stock_almacen, crear/descontar en el almacén de la venta
          if (restanteParaDescontar > 0) {
            await updateStockAlmacen(
              productoId,
              almacenIdVenta,
              variantId,
              -restanteParaDescontar,
              companyId,
              meta
            )
          }
        } else {
          console.warn('No se encontró producto para descontar stock:', productoId)
        }
      }

      // Mostrar mensaje de éxito
      alert('✅ Venta guardada exitosamente. El stock de los productos ha sido actualizado.')

      // Preguntar si desea ver el registro o hacer otra venta
      const verRegistro = window.confirm('¿Deseas ver el registro de ventas ahora?')

      if (verRegistro) {
        navigate('/ventas')
      } else {
        // Reiniciar formulario si no quiere ir al registro
        setFormData({
          local: 'PRINCIPAL',
          almacen: 'PRINCIPAL',
          fecha: getCurrentDateSync(),
          vendedor: 'DIXONACUÑA',
          moneda: 'Soles',
          tipoCambio: 0,
          subtotal: 0,
          descuento: 0,
          impuesto: 0,
          icbper: 0,
          total: 0,
          retencion: '',
          totalRetenido: 0,
          formaPago: 'Contado',
          tipoComprobante: tipoFijo || 'NOTA VENTA',
          direccionCliente: '',
          fechaEntrega: getCurrentDateSync(),
          numeroOrdenCompra: '',
          totalProductos: 0,
          anotacion: '',
          cliente: '',
          clienteId: ''
        })
        setProductosSeleccionados([])
        setProductoSeleccionado(null)
        setPanelAbierto(false)
        setBusquedaProducto('')
      }
    } catch (error) {
      console.error('Error al guardar venta:', error)
      alert('Error al guardar la venta: ' + (error.message || 'Error desconocido'))
    }
  }

  const parseFechaOCR = (fechaRaw) => {
    const fallback = getCurrentDateSync()
    if (!fechaRaw) return fallback
    const texto = String(fechaRaw).trim()
    let m = texto.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/)
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    m = texto.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/)
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
    return fallback
  }

  // Procesar datos del OCR y cargar en la venta
  const handleProcesarDatosOCR = (datosOCR) => {
    if (!datosOCR || typeof datosOCR !== 'object') {
      alert('No hay datos extraídos para usar en la venta.')
      return
    }

    const TASA_IMPUESTO = 0.1525
    const nombreCliente = String(
      datosOCR.razonSocial || datosOCR.cliente || datosOCR.nombreCliente || ''
    ).trim()
    const ruc = String(datosOCR.ruc || datosOCR.numeroDocumento || '').replace(/\D/g, '')
    const fechaFormateada = parseFechaOCR(datosOCR.fecha)
    const formaPagoTexto = String(datosOCR.formaPago || datosOCR.condicion || '').toLowerCase()
    const formaPago = formaPagoTexto.includes('cred') ? 'Credito' : 'Contado'
    const tipoComprobante = ruc.length === 11 ? 'FACTURA' : ruc.length === 8 ? 'BOLETA' : 'NOTA VENTA'

    if (nombreCliente || ruc) {
      const ocrNombre = nombreCliente.toLowerCase()
      const clienteExistente = clientes.find((c) => {
        const nombreCompleto = `${c.nombres || c.nombre || ''} ${c.apellidos || ''}`.trim().toLowerCase()
        const razonSocial = (c.razonSocial || '').toLowerCase()
        const doc = String(c.numeroDocumento || c.documento || '').replace(/\D/g, '')
        return (
          (ruc && doc === ruc) ||
          (ocrNombre && (razonSocial === ocrNombre || nombreCompleto === ocrNombre)) ||
          (ocrNombre && (razonSocial.includes(ocrNombre) || nombreCompleto.includes(ocrNombre)))
        )
      })

      if (clienteExistente) {
        handleSeleccionarCliente(clienteExistente)
      } else {
        handleSeleccionarCliente({
          id: 'temp_' + Date.now(),
          nombres: nombreCliente || ruc,
          nombre: nombreCliente || ruc,
          razonSocial: nombreCliente,
          numeroDocumento: ruc,
          tipoDocumento: ruc.length === 11 ? 'RUC' : ruc.length === 8 ? 'DNI' : '',
          direccionPrincipal: datosOCR.direccion || datosOCR.direccionCliente || ''
        })
      }
    }

    const itemsOCR = Array.isArray(datosOCR.productos) ? datosOCR.productos : []
    const nuevosProductos = itemsOCR
      .map((p, idx) => {
        const descripcion = String(p.descripcion || p.nombre || p.producto || '').trim()
        if (!descripcion) return null
        const precio = Number(p.precioUnitario ?? p.precio ?? p.pUnitario ?? 0) || 0
        const cantidad = Number(p.cantidad ?? p.cant ?? 1) || 1
        const precioSinImpuesto = precio - precio * TASA_IMPUESTO
        const match = emparejarProductoOCR(descripcion, precio, productos)
        const catalogo = match.producto
        const variante = match.variante
          || (match.talla || match.color
            ? { talla: match.talla || '', color: match.color || '' }
            : null)
        if (!catalogo) return null
        return {
          id: catalogo.id,
          nombre: catalogo.nombre,
          codigo: catalogo.codigoInterno || catalogo.codigo || '',
          cantidad,
          precio,
          precioSinImpuesto,
          subtotal: Math.max(0, precioSinImpuesto * cantidad),
          descuento: 0,
          descuentoPorcentaje: 0,
          presentacion: 'Unidad',
          variante,
          talla: variante?.talla || match.talla || null,
          color: variante?.color || match.color || null,
          productoOriginal: catalogo || null
        }
      })
      .filter(Boolean)

    if (nuevosProductos.length > 0) {
      setProductosSeleccionados(nuevosProductos)
    }
    setBusquedaProducto('')
    setMostrarSugerencias(false)
    setProductoSeleccionado(null)
    setVarianteSeleccionada(null)
    setTallaFiltro(null)
    setPanelAbierto(false)

    setFormData((prev) => ({
      ...prev,
      fecha: fechaFormateada,
      fechaEntrega: fechaFormateada,
      formaPago,
      tipoComprobante,
      numeroOrdenCompra: datosOCR.numeroFactura || prev.numeroOrdenCompra || '',
      anotacion: 'Datos extraídos automáticamente mediante OCR.',
      cliente: nombreCliente || prev.cliente
    }))

    setShowOCRModal(false)
    alert('✅ Datos de OCR cargados en la venta.')
  }

  const handleReiniciar = () => {
    if (window.confirm('¿Está seguro de que desea reiniciar el formulario?')) {
      setFormData({
        local: 'PRINCIPAL',
        almacen: 'PRINCIPAL',
        fecha: getCurrentDateSync(),
        vendedor: 'DIXONACUÑA',
        moneda: 'Soles',
        tipoCambio: 0,
        subtotal: 0,
        descuento: 0,
        impuesto: 0,
        icbper: 0,
        total: 0,
        retencion: '',
        totalRetenido: 0,
        formaPago: 'Contado',
        tipoComprobante: tipoFijo || 'NOTA VENTA',
        direccionCliente: '',
        fechaEntrega: getCurrentDateSync(),
        numeroOrdenCompra: '',
        totalProductos: 0,
        anotacion: ''
      })
      setProductosSeleccionados([])
    }
  }

  return (
    <div className="min-h-screen pb-20 w-full" style={{ width: '100%', maxWidth: '100%', backgroundColor: 'var(--color-background)' }}>
      {/* Breadcrumb */}
      <div className="border-b px-4 sm:px-6 py-3" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
        <nav className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          <span style={{ color: 'var(--color-text)' }}>Ventas</span> / <span style={{ color: 'var(--color-text)' }}>{tipoFijo === 'BOLETA' ? 'Boleta' : 'Realizar venta'}</span>
        </nav>
      </div>

      <div className="flex flex-col lg:flex-row overflow-y-auto" style={{ height: 'calc(100vh - 180px)' }}>
        {/* Sección Izquierda - Detalles de Venta */}
        <div className="flex-1 border-r-0 lg:border-r p-4 sm:p-6 w-full" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <div className="space-y-4">
            {/* Local y Almacén */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Local:</label>
                <select
                  value={formData.local}
                  onChange={(e) => handleInputChange('local', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="PRINCIPAL">PRINCIPAL</option>
                  <option value="SECUNDARIO">SECUNDARIO</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Almacen:</label>
                <select
                  value={formData.almacen || ''}
                  onChange={(e) => handleInputChange('almacen', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="" disabled>Seleccione almacén</option>
                  {almacenes.length === 0 && <option value="PRINCIPAL">PRINCIPAL</option>}
                  {almacenes.map(alm => (
                    <option key={alm.id} value={alm.id}>{alm.nombre || alm.id}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Buscador de Cliente con Autocompletado */}
            <div className="space-y-3">
              <div className="relative" ref={busquedaClienteRef}>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cliente frecuente
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={busquedaCliente}
                      onChange={(e) => {
                        setBusquedaCliente(e.target.value)
                        setMostrarSugerenciasCliente(true)
                      }}
                      onKeyDown={(e) => {
                        if (!mostrarSugerenciasCliente || clientesSugeridos.length === 0) return

                        if (e.key === 'ArrowDown') {
                          e.preventDefault()
                          setIndiceSeleccionadoCliente(prev =>
                            prev < clientesSugeridos.length - 1 ? prev + 1 : prev
                          )
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault()
                          setIndiceSeleccionadoCliente(prev => prev > 0 ? prev - 1 : -1)
                        } else if (e.key === 'Enter') {
                          e.preventDefault()
                          if (indiceSeleccionadoCliente >= 0 && indiceSeleccionadoCliente < clientesSugeridos.length) {
                            handleSeleccionarCliente(clientesSugeridos[indiceSeleccionadoCliente])
                          } else if (clientesSugeridos.length > 0) {
                            handleSeleccionarCliente(clientesSugeridos[0])
                          }
                        } else if (e.key === 'Escape') {
                          setMostrarSugerenciasCliente(false)
                        }
                      }}
                      onFocus={() => {
                        if (clientesSugeridos.length > 0) {
                          setMostrarSugerenciasCliente(true)
                        }
                      }}
                      placeholder="Buscar cliente por nombre, documento, email..."
                      className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                    <Search
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                      size={20}
                    />

                    {/* Lista de Sugerencias de Clientes */}
                    {mostrarSugerenciasCliente && clientesSugeridos.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 border rounded-lg shadow-lg max-h-80 overflow-y-auto" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                        {clientesSugeridos.map((cliente, index) => (
                          <div
                            key={cliente.id}
                            onClick={() => handleSeleccionarCliente(cliente)}
                            onMouseEnter={() => setIndiceSeleccionadoCliente(index)}
                            className={`
                              px-4 py-3 cursor-pointer transition-colors
                              ${index === indiceSeleccionadoCliente
                                ? 'bg-primary-50 border-l-4 border-primary-600'
                                : 'hover:bg-gray-50'
                              }
                            `}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <p className="font-medium text-gray-900">
                                  {cliente.nombres || cliente.nombre || ''} {cliente.apellidos || ''}
                                  {cliente.razonSocial && ` - ${cliente.razonSocial}`}
                                </p>
                                <div className="flex items-center gap-4 mt-1 text-xs text-gray-500">
                                  {cliente.numeroDocumento && (
                                    <span>{cliente.tipoDocumento || 'DNI'}: {cliente.numeroDocumento}</span>
                                  )}
                                  {cliente.correoElectronico && (
                                    <span>{cliente.correoElectronico}</span>
                                  )}
                                  {cliente.telefono && (
                                    <span>{cliente.telefono}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Mensaje cuando no hay resultados */}
                    {mostrarSugerenciasCliente && busquedaCliente.trim() !== '' && clientesSugeridos.length === 0 && (
                      <div className="absolute z-50 w-full mt-1 border rounded-lg shadow-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                        <p className="text-sm text-center" style={{ color: 'var(--color-text-secondary)' }}>
                          No se encontraron clientes que coincidan con "{busquedaCliente}"
                        </p>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => setShowNuevoClienteModal(true)}
                    className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors flex items-center gap-2 text-sm font-medium whitespace-nowrap"
                    title="Registrar nuevo cliente"
                  >
                    <UserPlus size={18} />
                    Nuevo Cliente
                  </button>
                  <button
                    onClick={() => setShowOCRModal(true)}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-2 text-sm font-medium whitespace-nowrap shadow-sm"
                    title="Extraer datos de venta desde imagen"
                  >
                    <Scan size={18} />
                    Lector IA
                  </button>
                </div>
                {clienteSeleccionado && (
                  <div className="mt-2 p-2 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-sm text-green-800">
                      <strong>Cliente seleccionado:</strong> {clienteSeleccionado.nombres || clienteSeleccionado.nombre} {clienteSeleccionado.apellidos || ''}
                      {clienteSeleccionado.numeroDocumento && ` - ${clienteSeleccionado.tipoDocumento || 'DNI'}: ${clienteSeleccionado.numeroDocumento}`}
                    </p>
                  </div>
                )}
              </div>

              {/* Buscador de Productos con Autocompletado */}
              <div className="relative" ref={busquedaRef}>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  BUSCAR PRODUCTOS
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={busquedaProducto}
                    onChange={(e) => {
                      setBusquedaProducto(e.target.value)
                      setMostrarSugerencias(true)
                    }}
                    onKeyDown={handleKeyDown}
                    onFocus={() => {
                      if (productosSugeridos.length > 0) {
                        setMostrarSugerencias(true)
                      }
                    }}
                    placeholder="Escribe el nombre del producto..."
                    className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                  <Search
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                    size={20}
                  />
                </div>

                {/* Lista de Sugerencias */}
                {mostrarSugerencias && productosSugeridos.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 border rounded-lg shadow-lg max-h-80 overflow-y-auto" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                    {productosSugeridos.map((producto, index) => (
                      <div
                        key={producto.id}
                        onClick={() => handleSeleccionarProducto(producto)}
                        onMouseEnter={() => setIndiceSeleccionado(index)}
                        className={`
                          px-4 py-3 cursor-pointer transition-colors
                          ${index === indiceSeleccionado
                            ? 'bg-primary-50 border-l-4 border-primary-600'
                            : 'hover:bg-gray-50'
                          }
                        `}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <p className="font-medium text-gray-900">
                              {producto.nombre}
                            </p>
                            <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                              {producto.codigoInterno && (
                                <span>Código: {producto.codigoInterno}</span>
                              )}
                              {producto.precio > 0 && (
                                <span className="font-semibold text-primary-600">
                                  {formatCurrency(producto.precio)}
                                </span>
                              )}
                              {producto.stock !== undefined && (
                                <span>Stock: {producto.stock}</span>
                              )}
                            </div>
                          </div>
                          {producto.imagenes && producto.imagenes.length > 0 && (
                            <img
                              src={producto.imagenes[0].preview}
                              alt={producto.nombre}
                              className="w-12 h-12 object-cover rounded ml-3"
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Checkboxes */}
            <div className="flex gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verTallaColor}
                  onChange={(e) => setVerTallaColor(e.target.checked)}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-sm text-gray-700">Ver Talla color</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mostrarDetalle}
                  onChange={(e) => setMostrarDetalle(e.target.checked)}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-sm text-gray-700">Mostrar detalle</span>
              </label>
            </div>

            {/* Panel de Detalles del Producto Seleccionado - Deslizante */}
            {productoSeleccionado && (
              <div
                ref={panelRef}
                className={`mt-6 border border-gray-200 rounded-lg bg-white transition-all duration-300 ${panelAbierto ? 'block' : 'hidden'
                  }`}
                style={{ width: posicionPanel > 0 ? `${posicionPanel}px` : '100%' }}
              >
                {/* Barra de arrastre */}
                <div
                  className={`flex items-center justify-between bg-gray-50 border-b border-gray-200 px-4 py-2 cursor-grab active:cursor-grabbing select-none ${arrastrando ? 'bg-gray-200' : 'hover:bg-gray-100'
                    } transition-colors`}
                  onMouseDown={handleMouseDown}
                >
                  <div className="flex items-center gap-2">
                    <GripVertical size={16} className="text-gray-400" />
                    <span className="text-sm font-medium text-gray-700">Detalles del Producto</span>
                    <span className="text-xs text-gray-500">(Arrastra hacia la izquierda para ocultar)</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      togglePanel()
                    }}
                    className="text-gray-400 hover:text-gray-600 transition-colors p-1"
                    title={panelAbierto ? 'Ocultar panel' : 'Mostrar panel'}
                  >
                    <ChevronLeft size={20} />
                  </button>
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <p className="font-semibold text-gray-900 text-lg">
                        {productoSeleccionado.codigoInterno || productoSeleccionado.codigoBarra} - {productoSeleccionado.nombre}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-medium">
                          ✓ Stock disponible
                        </span>
                        <button className="px-2 py-1 bg-green-600 text-white rounded text-xs">
                          U +Todos
                        </button>
                        <button className="px-2 py-1 bg-blue-600 text-white rounded text-xs">
                          {productoSeleccionado.stock || 0} UNIDAD
                        </button>
                      </div>
                    </div>
                    <button
                      onClick={() => setProductoSeleccionado(null)}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    {/* Imagen del producto */}
                    <div>
                      {productoSeleccionado.imagenes && productoSeleccionado.imagenes.length > 0 && (
                        <div className="mb-4">
                          <img
                            src={productoSeleccionado.imagenes[0].preview}
                            alt={productoSeleccionado.nombre}
                            className="w-32 h-32 object-cover rounded border border-gray-200"
                          />
                        </div>
                      )}
                    </div>

                    {/* Información del producto */}
                    <div className="space-y-3">
                      {/* Cantidad */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Cantidad:</label>
                        <input
                          type="number"
                          min="1"
                          max={productoSeleccionado.stock || 999}
                          value={cantidadProducto}
                          onChange={(e) => setCantidadProducto(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Variantes disponibles (Por Pasos) */}
                  {productoSeleccionado.trabajaTallaColor === 'Si' && productoSeleccionado.variantesStock && productoSeleccionado.variantesStock.length > 0 && (
                    <div className="mt-4 space-y-4">
                      {/* Paso 1: Seleccionar Talla */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Paso 1: Seleccionar Talla</label>
                        <div className="flex flex-wrap gap-2">
                          {Array.from(new Set(productoSeleccionado.variantesStock.filter(v => (parseInt(v.cantidad) || 0) > 0).map(v => v.talla))).map((talla, idx) => (
                            <button
                              key={idx}
                              onClick={() => {
                                setTallaFiltro(talla);
                                setVarianteSeleccionada(null);
                              }}
                              className={`px-3 py-1 rounded text-sm ${tallaFiltro === talla
                                  ? 'bg-primary-600 text-white'
                                  : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'
                                }`}
                            >
                              {talla}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Paso 2: Seleccionar Color */}
                      {tallaFiltro && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Paso 2: Seleccionar Color</label>
                          <div className="flex flex-wrap gap-2">
                            {productoSeleccionado.variantesStock
                              .filter(v => v.talla === tallaFiltro && (parseInt(v.cantidad) || 0) > 0)
                              .map((variante, idx) => {
                                const cant = parseInt(variante.cantidad) || 0;
                                const isSelected = varianteSeleccionada?.talla === variante.talla && varianteSeleccionada?.color === variante.color;
                                return (
                                  <button
                                    key={idx}
                                    onClick={() => setVarianteSeleccionada(variante)}
                                    className={`px-3 py-1 rounded text-sm flex items-center gap-2 ${isSelected
                                        ? 'bg-primary-600 text-white'
                                        : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'
                                      }`}
                                  >
                                    <div 
                                      className="w-3 h-3 rounded-full border border-gray-300 shadow-sm" 
                                      style={{ backgroundColor: obtenerColorHex(variante.color) }}
                                    ></div>
                                    {variante.color} ({cant} disp.)
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Presentaciones disponibles */}
                  {productoSeleccionado.presentaciones && productoSeleccionado.presentaciones.length > 1 && (
                    <div className="mt-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">Presentación:</label>
                      <div className="flex flex-wrap gap-2">
                        {productoSeleccionado.presentaciones.map((pres, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleCambiarPresentacion(pres)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors border ${presentacionSeleccionada?.presentacion === pres.presentacion
                              ? 'bg-primary-50 border-primary-500 text-primary-700'
                              : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                              }`}
                          >
                            <div className="flex flex-col items-center">
                              <span>Precio {pres.presentacion.toLowerCase()}</span>
                              <span className="font-bold">{formatCurrency(parseFloat(pres.precioVenta) || parseFloat(productoSeleccionado.precio) || 0)}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Precio unitario */}
                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Precio unitario:</label>
                    {productoSeleccionado.presentaciones && productoSeleccionado.presentaciones.length > 1 && (
                      <div className="flex flex-wrap gap-2 mb-3">
                        {productoSeleccionado.presentaciones.map((pres, idx) => {
                          const cant = parseFloat(pres.cantidad) || 1;
                          const precioBase = cant === 1 
                             ? (parseFloat(pres.precioVenta) || parseFloat(productoSeleccionado.precio) || 0)
                             : (parseFloat(pres.precioUnitario) || (parseFloat(pres.precioVenta) / cant) || 0);
                          
                          const isActivo = Math.abs(precioUnitario - precioBase) < 0.01;
                          
                          return (
                            <button
                              key={idx}
                              onClick={() => {
                                setPrecioUnitario(precioBase);
                                setPrecioUnitarioSeleccionado(precioBase);
                              }}
                              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors border ${
                                isActivo 
                                  ? 'bg-blue-50 border-blue-300 text-blue-700 shadow-sm' 
                                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                              }`}
                            >
                              Tarifa x {pres.presentacion} (S/ {precioBase.toFixed(2)})
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex items-center gap-2 w-full">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={precioUnitario}
                        onChange={(e) => {
                          const nuevoPrecio = parseFloat(e.target.value) || 0
                          setPrecioUnitario(nuevoPrecio)
                          setPrecioUnitarioSeleccionado(nuevoPrecio)
                        }}
                        className="flex-1 w-full px-3 py-2 border border-gray-300 rounded bg-orange-50 focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                      <span className="text-green-600">✓</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{presentacionSeleccionada?.presentacion || 'UNIDAD'}</p>
                  </div>

                  {/* Costo unitario */}
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Costo unitario:</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={costoUnitario}
                      onChange={(e) => setCostoUnitario(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>

                  {/* Precio unitario seleccionado */}
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Precio unitario seleccionado:</label>
                    <input
                      type="text"
                      value={formatCurrency(precioUnitarioSeleccionado)}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded bg-gray-50"
                    />
                  </div>

                  {/* Descuento */}
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Descuento (%):</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={descuentoPorcentaje}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const v = e.target.value.replace(',', '.')
                          if (v === '' || /^\d*\.?\d*$/.test(v)) setDescuentoPorcentaje(v)
                        }}
                        placeholder="0"
                        className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Descuento (S/):</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={descuentoMonto}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const v = e.target.value.replace(',', '.')
                          if (!(v === '' || /^\d*\.?\d*$/.test(v))) return
                          setDescuentoMonto(v)
                          if (v === '' || v === '.') return
                          const monto = Math.round((parseFloat(v) || 0) * 100) / 100
                          const cantidadNumerica = parseFloat(cantidadProducto) || 0
                          const base = precioUnitarioSeleccionado * cantidadNumerica
                          if (base > 0) {
                            const porcentaje = Math.round((monto / base) * 10000) / 100
                            setDescuentoPorcentaje(String(porcentaje))
                          }
                        }}
                        placeholder="0"
                        className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                  </div>

                  {/* Total del item */}
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Total:</label>
                    <input
                      type="text"
                      value={formatCurrency((precioUnitarioSeleccionado * (parseFloat(cantidadProducto) || 0)) - (parseFloat(descuentoMonto) || 0))}
                      readOnly
                      className="w-full px-3 py-2 border border-gray-300 rounded bg-gray-50 font-semibold"
                    />
                  </div>

                  {/* Botón Agregar/Actualizar */}
                  <button
                    onClick={handleAgregarProductoAVenta}
                    className="mt-4 w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                  >
                    {editandoProducto ? 'Actualizar' : 'Agregar'}
                  </button>
                </div>
              </div>
            )}

            {/* Botón para mostrar panel cuando está oculto */}
            {productoSeleccionado && !panelAbierto && (
              <button
                onClick={togglePanel}
                className="mt-6 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors flex items-center gap-2"
              >
                <ChevronRight size={20} />
                <span>Mostrar detalles del producto</span>
              </button>
            )}

            {/* Área de Productos Agregados */}
            <div className="mt-6 border border-gray-200 rounded-lg p-4 min-h-[400px]">
              {/* Mostrar Total arriba del carrito */}
              {productosSeleccionados.length > 0 && (
                <div className="mb-4 pb-4 border-b border-gray-200">
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-semibold text-gray-900">Total:</span>
                    <span className="text-xl font-bold text-primary-600">{formatCurrency(formData.total)}</span>
                  </div>
                </div>
              )}

              {productosSeleccionados.length === 0 ? (
                <div className="flex items-center justify-center h-full text-gray-400">
                  <div className="text-center">
                    <ShoppingCart size={48} className="mx-auto mb-2" />
                    <p>No hay productos agregados</p>
                    <p className="text-sm">Escribe el nombre del producto en el buscador para agregar</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {productosSeleccionados.map((producto, index) => (
                    <div key={`${producto.id}-${index}`} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">{producto.nombre}</p>
                        <p className="text-sm text-gray-600">
                          Cantidad: {producto.cantidad} | Precio: {formatCurrency(producto.precio)}
                          {producto.presentacion && ` | ${producto.presentacion}`}
                          {producto.variante && ` | T: ${producto.variante.talla} - C: ${producto.variante.color}`}
                        </p>
                        {producto.descuento > 0 && (
                          <p className="text-xs text-orange-600">Descuento: {formatCurrency(producto.descuento)}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleEditarProducto(producto, index)}
                          className="text-blue-600 hover:text-blue-800 p-2 transition-colors"
                          title="Editar producto"
                        >
                          <Edit size={18} />
                        </button>
                        <button
                          onClick={() => handleEliminarProducto(index)}
                          className="text-red-600 hover:text-red-800 p-2 transition-colors"
                          title="Eliminar producto"
                        >
                          <X size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sección Derecha - Facturación Electrónica */}
        <div className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l p-4 sm:p-6" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <h3 className="text-lg font-semibold text-gray-900 mb-4">FACTURACION ELECTRONICA</h3>

          <div className="space-y-3">
            {/* Fecha */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Fecha:</label>
              <input
                type="date"
                value={formData.fecha}
                onChange={(e) => handleInputChange('fecha', e.target.value)}
                className="w-full sm:w-36 px-2 py-1 border border-gray-300 rounded text-sm bg-white focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>

            {/* Vendedor */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Vendedor:</label>
              <select
                value={formData.vendedor}
                onChange={(e) => handleInputChange('vendedor', e.target.value)}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm"
              >
                {vendedores.length > 0 ? (
                  vendedores.map(v => {
                    const nombreVendedor = obtenerNombreUsuario(v);
                    return (
                      <option key={v.id} value={nombreVendedor}>
                        {nombreVendedor}
                      </option>
                    )
                  })
                ) : (
                  <>
                    <option value={obtenerNombreUsuario(user)}>
                      {obtenerNombreUsuario(user)}
                    </option>
                    <option value="OTRO">OTRO</option>
                  </>
                )}
              </select>
            </div>

            {/* Moneda */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Moneda:</label>
              <select
                value={formData.moneda}
                onChange={(e) => handleInputChange('moneda', e.target.value)}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm"
              >
                <option value="Soles">Soles</option>
                <option value="Dolares">Dólares</option>
              </select>
            </div>

            {/* Tipo de cambio */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Tipo de cambio:</label>
              <input
                type="text"
                value={formatCurrency(formData.tipoCambio)}
                readOnly
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right bg-gray-50"
              />
            </div>

            {/* Subtotal */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Subtotal:</label>
              <input
                type="text"
                value={formatCurrency(formData.subtotal)}
                readOnly
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right bg-gray-50"
              />
            </div>

            {/* Descuento */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Descuento:</label>
              <input
                type="text"
                inputMode="decimal"
                value={formData.descuento === '' || formData.descuento == null ? '' : String(formData.descuento)}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const v = e.target.value.replace(',', '.')
                  if (v === '' || /^\d*\.?\d*$/.test(v)) {
                    handleInputChange('descuento', v)
                  }
                }}
                onBlur={() => {
                  const n = Math.round((parseFloat(formData.descuento) || 0) * 100) / 100
                  handleInputChange('descuento', n)
                }}
                placeholder="0"
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right bg-red-50"
              />
            </div>

            {/* Impuesto */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Impuesto (15.25%):</label>
              <input
                type="text"
                value={formatCurrency(formData.impuesto)}
                readOnly
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right bg-gray-50"
              />
            </div>

            {/* ICBPER */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">ICBPER:</label>
              <input
                type="number"
                value={formData.icbper}
                onChange={(e) => handleInputChange('icbper', parseFloat(e.target.value) || 0)}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right"
              />
            </div>

            {/* Total */}
            <div className="flex items-center justify-between border-t border-gray-300 pt-2">
              <label className="text-sm font-semibold text-gray-900">Total:</label>
              <input
                type="text"
                value={formatCurrency(formData.total)}
                readOnly
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right font-semibold bg-yellow-50"
              />
            </div>

            {/* Retención */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Retención:</label>
              <select
                value={formData.retencion}
                onChange={(e) => handleInputChange('retencion', e.target.value)}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm"
              >
                <option value="">Seleccione</option>
                <option value="IGV">IGV</option>
                <option value="Renta">Renta</option>
              </select>
            </div>

            {/* Total Retenido */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Total Retenido:</label>
              <input
                type="text"
                value={formData.totalRetenido.toFixed(2)}
                readOnly
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right bg-gray-50"
              />
            </div>

            {/* Forma de Pago */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Forma de Pago:</label>
              <select
                value={formData.formaPago}
                onChange={(e) => handleInputChange('formaPago', e.target.value)}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm"
              >
                <option value="Contado">Contado</option>
                <option value="Credito">Crédito</option>
              </select>
            </div>

            {/* Tipo comprobante */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Tipo comprobante:</label>
              <select
                value={formData.tipoComprobante}
                onChange={(e) => handleInputChange('tipoComprobante', e.target.value)}
                disabled={!!tipoFijo}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm"
              >
                <option value="NOTA VENTA">NOTA VENTA</option>
                <option value="FACTURA">FACTURA</option>
                <option value="BOLETA">BOLETA</option>
              </select>
            </div>

            {/* Dirección de cliente */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Dirección de cliente:</label>
              <select
                value={formData.direccionCliente}
                onChange={(e) => handleInputChange('direccionCliente', e.target.value)}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm"
              >
                <option value="">Seleccione</option>
                <option value="Dirección 1">Dirección 1</option>
              </select>
            </div>

            {/* Fecha de entrega */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Fecha de entrega:</label>
              <input
                type="date"
                value={formData.fechaEntrega}
                onChange={(e) => handleInputChange('fechaEntrega', e.target.value)}
                className="w-full sm:w-36 px-2 py-1 border border-gray-300 rounded text-sm bg-white focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>

            {/* N° de Orden compra */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">N° de Orden compra:</label>
              <input
                type="text"
                value={formData.numeroOrdenCompra}
                onChange={(e) => handleInputChange('numeroOrdenCompra', e.target.value)}
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm"
              />
            </div>

            {/* Total de productos */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="text-sm font-medium text-gray-700">Total de productos:</label>
              <input
                type="text"
                value={formData.totalProductos}
                readOnly
                className="w-full sm:w-32 px-2 py-1 border border-gray-300 rounded text-sm text-right bg-gray-50"
              />
            </div>

            {/* Botón Redactar anotación */}
            <button className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium flex items-center justify-center gap-2 mt-4">
              <Plus size={16} />
              Redactar anotación
            </button>
          </div>
        </div>
      </div>

      {/* Footer con botones */}
      <div className="fixed bottom-0 left-0 right-0 border-t px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <button
            onClick={() => setShowOCRModal(true)}
            className="w-full sm:w-auto px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
            title="Lector de Imagen OCR - Extraer datos de venta desde imágenes"
          >
            <Scan size={18} />
            LECTOR DE IMAGEN
          </button>
          <button
            onClick={handleGuardar}
            className="w-full sm:w-auto px-6 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2 font-semibold shadow-md"
            title="Guardar la venta en el registro (F6)"
          >
            <Save size={20} />
            Guardar Venta
          </button>
          <button
            onClick={handleReiniciar}
            className="w-full sm:w-auto px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
          >
            <RotateCcw size={18} />
            Reiniciar
          </button>
          <button className="w-full sm:w-auto px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center justify-center gap-2">
            <X size={18} />
            Cancelar
          </button>
        </div>
        <div className="flex gap-2">
          <button className="px-3 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors text-sm">
            Tipo Cambio Sunat
          </button>
          <button className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm">
            EMISION A SUNAT
          </button>
        </div>
      </div>

      {/* Modal de Nuevo Cliente */}
      {showNuevoClienteModal && (
        <ModalNuevoCliente
          onClose={() => setShowNuevoClienteModal(false)}
          onSave={async (clienteData) => {
            try {
              const nuevoCliente = await saveCliente(clienteData, companyId)
              // Recargar lista de clientes
              const clientesData = await getClientes(companyId)
              setClientes(clientesData)
              // Seleccionar el nuevo cliente automáticamente
              handleSeleccionarCliente(nuevoCliente)
              setShowNuevoClienteModal(false)
              alert('✅ Cliente registrado exitosamente')
            } catch (error) {
              console.error('Error al guardar cliente:', error)
              alert('Error al guardar cliente: ' + (error.message || 'Error desconocido'))
            }
          }}
        />
      )}

      {/* Modal de Lector de Imagen OCR */}
      {showOCRModal && (
        <ModalOCR
          onClose={() => setShowOCRModal(false)}
          onProcess={handleProcesarDatosOCR}
        />
      )}

      {/* Modal para Seleccionar Variante antes de añadir defrente */}
      {mostrarModalVariante && productoSeleccionado && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-primary-600 text-white px-6 py-4 flex items-center justify-between rounded-t-lg">
              <h2 className="text-xl font-bold">Seleccionar Variante</h2>
              <button
                onClick={() => {
                  setMostrarModalVariante(false);
                  setProductoSeleccionado(null);
                }}
                className="text-white hover:text-gray-200 transition-colors p-1 rounded-full hover:bg-primary-700"
              >
                <X size={24} />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <h3 className="font-medium text-gray-900">{productoSeleccionado.nombre}</h3>
              
              {/* Paso 1: Seleccionar Talla */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Paso 1: Seleccionar Talla</label>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set(productoSeleccionado.variantesStock?.filter(v => (parseInt(v.cantidad) || 0) > 0).map(v => v.talla) || [])).map((talla, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setTallaFiltro(talla);
                      }}
                      className={`px-4 py-2 rounded-lg font-medium transition-colors border ${tallaFiltro === talla
                          ? 'bg-primary-600 text-white border-primary-600'
                          : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'
                        }`}
                    >
                      {talla}
                    </button>
                  ))}
                </div>
              </div>

              {/* Paso 2: Seleccionar Color */}
              {tallaFiltro && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Paso 2: Seleccionar Color</label>
                  <div className="flex flex-wrap gap-2">
                    {productoSeleccionado.variantesStock
                      ?.filter(v => v.talla === tallaFiltro && (parseInt(v.cantidad) || 0) > 0)
                      .map((variante, idx) => {
                        const cant = parseInt(variante.cantidad) || 0;
                        return (
                          <button
                            key={idx}
                            onClick={() => {
                              setVarianteSeleccionada(variante);
                              setTallaFiltro(variante.talla);
                              setMostrarModalVariante(false);
                              setPanelAbierto(true);
                            }}
                            className="px-4 py-2 rounded-lg font-medium transition-colors border bg-white text-gray-700 hover:bg-primary-50 hover:text-primary-700 border-gray-300 hover:border-primary-300 flex items-center gap-2"
                          >
                            <div 
                              className="w-4 h-4 rounded-full border border-gray-300 shadow-sm" 
                              style={{ backgroundColor: obtenerColorHex(variante.color) }}
                            ></div>
                            {variante.color} ({cant} disp.)
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Componente Modal de Nuevo Cliente
const ModalNuevoCliente = ({ onClose, onSave }) => {
  const [tipoCliente, setTipoCliente] = useState('persona') // 'persona' o 'empresa'
  const [formData, setFormData] = useState({
    tipoDocumento: 'DNI',
    numeroDocumento: '',
    nombres: '',
    apellidos: '',
    razonSocial: '',
    direccionPrincipal: '',
    ubigeo: '',
    telefono: '',
    correoElectronico: '',
    grupo: 'GENERAL',
    estadoSistema: 'ACTIVO',
    referencia: '',
    regimen: ''
  })
  const [mostrarMas, setMostrarMas] = useState(false)
  const [saving, setSaving] = useState(false)

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleGuardar = async () => {
    // Validaciones básicas
    if (tipoCliente === 'persona') {
      if (!formData.nombres || !formData.numeroDocumento) {
        alert('Por favor complete los campos requeridos (Nombres y Número de Documento)')
        return
      }
    } else {
      if (!formData.razonSocial || !formData.numeroDocumento) {
        alert('Por favor complete los campos requeridos (Razón Social y Número de Documento)')
        return
      }
    }

    setSaving(true)
    try {
      const clienteData = {
        tipoCliente,
        tipoDocumento: formData.tipoDocumento,
        numeroDocumento: formData.numeroDocumento,
        nombres: tipoCliente === 'persona' ? formData.nombres : '',
        apellidos: tipoCliente === 'persona' ? formData.apellidos : '',
        razonSocial: tipoCliente === 'empresa' ? formData.razonSocial : '',
        direccionPrincipal: formData.direccionPrincipal,
        ubigeo: formData.ubigeo,
        telefono: formData.telefono,
        correoElectronico: formData.correoElectronico,
        grupo: formData.grupo,
        estadoSistema: formData.estadoSistema,
        referencia: formData.referencia,
        regimen: tipoCliente === 'empresa' ? formData.regimen : ''
      }

      await onSave(clienteData)
    } catch (error) {
      console.error('Error al guardar:', error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="bg-primary-600 text-white px-6 py-4 flex items-center justify-between rounded-t-lg">
          <h2 className="text-xl font-bold">Nuevo Cliente</h2>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 transition-colors p-1 rounded-full hover:bg-primary-700"
          >
            <X size={24} />
          </button>
        </div>

        {/* Contenido */}
        <div className="p-6 space-y-6">
          {/* Tipo de Cliente */}
          <div className="flex gap-4 border-b border-gray-200 pb-4">
            <button
              onClick={() => {
                setTipoCliente('persona')
                // Resetear tipo de documento a DNI cuando se cambia a persona si no es DNI ni CE
                if (formData.tipoDocumento !== 'DNI' && formData.tipoDocumento !== 'CE') {
                  handleInputChange('tipoDocumento', 'DNI')
                }
              }}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${tipoCliente === 'persona'
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              Persona
            </button>
            <button
              onClick={() => {
                setTipoCliente('empresa')
                // Resetear tipo de documento a RUC cuando se cambia a empresa
                if (formData.tipoDocumento !== 'RUC') {
                  handleInputChange('tipoDocumento', 'RUC')
                }
              }}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${tipoCliente === 'empresa'
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              Empresa/ Persona con Negocio (RUC)
            </button>
          </div>

          {/* Formulario */}
          <div className="grid grid-cols-2 gap-4">
            {/* Columna Izquierda */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tipo de Documento
                </label>
                <select
                  value={formData.tipoDocumento}
                  onChange={(e) => handleInputChange('tipoDocumento', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {tipoCliente === 'persona' ? (
                    <>
                      <option value="DNI">DNI</option>
                      <option value="CE">CE</option>
                    </>
                  ) : (
                    <option value="RUC">RUC</option>
                  )}
                </select>
              </div>

              {tipoCliente === 'persona' ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Nombres de Cliente *
                    </label>
                    <input
                      type="text"
                      value={formData.nombres}
                      onChange={(e) => handleInputChange('nombres', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="Ingrese nombres"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Razón Social *
                    </label>
                    <input
                      type="text"
                      value={formData.razonSocial}
                      onChange={(e) => handleInputChange('razonSocial', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="Ingrese razón social"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Régimen
                    </label>
                    <select
                      value={formData.regimen}
                      onChange={(e) => handleInputChange('regimen', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="">Seleccione régimen</option>
                      <option value="Nuevo RUS (Régimen Único Simplificado)">Nuevo RUS (Régimen Único Simplificado)</option>
                      <option value="RER (Régimen Especial de Renta)">RER (Régimen Especial de Renta)</option>
                      <option value="RMT (Régimen MYPE Tributario)">RMT (Régimen MYPE Tributario)</option>
                      <option value="Régimen General">Régimen General</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Dirección Principal
                </label>
                <input
                  type="text"
                  value={formData.direccionPrincipal}
                  onChange={(e) => handleInputChange('direccionPrincipal', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Ingrese dirección"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Telefono
                </label>
                <input
                  type="text"
                  value={formData.telefono}
                  onChange={(e) => handleInputChange('telefono', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Ingrese teléfono"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Grupo
                </label>
                <select
                  value={formData.grupo}
                  onChange={(e) => handleInputChange('grupo', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="GENERAL">GENERAL</option>
                  <option value="VIP">VIP</option>
                  <option value="CORPORATIVO">CORPORATIVO</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Referencia
                </label>
                <input
                  type="text"
                  value={formData.referencia}
                  onChange={(e) => handleInputChange('referencia', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Ingrese referencia"
                />
              </div>
            </div>

            {/* Columna Derecha */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Numero de Documento *
                </label>
                <input
                  type="text"
                  value={formData.numeroDocumento}
                  onChange={(e) => handleInputChange('numeroDocumento', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Ingrese número de documento"
                />
              </div>

              {tipoCliente === 'persona' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Apellidos
                  </label>
                  <input
                    type="text"
                    value={formData.apellidos}
                    onChange={(e) => handleInputChange('apellidos', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    placeholder="Ingrese apellidos"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Ubigeo
                </label>
                <input
                  type="text"
                  value={formData.ubigeo}
                  onChange={(e) => handleInputChange('ubigeo', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Ingrese ubigeo"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Correo Electrónico
                </label>
                <input
                  type="email"
                  value={formData.correoElectronico}
                  onChange={(e) => handleInputChange('correoElectronico', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="correo@ejemplo.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Estado en Sistema
                </label>
                <select
                  value={formData.estadoSistema}
                  onChange={(e) => handleInputChange('estadoSistema', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="ACTIVO">ACTIVO</option>
                  <option value="INACTIVO">INACTIVO</option>
                </select>
              </div>
            </div>
          </div>

          {/* Botón Ver más */}
          <div className="pt-4 border-t border-gray-200">
            <button
              onClick={() => setMostrarMas(!mostrarMas)}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors flex items-center gap-2 text-sm font-medium"
            >
              <Plus size={18} />
              Ver más
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
          >
            Cancelar
          </button>
          <button
            onClick={handleGuardar}
            disabled={saving}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {saving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                Guardando...
              </>
            ) : (
              <>
                <Save size={18} />
                Guardar
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

// Componente Modal de Lector de Imagen OCR
const ModalOCR = ({ onClose, onProcess }) => {
  const [imagen, setImagen] = useState(null)
  const [imagenPreview, setImagenPreview] = useState(null)
  const [procesando, setProcesando] = useState(false)
  const [resultadoOCR, setResultadoOCR] = useState(null)
  const fileInputRef = useRef(null)

  const handleSeleccionarImagen = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      const dataUrl = await archivoAImagenOcr(file)
      const jpeg = dataUrlAArchivoJpeg(dataUrl, String(file.name || 'documento').replace(/\.pdf$/i, '') + '.jpg')
      setImagen(jpeg)
      setImagenPreview(dataUrl)
    } catch (err) {
      alert(err.message || 'Selecciona una imagen o un PDF')
    }
  }

  const handleProcesarOCR = async () => {
    if (!imagen) {
      alert('Por favor selecciona una imagen primero')
      return
    }

    setProcesando(true)
    setResultadoOCR(null)

    try {
      const reader = new FileReader();
      reader.readAsDataURL(imagen);

      reader.onloadend = async () => {
        try {
          const base64Image = reader.result;
          console.log("📤 Enviando imagen a OCR:", base64Image.substring(0, 50) + "...");

          const data = await extractInvoiceFromImage(base64Image)
          console.log("✅ Respuesta OCR recibida:", data);

          if (data.success && data.invoice) {
            setResultadoOCR(data.invoice);
            alert('✅ Imagen procesada. Ahora puedes verificar y corregir los datos.');
          } else {
            throw new Error('La respuesta del servidor no contiene datos válidos de factura.');
          }

        } catch (innerError) {
          console.error('Error procesando fetch:', innerError);
          alert(`Error al procesar: ${innerError.message}`);
        } finally {
          setProcesando(false);
        }
      };

    } catch (error) {
      console.error('Error al iniciar lectura:', error);
      alert('Error crítico al leer el archivo.');
      setProcesando(false);
    }
  }

  // Manejadores para edición manual
  const handleDataChange = (field, value) => {
    setResultadoOCR(prev => ({ ...prev, [field]: value }));
  };

  const handleProductChange = (index, field, value) => {
    const nuevosProductos = [...(resultadoOCR.productos || [])];
    nuevosProductos[index] = { ...nuevosProductos[index], [field]: value };

    // Recalcular total de línea si cambia cantidad o precio
    if (field === 'cantidad' || field === 'precioUnitario') {
      const cant = parseFloat(nuevosProductos[index].cantidad) || 0;
      const prec = parseFloat(nuevosProductos[index].precioUnitario) || 0;
      nuevosProductos[index].total = cant * prec;
    }

    setResultadoOCR(prev => ({ ...prev, productos: nuevosProductos }));
  };

  const agregarProducto = () => {
    const nuevosProductos = [...(resultadoOCR.productos || []), { descripcion: '', cantidad: 1, precioUnitario: 0, total: 0 }];
    setResultadoOCR(prev => ({ ...prev, productos: nuevosProductos }));
  };

  const eliminarProducto = (index) => {
    const nuevosProductos = (resultadoOCR.productos || []).filter((_, i) => i !== index);
    setResultadoOCR(prev => ({ ...prev, productos: nuevosProductos }));
  };

  const handleUsarDatos = () => {
    if (resultadoOCR) {
      onProcess(resultadoOCR)
      onClose()
    }
  }

  const handleLimpiar = () => {
    setImagen(null)
    setImagenPreview(null)
    setResultadoOCR(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center p-4 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[95vh] overflow-y-auto flex flex-col md:flex-row"
        style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
      >
        {/* Lado Izquierdo: Imagen */}
        <div className="w-full md:w-5/12 p-4 border-r border-gray-200 bg-gray-50 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-gray-700">Imagen Original</h3>
            {imagen && (
              <button
                onClick={handleLimpiar}
                className="text-xs text-red-600 hover:text-red-800 underline"
              >
                Cambiar Imagen
              </button>
            )}
          </div>

          <div className="flex-1 flex items-start justify-center border border-gray-300 rounded-lg bg-white overflow-auto relative min-h-[300px]">
            {imagenPreview ? (
              <img
                src={imagenPreview}
                alt="Factura"
                className="max-w-full object-contain"
              />
            ) : (
              <div className="text-center p-8 mt-10">
                <Scan size={48} className="mx-auto text-gray-400 mb-4" />
                <p className="text-gray-500 mb-4">Sube una imagen o un PDF para comenzar</p>
                <label className="px-4 py-2 bg-indigo-600 text-white rounded-lg cursor-pointer hover:bg-indigo-700 transition">
                  Seleccionar Archivo
                  <input
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    className="hidden"
                    onChange={handleSeleccionarImagen}
                    ref={fileInputRef}
                  />
                </label>
              </div>
            )}
          </div>

          {imagen && !procesando && !resultadoOCR && (
            <button
              onClick={handleProcesarOCR}
              className="mt-4 w-full py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-bold shadow-lg transition transform hover:scale-[1.02]"
            >
              🔍 Procesar con IA
            </button>
          )}

          {procesando && (
            <div className="mt-4 text-center p-4 bg-indigo-50 rounded-lg border border-indigo-100">
              <RotateCcw size={24} className="animate-spin text-indigo-600 mx-auto mb-2" />
              <p className="text-indigo-800 font-medium">Leyendo documento...</p>
              <p className="text-xs text-indigo-600 mt-1">Por favor espere...</p>
            </div>
          )}
        </div>

        {/* Lado Derecho: Resultados Editables */}
        <div className="w-full md:w-7/12 p-5 flex flex-col bg-white">
          <div className="flex items-center justify-between mb-4 pb-2 border-b">
            <h2 className="text-xl font-bold flex items-center gap-2 text-gray-800">
              <FileText size={24} className="text-indigo-600" />
              Datos Extraídos (Editable)
            </h2>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
              <X size={24} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto pr-2">
            {!resultadoOCR ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-50 py-10">
                <FileText size={64} className="mb-4" />
                <p>Aquí podrás editar los datos extraídos</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Datos Principales Editables */}
                <div className="bg-indigo-50 p-4 rounded-lg border border-indigo-100 grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">RUC / DNI</label>
                    <input
                      type="text"
                      value={resultadoOCR.ruc || ''}
                      onChange={(e) => handleDataChange('ruc', e.target.value)}
                      className="w-full px-2 py-1 border border-gray-300 rounded bg-white focus:ring-2 focus:ring-indigo-500 font-mono"
                      placeholder="Ej: 20123456789"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Fecha Emisión</label>
                    <input
                      type="text"
                      value={resultadoOCR.fecha || ''}
                      onChange={(e) => handleDataChange('fecha', e.target.value)}
                      className="w-full px-2 py-1 border border-gray-300 rounded bg-white focus:ring-2 focus:ring-indigo-500"
                      placeholder="DD/MM/YYYY"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Razón Social / Cliente</label>
                    <input
                      type="text"
                      value={resultadoOCR.razonSocial || ''}
                      onChange={(e) => handleDataChange('razonSocial', e.target.value)}
                      className="w-full px-2 py-1 border border-gray-300 rounded bg-white focus:ring-2 focus:ring-indigo-500 font-bold text-gray-800"
                      placeholder="Nombre del cliente o empresa"
                    />
                  </div>
                </div>

                {/* Tabla Productos Editable */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="font-bold text-sm uppercase text-gray-600">Productos Detectados</h4>
                    <button
                      onClick={agregarProducto}
                      className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded hover:bg-green-200 font-medium flex items-center gap-1"
                    >
                      <Plus size={14} /> Agregar Item
                    </button>
                  </div>
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-100 text-gray-600 text-left">
                        <tr>
                          <th className="p-2 font-medium w-16">Cant.</th>
                          <th className="p-2 font-medium">Descripción</th>
                          <th className="p-2 font-medium w-20 text-right">P.Unit</th>
                          <th className="p-2 font-medium w-20 text-right">Total</th>
                          <th className="p-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {resultadoOCR.productos?.map((prod, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="p-1">
                              <input
                                type="text"
                                value={prod.cantidad}
                                onChange={(e) => handleProductChange(idx, 'cantidad', e.target.value)}
                                className="w-full p-1 border rounded text-center"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                value={prod.descripcion}
                                onChange={(e) => handleProductChange(idx, 'descripcion', e.target.value)}
                                className="w-full p-1 border rounded"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                value={prod.precioUnitario}
                                onChange={(e) => handleProductChange(idx, 'precioUnitario', e.target.value)}
                                className="w-full p-1 border rounded text-right"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                value={prod.total}
                                onChange={(e) => handleProductChange(idx, 'total', e.target.value)}
                                className="w-full p-1 border rounded text-right font-mono bg-gray-50"
                              />
                            </td>
                            <td className="p-1 text-center">
                              <button
                                onClick={() => eliminarProducto(idx)}
                                className="text-red-400 hover:text-red-600"
                              >
                                <Trash size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {(!resultadoOCR.productos || resultadoOCR.productos.length === 0) && (
                      <div className="p-4 text-center text-gray-400 italic text-sm">
                        No hay productos. Agrega uno manualmente.
                      </div>
                    )}
                  </div>
                </div>

                {/* Totales Editables */}
                <div className="grid grid-cols-2 gap-4 border-t pt-4">
                  <div>
                    <label className="block text-xs text-gray-500">Subtotal</label>
                    <input
                      type="text"
                      value={resultadoOCR.subtotal}
                      onChange={(e) => handleDataChange('subtotal', e.target.value)}
                      className="w-full p-1 border rounded text-right bg-gray-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500">IGV / Impuestos</label>
                    <input
                      type="text"
                      value={resultadoOCR.igv}
                      onChange={(e) => handleDataChange('igv', e.target.value)}
                      className="w-full p-1 border rounded text-right bg-gray-50"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-sm font-bold text-gray-700">TOTAL FINAL</label>
                    <input
                      type="text"
                      value={resultadoOCR.total}
                      onChange={(e) => handleDataChange('total', e.target.value)}
                      className="w-full p-2 border-2 border-indigo-200 rounded text-right font-bold text-xl text-indigo-700 bg-indigo-50 focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {resultadoOCR && (
            <div className="pt-6 mt-auto border-t flex gap-3">
              <button
                onClick={onClose}
                className="flex-1 py-3 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition"
              >
                Cancelar
              </button>
              <button
                onClick={handleUsarDatos}
                className="flex-[2] py-3 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 shadow-md transition flex items-center justify-center gap-2"
              >
                <Plus size={20} />
                Usar Datos en Venta
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default RealizarVenta

