/**
 * Constantes de Regímenes Tributarios Peru - SUNAT
 * Basado en la normativa vigente 2026
 */
export const TAX_REGIMES = {
  NRUS: {
    id: 'NRUS',
    name: 'Nuevo Régimen Único Simplificado (NRUS)',
    allowedRucTypes: [10],
    incomeLimit: 96000, // Anual
    purchaseLimit: 96000,
    categories: [
      { maxMonthly: 5000, quota: 20 },
      { maxMonthly: 8000, quota: 50 }
    ],
    igvIncluded: true,
    description: 'Para personas naturales con pequeños negocios. No requiere libros contables ni declaración anual.'
  },
  RER: {
    id: 'RER',
    name: 'Régimen Especial de Renta (RER)',
    allowedRucTypes: [10, 20],
    incomeLimit: 525000,
    purchaseLimit: 525000,
    rentaRate: 0.015, // 1.5% pagos definitivos
    igvRate: 0.18,
    description: 'Para actividades de comercio e industria. Solo declaraciones mensuales.'
  },
  RMT: {
    id: 'RMT',
    name: 'Régimen MYPE Tributario (RMT)',
    allowedRucTypes: [10, 20],
    incomeLimit: 1700 * 5300, // 1700 UIT (UIT 2026 est. 5300)
    rentaMonthlyRate: (incomeUit) => incomeUit <= 300 ? 0.01 : 0.015,
    rentaAnnualRates: [
      { limitUit: 15, rate: 0.10 },
      { limitUit: Infinity, rate: 0.295 }
    ],
    igvRate: 0.18,
    description: 'Para micro y pequeñas empresas. Progresivo según ingresos.'
  },
  RG: {
    id: 'RG',
    name: 'Régimen General (RG)',
    allowedRucTypes: [10, 20],
    incomeLimit: Infinity,
    rentaMonthlyRate: 0.015, // O coeficiente según corresponda
    rentaAnnualRate: 0.295,
    igvRate: 0.18,
    description: 'Para todo tipo de empresas sin límites de ingresos.'
  }
};

/**
 * Función para determinar regímenes disponibles según el RUC
 * @param {string} ruc 
 */
export const getAvailableRegimes = (ruc) => {
  if (!ruc || ruc.length < 2) return [];
  const type = parseInt(ruc.substring(0, 2));
  
  return Object.values(TAX_REGIMES).filter(regime => 
    regime.allowedRucTypes.includes(type)
  );
};
