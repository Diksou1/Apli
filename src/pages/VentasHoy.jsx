import { useState, useEffect } from 'react'
import { TrendingUp, Utensils, Calendar } from 'lucide-react'
import { useCurrency } from '../contexts/CurrencyContext'
import { useAppLocation } from '../contexts/LocationContext'
import { useAuth } from '../contexts/AuthContext'
import { getVentas, getProductos, getStockAlmacen } from '../utils/firebaseUtils'
import { getCurrentDateSync } from '../utils/dateUtils'

const VentasHoy = () => {
  const { formatCurrency } = useCurrency()
  const { currentLocation } = useAppLocation()
  const { company } = useAuth()
  const [ventas, setVentas] = useState([])
  const [todosProductos, setTodosProductos] = useState([])
  const [stocksAlmacen, setStocksAlmacen] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedDate, setSelectedDate] = useState(getCurrentDateSync())

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true)
        const [ventasData, prodData, stocksData] = await Promise.all([
          getVentas(),
          getProductos(company?.id),
          getStockAlmacen(null, company?.id)
        ])
        setVentas(ventasData || [])
        setTodosProductos(prodData || [])
        setStocksAlmacen(stocksData || [])
      } catch (error) {
        console.error('Error al cargar datos:', error)
      } finally {
        setLoading(false)
      }
    }
    if (company?.id) {
      loadData()
    } else {
      // Fallback si no hay companyId aún (ej. en carga inicial)
      loadData()
    }
  }, [company?.id])

  // Filtrar ventas por fecha seleccionada y que estén Completadas
  const ventasHoyList = ventas.filter(v => {
    if (v.estado !== 'Completada') return false;
    if (!v.fecha) return false;
    
    // Validar si la fecha coincide con la seleccionada
    if (typeof v.fecha === 'string' && v.fecha.startsWith(selectedDate)) {
      return true;
    }
    return false;
  })

  // Calcular productos más vendidos
  const productosVendidosMap = new Map()
  ventasHoyList.forEach(venta => {
    if (venta.productos) {
      venta.productos.forEach(p => {
        const prodId = p.id || p.productoId;
        const nombre = p.nombre || 'Desconocido'
        
        // --- Validación de Tienda por Producto ---
        if (currentLocation && currentLocation.id !== 'all') {
          // Buscamos el producto original en el catálogo
          const productoOriginal = todosProductos.find(orig => orig.id === prodId || orig.nombre === nombre);
          
          if (productoOriginal) {
            const prodAlmacen = productoOriginal.almacen || 'PRINCIPAL';
            const hasStockInLocation = stocksAlmacen.some(s => s.productoId === productoOriginal.id && s.almacenId === currentLocation.id);
            
            // Si el producto no pertenece a la tienda actual y tampoco tiene stock asignado a esta tienda, lo ignoramos
            if (prodAlmacen !== currentLocation.id && !hasStockInLocation) {
              return; // Saltar este producto
            }
          } else {
            // Si no se encuentra el producto original, pero la venta sí pertenece explícitamente a otra tienda
            // evaluamos si la venta fue en esta tienda o no.
            const ventaLocal = venta.local || '';
            const selectedLocalName = currentLocation.name || '';
            const esVentaDeEstaTienda = (
              venta.tiendaId === currentLocation.id ||
              venta.almacenId === currentLocation.id ||
              venta.almacen === currentLocation.id ||
              (selectedLocalName && ventaLocal.toLowerCase().trim() === selectedLocalName.toLowerCase().trim())
            );
            if (!esVentaDeEstaTienda) {
              return; // Saltar producto desconocido si la venta no es de esta tienda
            }
          }
        }
        // ------------------------------------------

        const cantidad = parseInt(p.cantidad) || 0
        const subtotal = parseFloat(p.subtotal) || (parseFloat(p.precioUnitario || p.precio || 0) * cantidad)
        
        if (productosVendidosMap.has(nombre)) {
          const actual = productosVendidosMap.get(nombre)
          productosVendidosMap.set(nombre, {
            ...actual,
            cantidad: actual.cantidad + cantidad,
            total: actual.total + subtotal
          })
        } else {
          productosVendidosMap.set(nombre, {
            nombre: nombre,
            cantidad: cantidad,
            total: subtotal
          })
        }
      })
    }
  })

  const topProductosCantidad = Array.from(productosVendidosMap.values())
    .sort((a, b) => b.cantidad - a.cantidad)

  const topProductosMonto = Array.from(productosVendidosMap.values())
    .sort((a, b) => b.total - a.total)

  const maxCantidad = topProductosCantidad.length > 0 ? topProductosCantidad[0].cantidad : 1;
  const maxTotal = topProductosMonto.length > 0 ? topProductosMonto[0].total : 1;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Cargando datos de ventas...</p>
        </div>
      </div>
    )
  }

  const isToday = selectedDate === getCurrentDateSync()

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-6" style={{ color: 'var(--color-text)' }}>Ventas de Hoy</h1>
        </div>
        <div className="flex items-center">
          <div className="relative">
            <input 
              type="date" 
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-primary-100 text-primary-800 px-4 py-2 pl-10 rounded-lg font-bold border-none outline-none cursor-pointer focus:ring-2 focus:ring-primary-500 w-full"
            />
            <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 text-primary-600" size={18} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Columna Platos (Cantidad) */}
        <div className="card">
          <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
            <Utensils className="text-blue-600" size={24} />
            Platos
          </h2>
          <div className="space-y-6">
            {topProductosCantidad.length === 0 && (
              <div className="text-center py-8">
                <Utensils size={48} className="mx-auto text-gray-300 mb-3" />
                <p className="text-gray-500 font-medium">No hay ventas registradas el {selectedDate.split('-').reverse().join('/')}.</p>
              </div>
            )}
            {topProductosCantidad.map((producto, idx) => {
              const widthPercentage = (producto.cantidad / maxCantidad) * 100;
              return (
                <div key={`cant-${idx}`} className="flex flex-col gap-1 mb-3">
                  <div className="text-sm font-semibold text-gray-800 text-center truncate w-full" title={producto.nombre}>
                    {producto.nombre}
                  </div>
                  <div className="w-full flex justify-center items-center">
                    <div className="w-full bg-gray-100 rounded-full h-8 relative flex justify-center items-center overflow-hidden">
                      <div 
                        className="bg-blue-500 h-full rounded-full transition-all duration-500 absolute left-1/2 top-0 -translate-x-1/2"
                        style={{ width: `${widthPercentage}%` }}
                      ></div>
                      <span className={`relative z-10 text-sm font-bold whitespace-nowrap px-2 ${widthPercentage > 15 ? 'text-white drop-shadow-md' : 'text-gray-700'}`}>
                        {producto.cantidad} un.
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Columna Ventas (Monto) */}
        <div className="card">
          <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
            <TrendingUp className="text-green-600" size={24} />
            Ventas
          </h2>
          <div className="space-y-6">
            {topProductosMonto.length === 0 && (
              <div className="text-center py-8">
                <TrendingUp size={48} className="mx-auto text-gray-300 mb-3" />
                <p className="text-gray-500 font-medium">No hay ventas registradas el {selectedDate.split('-').reverse().join('/')}.</p>
              </div>
            )}
            {topProductosMonto.map((producto, idx) => {
              const widthPercentage = (producto.total / maxTotal) * 100;
              return (
                <div key={`monto-${idx}`} className="flex flex-col gap-1 mb-3">
                  <div className="text-sm font-semibold text-gray-800 text-center truncate w-full" title={producto.nombre}>
                    {producto.nombre}
                  </div>
                  <div className="w-full flex justify-center items-center">
                    <div className="w-full bg-gray-100 rounded-full h-8 relative flex justify-center items-center overflow-hidden">
                      <div 
                        className="bg-green-500 h-full rounded-full transition-all duration-500 absolute left-1/2 top-0 -translate-x-1/2"
                        style={{ width: `${widthPercentage}%` }}
                      ></div>
                      <span className={`relative z-10 text-sm font-bold whitespace-nowrap px-2 ${widthPercentage > 20 ? 'text-white drop-shadow-md' : 'text-gray-700'}`}>
                        {formatCurrency(producto.total)}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default VentasHoy
