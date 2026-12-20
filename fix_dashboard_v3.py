import re

with open('src/pages/Dashboard.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Imports
content = content.replace(
    "import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts'",
    "import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, PieChart, Pie, LineChart, Line } from 'recharts'"
)

# 2. State variable
content = content.replace(
    "const [currentDate, setCurrentDate] = useState(new Date())",
    "const [currentDate, setCurrentDate] = useState(new Date())\n  const [tipoGrafico, setTipoGrafico] = useState('vertical')"
)

# 3. Header
old_header = """<div className="w-full">
            <h1 className="text-2xl md:text-3xl font-bold break-words" style={{ color: 'var(--color-text)' }}>Dashboard</h1>

          </div>"""
new_header = """<div className="w-full">
            <h1 className="text-2xl md:text-3xl font-bold break-words" style={{ color: 'var(--color-text)' }}>Dashboard</h1>
            <p className="text-sm md:text-base mt-1" style={{ color: 'var(--color-text-secondary)' }}>Panel de control y estadísticas</p>
          </div>"""
content = content.replace(old_header, new_header)

# 4. StatCards Definitions
old_stat_cards = """  const statCards = [
    {
      title: 'RECHAZADOS',
      value: comprobantesStats.rechazados,
      label: 'Comprobantes',
      icon: XCircle,
      bgColor: 'bg-red-100',
      iconColor: 'text-red-600',
      textColor: 'text-red-800'
    },
    {
      title: 'ENVIADOS',
      value: comprobantesStats.enviados,
      label: 'Comprobantes',
      icon: Send,
      bgColor: 'bg-orange-100',
      iconColor: 'text-orange-600',
      textColor: 'text-orange-800'
    },
    {
      title: 'NO GENERADOS',
      value: comprobantesStats.noGenerados,
      label: 'Comprobantes',
      icon: AlertCircle,
      bgColor: 'bg-orange-100',
      iconColor: 'text-orange-600',
      textColor: 'text-orange-800'
    },
    {
      title: 'GENERADOS',
      value: comprobantesStats.generados,
      label: 'Comprobantes',
      icon: FileText,
      bgColor: 'bg-blue-100',
      iconColor: 'text-blue-600',
      textColor: 'text-blue-800'
    },
    {
      title: 'ACEPTADOS',
      value: comprobantesStats.aceptados,
      label: 'Comprobantes',
      icon: CheckCircle,
      bgColor: 'bg-green-100',
      iconColor: 'text-green-600',
      textColor: 'text-green-800'
    }
  ]"""

new_stat_cards = """  const ticketPromedio = ventasFiltradas.length > 0 ? totalVentas / ventasFiltradas.length : 0;

  const statCards = [
    {
      title: 'MESAS OCUPADAS',
      value: "0",
      label: 'Estado del salón',
      icon: FileText,
      bgColor: 'bg-white',
      iconColor: 'text-blue-500',
      textColor: 'text-gray-900',
      iconBg: 'bg-blue-100'
    },
    {
      title: 'MERMAS DÍA',
      value: formatCurrency(0),
      label: 'Insumos perdidos',
      icon: XCircle,
      bgColor: 'bg-white',
      iconColor: 'text-red-500',
      textColor: 'text-gray-900',
      iconBg: 'bg-red-100'
    },
    {
      title: 'TICKET PROMEDIO',
      value: formatCurrency(ticketPromedio),
      label: 'Gasto por comensal',
      icon: TrendingUp,
      bgColor: 'bg-white',
      iconColor: 'text-purple-500',
      textColor: 'text-gray-900',
      iconBg: 'bg-purple-100'
    },
    {
      title: 'VENTAS Y PLATOS',
      value: formatCurrency(totalVentas),
      label: 'Facturación total',
      icon: DollarSign,
      bgColor: 'bg-white',
      iconColor: 'text-green-500',
      textColor: 'text-gray-900',
      iconBg: 'bg-green-100'
    }
  ];

  const productosVendidosMap = new Map();
  ventasFiltradas.forEach(v => {
    if (v.productos) {
      v.productos.forEach(p => {
        const nombre = p.nombre || 'Desconocido';
        const monto = parseFloat(p.subtotal || p.precio * p.cantidad || 0);
        if (productosVendidosMap.has(nombre)) {
          productosVendidosMap.set(nombre, productosVendidosMap.get(nombre) + monto);
        } else {
          productosVendidosMap.set(nombre, monto);
        }
      });
    }
  });
  const top10Productos = Array.from(productosVendidosMap.entries())
    .map(([name, value]) => ({ name, value: convertValue(value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  const categoriasMap = new Map();
  ventasFiltradas.forEach(v => {
    if (v.productos) {
      v.productos.forEach(p => {
        const cat = p.categoria || 'General';
        const monto = parseFloat(p.subtotal || p.precio * p.cantidad || 0);
        if (categoriasMap.has(cat)) {
          categoriasMap.set(cat, categoriasMap.get(cat) + monto);
        } else {
          categoriasMap.set(cat, monto);
        }
      });
    }
  });
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];
  const participacionCategoria = Array.from(categoriasMap.entries())
    .map(([name, value]) => ({ name, value: convertValue(value) }))
    .sort((a, b) => b.value - a.value);

  const ventasPorDiaMap = new Map();
  ventasFiltradas.forEach(v => {
    if (v.fecha) {
      const fecha = v.fecha.split('T')[0];
      const monto = parseFloat(v.total || v.montoTotal || 0);
      if (ventasPorDiaMap.has(fecha)) {
        ventasPorDiaMap.set(fecha, ventasPorDiaMap.get(fecha) + monto);
      } else {
        ventasPorDiaMap.set(fecha, monto);
      }
    }
  });
  const ventasPorDiaData = Array.from(ventasPorDiaMap.entries())
    .map(([fecha, total]) => ({ fecha, total: convertValue(total) }))
    .sort((a, b) => a.fecha > b.fecha ? 1 : -1);"""
content = content.replace(old_stat_cards, new_stat_cards)

# 5. JSX layout updates
old_stat_cards_jsx = """        {/* Tarjetas de Estadísticas Principales */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-6">
          {statCards.map((stat, index) => {
            const Icon = stat.icon
            return (
              <div 
                key={index}
                className="card p-3 md:p-6 flex flex-col items-center justify-center text-center transition-transform hover:scale-105"
                style={{ 
                  boxShadow: 'var(--shadow-md)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div className={`p-2 md:p-3 rounded-full ${stat.bgColor} ${stat.iconColor} mb-2 md:mb-4`}>
                  <Icon size={20} className="md:w-6 md:h-6" />
                </div>
                <div className={`text-xl md:text-3xl font-bold ${stat.textColor} mb-1`}>
                  {stat.value}
                </div>
                <div className="text-[10px] md:text-sm font-medium text-gray-500 uppercase tracking-wide break-words w-full px-1">
                  {stat.title}
                </div>
              </div>
            )
          })}
        </div>"""

new_stat_cards_jsx = """        {/* Tarjetas de Estadísticas Principales */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {statCards.map((stat, index) => {
            const Icon = stat.icon
            return (
              <div 
                key={index}
                className="card p-4 md:p-6 flex flex-col items-center justify-center text-center transition-transform hover:scale-105 border border-gray-100 shadow-sm bg-white"
              >
                <div className={`p-3 rounded-full ${stat.iconBg} ${stat.iconColor} mb-3`}>
                  <Icon size={24} />
                </div>
                <div className="text-xs font-bold text-blue-800 uppercase tracking-wider mb-1">
                  {stat.title}
                </div>
                <div className="text-2xl md:text-3xl font-bold text-gray-900 mb-1">
                  {stat.value}
                </div>
                <div className="text-xs text-gray-500">
                  {stat.label}
                </div>
              </div>
            )
          })}
        </div>

        {/* Action Buttons & Graph Selector */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 py-2 mt-4">
          <div className="flex gap-2">
            <button className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
              <Download size={16} /> Excel
            </button>
            <button className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
              <Download size={16} /> PDF
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">Tipo de gráfico:</span>
            <select
              value={tipoGrafico}
              onChange={(e) => setTipoGrafico(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="vertical">Barras (Vertical / Horizontal)</option>
              <option value="lineas">Líneas</option>
            </select>
          </div>
        </div>"""
content = content.replace(old_stat_cards_jsx, new_stat_cards_jsx)

# 6. Replace everything between {/* Fila de Gráficos Principales */} and {/* Panel de Chat IA Flotante */}
start_marker = "      {/* Fila de Gráficos Principales */}"
end_marker = "      {/* Panel de Chat IA Flotante */}"

start_index = content.find(start_marker)
end_index = content.find(end_marker)

if start_index != -1 and end_index != -1:
    new_charts_jsx = """      {/* Fila de Gráficos Principales */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
          <div className="card p-4 border border-gray-100 shadow-sm bg-white">
            <h3 className="text-lg font-semibold mb-4 text-gray-900">Ventas por Vendedor</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={ventasPorVendedorData} layout={tipoGrafico === 'vertical' ? 'vertical' : 'horizontal'}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                {tipoGrafico === 'vertical' ? (
                  <>
                    <XAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                    <YAxis dataKey="nombre" type="category" stroke="#6b7280" width={120} />
                  </>
                ) : (
                  <>
                    <XAxis dataKey="nombre" stroke="#6b7280" />
                    <YAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                  </>
                )}
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#0ea5e9" radius={[4, 4, 4, 4]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card p-4 border border-gray-100 shadow-sm bg-white">
            <h3 className="text-lg font-semibold mb-4 text-gray-900">Ventas por Tipo de Comprobante</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={ventasPorTipoComprobanteData} layout={tipoGrafico === 'vertical' ? 'vertical' : 'horizontal'}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                {tipoGrafico === 'vertical' ? (
                  <>
                    <XAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                    <YAxis dataKey="tipo" type="category" stroke="#6b7280" width={120} />
                  </>
                ) : (
                  <>
                    <XAxis dataKey="tipo" stroke="#6b7280" />
                    <YAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                  </>
                )}
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#10b981" radius={[4, 4, 4, 4]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Fila 2: Gráfica Lineal de Ventas */}
        <div className="card p-4 border border-gray-100 shadow-sm bg-white mt-6">
          <div className="flex flex-wrap justify-between items-center mb-6 border-b pb-4">
            <div>
              <div className="text-sm text-gray-500">Ventas</div>
              <div className="text-2xl font-bold">{formatCurrency(totalVentas)}</div>
            </div>
            <div className="text-gray-300 hidden md:block">—</div>
            <div>
              <div className="text-sm text-gray-500">Pérdidas</div>
              <div className="text-2xl font-bold">{formatCurrency(0)}</div>
            </div>
            <div className="text-gray-300 hidden md:block">=</div>
            <div>
              <div className="text-sm text-blue-500 font-medium">Ventas netas (Utilidad bruta)</div>
              <div className="text-2xl font-bold text-blue-600">{formatCurrency(totalVentas)}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Ticket Promedio</div>
              <div className="text-2xl font-bold">{formatCurrency(ticketPromedio)}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Clientes Atendidos</div>
              <div className="text-2xl font-bold">{ventasFiltradas.length}</div>
            </div>
          </div>
          
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={ventasPorDiaData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="fecha" tickFormatter={(val) => {
                const date = new Date(val + 'T12:00:00');
                return date.getDate();
              }} />
              <YAxis />
              <Tooltip formatter={(value) => formatCurrency(value)} />
              <Line type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 8 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Fila 3: Top Productos y Participación */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <div className="card p-4 border border-gray-100 shadow-sm bg-white lg:col-span-2">
            <h3 className="text-lg font-semibold mb-4 text-gray-900">Top 10 Productos</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={top10Productos} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" width={150} tick={{fontSize: 12}} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="value" fill="#d1d5db" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          
          <div className="flex flex-col gap-6">
            <div className="card p-4 border border-gray-100 shadow-sm bg-white flex-1">
              <h3 className="text-lg font-semibold mb-4 text-gray-900">Participación por Categoría</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={participacionCategoria}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {participacionCategoria.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            
            <div className="card p-4 border border-gray-100 shadow-sm bg-white flex-1">
              <h3 className="text-lg font-semibold mb-4 text-gray-900">Estado de Comprobantes</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Aceptados</span>
                  <span className="font-bold text-green-600">{comprobantesStats.aceptados}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Rechazados</span>
                  <span className="font-bold text-red-600">{comprobantesStats.rechazados}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Enviados</span>
                  <span className="font-bold text-orange-600">{comprobantesStats.enviados}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
\n"""
    content = content[:start_index] + new_charts_jsx + content[end_index:]

with open('src/pages/Dashboard.jsx', 'w', encoding='utf-8') as f:
    f.write(content)

print('Success')
