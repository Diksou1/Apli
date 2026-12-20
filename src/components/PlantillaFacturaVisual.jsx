import { useEffect } from 'react'
import { CSS_PLANTILLAS_FACTURA, htmlPlantillaFactura } from '../utils/plantillasFacturaVisual'

let cssInyectado = false

export default function PlantillaFacturaVisual({ estilo, escala = 3.78, datos }) {
  useEffect(() => {
    let tag = document.getElementById('apli-pfv-css')
    if (!tag) {
      tag = document.createElement('style')
      tag.id = 'apli-pfv-css'
      document.head.appendChild(tag)
    }
    tag.textContent = CSS_PLANTILLAS_FACTURA
    cssInyectado = true
  }, [])

  if (!estilo) return null

  return (
    <div
      className="apli-factura-visual"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 2,
        pointerEvents: 'none',
        fontSize: `${8.15 * (escala / 3.7795275590551)}px`
      }}
      dangerouslySetInnerHTML={{ __html: htmlPlantillaFactura(estilo, datos) }}
    />
  )
}
