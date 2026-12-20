import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { SERVER_ROOT } from '../serverRoot.js';

// Detectamos si estamos en Cloud Run o Producción
const isCloudRun = !!process.env.K_SERVICE || process.env.NODE_ENV === 'production';

// En Cloud Run/Producción, el sistema de archivos es de solo lectura excepto /tmp.
// Usamos /tmp/uploads para archivos temporales y luego persistimos a GCS.
const uploadsDir = isCloudRun 
    ? '/tmp/uploads' 
    : path.join(SERVER_ROOT, 'public', 'uploads');

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    },
});

export const upload = multer({
    storage: storage,
    limits: {
        fileSize: 100 * 1024 * 1024, // 100MB
    }
});
