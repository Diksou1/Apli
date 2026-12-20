# 🔍 Lector OCR con Groq Vision AI

Sistema de OCR (Reconocimiento Óptico de Caracteres) integrado en Cubic ERP usando la API de Groq con el modelo **Llama 4 Maverick**.

## 🚀 Características

- ✅ **OCR General**: Extrae todo el texto visible de cualquier imagen
- ✅ **OCR de Facturas**: Extrae datos estructurados de facturas (RUC, fecha, productos, totales)
- ✅ **Procesamiento con IA**: Usa el modelo Llama 4 Maverick de Groq
- ✅ **Seguro**: La API Key se mantiene en el backend, nunca se expone en el frontend
- ✅ **Interfaz Profesional**: UI moderna y responsive

## 📋 Requisitos

- Node.js 16+
- API Key de Groq (ya configurada)

## 🛠️ Instalación

### 1. Backend

El backend ya está configurado con las dependencias necesarias. Solo necesitas iniciarlo:

```bash
cd backend
npm start
```

El servidor se ejecutará en `http://localhost:3000`

### 2. Frontend

El frontend ya está integrado en la aplicación principal. Accede a:

```
http://localhost:5173/herramientas/ocr
```

## 📖 Uso

### OCR General

1. Selecciona "OCR General"
2. Sube una imagen (PNG, JPG, JPEG)
3. Haz clic en "Extraer Texto"
4. El texto extraído aparecerá en el panel derecho

### OCR de Facturas

1. Selecciona "Factura"
2. Sube una imagen de una factura
3. Haz clic en "Extraer Texto"
4. Los datos estructurados aparecerán organizados:
   - RUC
   - Razón Social
   - Número de Factura
   - Fecha
   - Productos (con cantidad, precio unitario y total)
   - Subtotal, IGV y Total

## 🔧 API Endpoints

### POST `/api/ocr/process`

Procesa una imagen y extrae texto.

**Request Body:**
```json
{
  "imageUrl": "https://ejemplo.com/imagen.jpg",  // Opcional
  "imageBase64": "data:image/jpeg;base64,...",   // Opcional
  "prompt": "Instrucciones personalizadas",      // Opcional
  "extractJson": true                            // Opcional
}
```

**Response:**
```json
{
  "success": true,
  "text": "Texto extraído...",
  "data": { /* JSON parseado si extractJson=true */ },
  "model": "llama-4-maverick",
  "usage": { /* Estadísticas de uso */ }
}
```

### POST `/api/ocr/invoice`

Extrae datos estructurados de una factura.

**Request Body:**
```json
{
  "imageUrl": "https://ejemplo.com/factura.jpg",  // Opcional
  "imageBase64": "data:image/jpeg;base64,..."     // Opcional
}
```

**Response:**
```json
{
  "success": true,
  "rawText": "Texto completo...",
  "invoice": {
    "ruc": "20123456789",
    "razonSocial": "Empresa SAC",
    "numeroFactura": "F001-00123",
    "fecha": "2026-02-11",
    "subtotal": 100.00,
    "igv": 18.00,
    "total": 118.00,
    "productos": [
      {
        "descripcion": "Producto 1",
        "cantidad": 2,
        "precioUnitario": 50.00,
        "total": 100.00
      }
    ]
  },
  "model": "llama-4-maverick"
}
```

## 🔐 Seguridad

- ✅ La API Key de Groq está almacenada en el backend (`.env`)
- ✅ Nunca se expone en el código del frontend
- ✅ Las imágenes se procesan de forma segura
- ✅ CORS configurado para permitir solo el frontend autorizado

## 📝 Variables de Entorno

El archivo `backend/.env` contiene:

```env
GROQ_API_KEY=
PORT=3000
FRONTEND_URL=http://localhost:5173
```

## 🎯 Casos de Uso en el ERP

1. **Digitalización de Facturas**: Sube facturas escaneadas y extrae automáticamente los datos para registrarlas en el sistema
2. **Procesamiento de Documentos**: Extrae texto de contratos, recibos, etc.
3. **Automatización de Compras**: Procesa órdenes de compra escaneadas
4. **Gestión Documental**: Indexa documentos automáticamente extrayendo su contenido

## 🚀 Próximas Mejoras

- [ ] Procesamiento por lotes (múltiples imágenes)
- [ ] Exportar resultados a Excel/PDF
- [ ] Guardar resultados en la base de datos
- [ ] OCR especializado para otros tipos de documentos (DNI, recibos, contratos)
- [ ] Integración directa con módulos de Compras y Ventas

## 📞 Soporte

Si tienes problemas:

1. Verifica que el backend esté corriendo en `http://localhost:3000`
2. Revisa la consola del navegador para errores
3. Verifica que la API Key de Groq sea válida
4. Asegúrate de que la imagen sea válida (PNG, JPG, JPEG)

## 🎨 Personalización

Puedes personalizar el prompt para diferentes tipos de documentos editando el archivo `backend/routes/ocr.js`:

```javascript
const customPrompt = `
Extrae los siguientes campos de este documento:
- Campo 1
- Campo 2
- Campo 3

Devuelve en formato JSON.
`;
```

---

**Desarrollado con ❤️ para Cubic ERP**
