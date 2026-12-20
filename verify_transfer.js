const filasIntermedias = [
  { almacen: 'Zapatillas adulto', total: 315, hasGranular: false, stockPorCol: {} },
  { almacen: 'Tienda Polos Apolos', total: 10, hasGranular: false, stockPorCol: {} }
];

const totalVariantes = 325;
const columnas = [
  { key: 'T40||Gris' }, { key: 'T40||Rojo' }, { key: 'T40||Morado' }, { key: 'T40||Blanco' },
  { key: 'T39||Gris' }, { key: 'T39||Rojo' }, { key: 'T39||Morado' }, { key: 'T39||Blanco' },
  { key: 'T38||Gris' }, { key: 'T38||Rojo' }, { key: 'T38||Morado' }, { key: 'T38||Blanco' },
];

const totalPorCol = {
  'T40||Gris': 30, 'T40||Rojo': 40, 'T40||Morado': 10, 'T40||Blanco': 15,
  'T39||Gris': 30, 'T39||Rojo': 10, 'T39||Morado': 25, 'T39||Blanco': 40,
  'T38||Gris': 35, 'T38||Rojo': 25, 'T38||Morado': 15, 'T38||Blanco': 50,
};

const granularAsignadoPorCol = {};
columnas.forEach(col => granularAsignadoPorCol[col.key] = 0);

const tiendasSinGranular = filasIntermedias.filter(f => !f.hasGranular && f.total > 0);
const totalSinGranular = tiendasSinGranular.reduce((sum, f) => sum + f.total, 0);

const unassignedPorCol = {};
columnas.forEach(col => {
  unassignedPorCol[col.key] = Math.max(0, (totalPorCol[col.key] || 0) - granularAsignadoPorCol[col.key]);
});

const filas = filasIntermedias.map(f => {
  if (!f.hasGranular && f.total > 0 && totalVariantes > 0) {
    let nuevoTotalFila = 0;
    columnas.forEach(col => {
      const disponible = unassignedPorCol[col.key];
      const proporcion = totalSinGranular > 0 ? (f.total / totalSinGranular) : 0;
      let asignado = Math.round(disponible * proporcion);

      // Compensación básica de redondeo
      if (f === tiendasSinGranular[tiendasSinGranular.length - 1]) {
        asignado = unassignedPorCol[col.key];
      }

      f.stockPorCol[col.key] = asignado;
      nuevoTotalFila += asignado;
      unassignedPorCol[col.key] -= asignado; 
    });
    f.total = nuevoTotalFila;
  }
  return f;
});

console.table(filas.map(f => ({
  Almacen: f.almacen,
  'Total Fila': f.total,
  'T40 Gris': f.stockPorCol['T40||Gris'],
  'T40 Rojo': f.stockPorCol['T40||Rojo'],
  'T39 Gris': f.stockPorCol['T39||Gris'],
  'T38 Blanco': f.stockPorCol['T38||Blanco'],
})));
