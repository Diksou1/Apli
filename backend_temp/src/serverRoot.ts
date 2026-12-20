import path from 'path';
import { fileURLToPath } from 'url';

/** Raíz del paquete `server/` (donde están `.env` y `public/`), independiente del cwd. */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');
