import re

with open('src/pages/Dashboard.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Add import for useLocation
import_str = "import { useAuth } from '../contexts/AuthContext'"
new_import_str = "import { useAuth } from '../contexts/AuthContext'\nimport { useLocation } from '../contexts/LocationContext'"
if 'useLocation' not in content:
    content = content.replace(import_str, new_import_str)

# 2. Add currentLocation inside Dashboard
dash_str = "const Dashboard = () => {"
new_dash_str = "const Dashboard = () => {\n  const { currentLocation } = useLocation();"
if 'const { currentLocation } = useLocation();' not in content:
    content = content.replace(dash_str, new_dash_str)

# 3. Add filter logic inside ventasFiltradas
filter_str = """    var ventasFiltradas = ventas.filter(venta => {
      // Excluir ventas anuladas
      if (venta.estado === 'Anulada') {
        return false
      }"""
new_filter_str = """    var ventasFiltradas = ventas.filter(venta => {
      // Excluir ventas anuladas
      if (venta.estado === 'Anulada') {
        return false
      }
      
      // Filtrar por tienda actual
      if (currentLocation && currentLocation.id !== 'all') {
        const ventaLocal = venta.local || venta.localId || venta.tiendaId || venta.tienda_id;
        const ventaLocalId = typeof ventaLocal === 'object' ? ventaLocal?.id : ventaLocal;
        if (ventaLocalId !== currentLocation.id) {
          return false;
        }
      }"""
content = content.replace(filter_str, new_filter_str)

with open('src/pages/Dashboard.jsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("Success")
