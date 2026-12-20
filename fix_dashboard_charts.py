import re

with open('src/pages/Dashboard.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Update imports
import_str = "import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, PieChart, Pie, LineChart, Line } from 'recharts'"
new_import_str = "import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, PieChart, Pie, LineChart, Line, AreaChart, Area, ComposedChart, ErrorBar } from 'recharts'"
content = content.replace(import_str, new_import_str)

# 2. Update tipoGrafico state
state_str = "const [tipoGrafico, setTipoGrafico] = useState('vertical')"
new_state_str = "const [tipoGrafico, setTipoGrafico] = useState('Barras (Vertical / Horizontal)')"
content = content.replace(state_str, new_state_str)

# 3. Replace the Gráficos Principales section
old_charts_str = """      {/* Fila de Gráficos Principales */}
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
        </div>"""

new_charts_str = """      {/* Acciones y Selector de Gráfica */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mt-6">
        <div className="flex gap-2">
          <button className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition-colors text-sm font-medium shadow-sm">
            <Download size={16} />
            Excel
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg transition-colors text-sm font-medium shadow-sm">
            <Download size={16} />
            PDF
          </button>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-500">Tipo de gráfico:</label>
          <select 
            value={tipoGrafico}
            onChange={(e) => setTipoGrafico(e.target.value)}
            className="border-gray-200 rounded-lg text-sm shadow-sm focus:ring-blue-500 focus:border-blue-500 p-2 border"
          >
            <option value="Barras (Vertical / Horizontal)">Barras (Vertical / Horizontal)</option>
            <option value="Líneas (Tendencias)">Líneas (Tendencias)</option>
            <option value="Áreas (Volúmenes)">Áreas (Volúmenes)</option>
            <option value="Circular (Proporciones)">Circular (Proporciones)</option>
            <option value="Velas Japonesas (Volatilidad)">Velas Japonesas (Volatilidad)</option>
          </select>
        </div>
      </div>

      {/* Fila de Gráficos Principales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
        {/* Ventas por Vendedor */}
        <div className="card p-4 border border-gray-100 shadow-sm bg-white">
          <h3 className="text-lg font-semibold mb-4 text-gray-900">Ventas por Vendedor</h3>
          <ResponsiveContainer width="100%" height={300}>
            {tipoGrafico === 'Barras (Vertical / Horizontal)' ? (
              <BarChart data={ventasPorVendedorData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <YAxis dataKey="nombre" type="category" stroke="#6b7280" width={120} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
              </BarChart>
            ) : tipoGrafico === 'Líneas (Tendencias)' ? (
              <LineChart data={ventasPorVendedorData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="nombre" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Line type="monotone" dataKey="ventas" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            ) : tipoGrafico === 'Áreas (Volúmenes)' ? (
              <AreaChart data={ventasPorVendedorData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="nombre" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Area type="monotone" dataKey="ventas" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.3} />
              </AreaChart>
            ) : tipoGrafico === 'Circular (Proporciones)' ? (
              <PieChart>
                <Pie data={ventasPorVendedorData} dataKey="ventas" nameKey="nombre" cx="50%" cy="50%" outerRadius={100} label>
                  {ventasPorVendedorData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'][index % 5]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
              </PieChart>
            ) : (
              // Velas Japonesas (Simulated with ComposedChart + ErrorBars)
              <ComposedChart data={ventasPorVendedorData.map(v => ({ ...v, min: v.ventas * 0.8, max: v.ventas * 1.2, error: [v.ventas * 0.2, v.ventas * 0.2] }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="nombre" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#0ea5e9" radius={[4, 4, 4, 4]} maxBarSize={30}>
                  <ErrorBar dataKey="error" width={4} strokeWidth={2} stroke="#475569" />
                </Bar>
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Ventas por Tipo de Comprobante */}
        <div className="card p-4 border border-gray-100 shadow-sm bg-white">
          <h3 className="text-lg font-semibold mb-4 text-gray-900">Ventas por Tipo de Comprobante</h3>
          <ResponsiveContainer width="100%" height={300}>
            {tipoGrafico === 'Barras (Vertical / Horizontal)' ? (
              <BarChart data={ventasPorTipoComprobanteData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <YAxis dataKey="tipo" type="category" stroke="#6b7280" width={120} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            ) : tipoGrafico === 'Líneas (Tendencias)' ? (
              <LineChart data={ventasPorTipoComprobanteData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="tipo" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Line type="monotone" dataKey="ventas" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            ) : tipoGrafico === 'Áreas (Volúmenes)' ? (
              <AreaChart data={ventasPorTipoComprobanteData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="tipo" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Area type="monotone" dataKey="ventas" stroke="#10b981" fill="#10b981" fillOpacity={0.3} />
              </AreaChart>
            ) : tipoGrafico === 'Circular (Proporciones)' ? (
              <PieChart>
                <Pie data={ventasPorTipoComprobanteData} dataKey="ventas" nameKey="tipo" cx="50%" cy="50%" outerRadius={100} label>
                  {ventasPorTipoComprobanteData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#10b981', '#0ea5e9', '#f59e0b', '#ef4444', '#8b5cf6'][index % 5]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
              </PieChart>
            ) : (
              // Velas Japonesas
              <ComposedChart data={ventasPorTipoComprobanteData.map(v => ({ ...v, min: v.ventas * 0.8, max: v.ventas * 1.2, error: [v.ventas * 0.2, v.ventas * 0.2] }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="tipo" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#10b981" radius={[4, 4, 4, 4]} maxBarSize={30}>
                  <ErrorBar dataKey="error" width={4} strokeWidth={2} stroke="#475569" />
                </Bar>
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>"""

content = content.replace(old_charts_str, new_charts_str)

with open('src/pages/Dashboard.jsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("Charts successfully replaced")
