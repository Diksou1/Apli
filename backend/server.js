const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: function (origin, callback) {
    const allowedOrigins = [
      process.env.FRONTEND_URL,
      'http://localhost:5173',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:3000'
    ];
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) === -1 && !process.env.FRONTEND_URL) {
      // If no custom env var, allows the comprehensive list above. 
      // If we are lenient for dev, we can just callback(null, true).
      // Let's go with a lenient approach for local dev to avoid headaches:
      return callback(null, true);
    }
    return callback(null, true);
  },
  credentials: true
}));
app.use(express.json());

// Logging middleware
app.use((req, res, next) => {
  console.log(`📨 ${req.method} ${req.path}`);
  next();
});

// Routes
const marketingRoutes = require('./routes/marketing');
const ocrRoutes = require('./routes/ocr');
const webhookRoutes = require('./routes/webhooks');

app.use('/api/marketing', marketingRoutes);
app.use('/api/ocr', ocrRoutes);
app.use('/api/webhooks', webhookRoutes);

// Test endpoint para OCR
app.get('/api/ocr/test', (req, res) => {
  res.json({ message: 'OCR endpoint is working!' });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Servidor backend corriendo en http://localhost:${PORT}`);
  console.log(`📊 Endpoints de Marketing disponibles en /api/marketing`);
  console.log(`🔍 Endpoints de OCR disponibles en /api/ocr`);
  console.log(`   - POST /api/ocr/process - OCR general`);
  console.log(`   - POST /api/ocr/invoice - OCR de facturas`);
});
