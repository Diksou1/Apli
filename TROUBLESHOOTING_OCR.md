# 🔧 Solución de Problemas - OCR con Groq

## Problema Actual
El frontend está recibiendo un error 404 al intentar llamar a `/api/ocr/invoice`, lo que indica que la ruta no se encuentra.

## Diagnóstico Realizado

1. ✅ El servidor backend está corriendo en `http://localhost:3000`
2. ✅ El módulo OCR se carga correctamente
3. ✅ Las rutas están registradas en `server.js`
4. ❌ Las peticiones no están llegando al servidor (no aparecen logs)

## Posibles Causas

### 1. Múltiples instancias del servidor
Es posible que haya otra instancia del servidor corriendo en el puerto 3000 que no tiene las rutas de OCR.

**Solución:**
```powershell
# Detener TODOS los procesos de Node.js
taskkill /F /IM node.exe

# Esperar 5 segundos

# Iniciar el servidor de nuevo
cd backend
npm start
```

### 2. Puerto incorrecto
El frontend podría estar intentando conectarse a un puerto diferente.

**Verificar:**
- Frontend usa: `http://localhost:3000/api/ocr/invoice`
- Backend escucha en: puerto 3000

### 3. Problema de CORS
El navegador podría estar bloqueando la petición por CORS.

**Verificar en la consola del navegador:**
- Buscar errores de CORS
- Verificar que la petición se está enviando

## Pasos para Solucionar

### Paso 1: Limpiar procesos
```powershell
# Detener todos los procesos de Node
taskkill /F /IM node.exe
```

### Paso 2: Verificar que no hay nada en el puerto 3000
```powershell
# Ver qué está usando el puerto 3000
netstat -ano | findstr :3000
```

Si hay algo, anota el PID y mátalo:
```powershell
taskkill /F /PID <PID_AQUI>
```

### Paso 3: Iniciar el servidor limpio
```powershell
cd C:\Users\Marihuana\Downloads\Cubic\backend
npm start
```

Deberías ver:
```
✅ Módulo OCR cargado correctamente
🚀 Servidor backend corriendo en http://localhost:3000
📊 Endpoints de Marketing disponibles en /api/marketing
🔍 Endpoints de OCR disponibles en /api/ocr
   - POST /api/ocr/process - OCR general
   - POST /api/ocr/invoice - OCR de facturas
```

### Paso 4: Probar el endpoint directamente
Abre PowerShell y ejecuta:
```powershell
curl http://localhost:3000/api/ocr/test
```

Deberías ver:
```json
{"message":"OCR endpoint is working!"}
```

### Paso 5: Recargar el frontend
1. Abre el navegador en `http://localhost:5173`
2. Presiona `Ctrl + Shift + R` para recargar sin caché
3. Abre la consola del navegador (F12)
4. Ve a la pestaña "Network"
5. Intenta subir una imagen en el modal de OCR
6. Observa si aparece la petición a `/api/ocr/invoice`

## Verificación de Logs

Cuando hagas una petición, deberías ver en la terminal del backend:

```
📨 POST /api/ocr/invoice
📥 Recibida solicitud de OCR para factura
✅ Imagen recibida, procesando...
🤖 Llamando a Groq Vision API...
✅ Respuesta recibida de Groq
📄 Texto extraído: ...
✅ JSON parseado exitosamente
📤 Enviando respuesta al cliente
```

Si no ves estos logs, la petición no está llegando al servidor correcto.

## Alternativa: Usar otro puerto

Si el puerto 3000 está causando problemas, puedes cambiar el puerto:

1. Edita `backend/.env`:
```env
PORT=3001
```

2. Edita `src/pages/RealizarVenta.jsx`:
```javascript
// Cambiar de:
const response = await fetch('http://localhost:3000/api/ocr/invoice', {

// A:
const response = await fetch('http://localhost:3001/api/ocr/invoice', {
```

3. Reinicia el servidor

## Contacto

Si después de estos pasos sigue sin funcionar, comparte:
1. Los logs completos del backend
2. Los errores de la consola del navegador (pestaña Console y Network)
3. El resultado de `netstat -ano | findstr :3000`
