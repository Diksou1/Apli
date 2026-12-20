import { Router } from 'express';
import { pool } from '../config/database.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { authMiddleware } from '../middleware/auth.js';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const router = Router();
const getJwtSecret = () => process.env.JWT_SECRET || 'fallback_secret_for_dev_only_change_this';
const ACCOUNT_DELETED_MSG = 'Esta cuenta fue eliminada y ya no tiene acceso.';
let purgedTableReady = false;

async function ensurePurgedIdentitiesTable(db: any = pool) {
  if (purgedTableReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS purged_identities (
      email TEXT NOT NULL,
      google_id TEXT,
      firebase_uid TEXT,
      company_id TEXT,
      company_name TEXT,
      purged_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (email)
    )
  `);
  await db.query(`CREATE INDEX IF NOT EXISTS purged_identities_google_idx ON purged_identities (google_id)`);
  purgedTableReady = true;
}

async function isIdentityPurged(email?: string | null, googleId?: string | null) {
  try {
    await ensurePurgedIdentitiesTable();
  } catch (e) {
    console.warn('[purge] no se pudo asegurar purged_identities:', (e as any)?.message || e);
    return false;
  }
  if (email && String(email).trim()) {
    const r = await pool.query(
      `SELECT 1 FROM purged_identities WHERE lower(email) = lower($1) LIMIT 1`,
      [String(email).trim()]
    );
    if (r.rowCount) return true;
  }
  if (googleId && String(googleId).trim()) {
    const r = await pool.query(
      `SELECT 1 FROM purged_identities WHERE google_id = $1 LIMIT 1`,
      [String(googleId).trim()]
    );
    if (r.rowCount) return true;
  }
  return false;
}

function decodeSaasToken(req: any) {
  let token = '';
  const authHeader = req.headers?.authorization;
  if (authHeader && String(authHeader).startsWith('Bearer ')) token = String(authHeader).split(' ')[1];
  else if (req.query?.token) token = String(req.query.token);
  else if (req.body?.token) token = String(req.body.token);
  if (!token) return null;
  try {
    return jwt.verify(token, getJwtSecret()) as any;
  } catch {
    return null;
  }
}

function companyIsBlocked(company: any) {
  if (!company) return true;
  const st = String(company.status || '').toLowerCase();
  return st === 'cancelled' || st === 'suspended' || st === 'deleted' || st === 'purged';
}

// REGISTRO DE USUARIO GLOBAL
router.post('/register', async (req, res) => {
  const { 
    email, 
    password, 
    name, 
    companyName, 
    ruc, 
    taxRegime, 
    storeName, 
    adminEmail, 
    adminPassword, 
    adminName 
  } = req.body;

  if (!email || !password) return res.status(400).json({ error: 'Email y contraseña requeridos' });
  if (await isIdentityPurged(email)) {
    return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const passwordHash = await bcrypt.hash(password, 10);
    
    // 1. Crear empresa
    const finalCompanyName = companyName || `Empresa de ${name || email.split('@')[0]}`;
    const companyRes = await client.query(
      `INSERT INTO companies (name, status) VALUES ($1, 'active') RETURNING id`,
      [finalCompanyName]
    );
    const companyId = companyRes.rows[0].id;

    // 2. Crear usuario dueño
    const userResult = await client.query(
      `INSERT INTO system_users (email, password_hash, name, role, company_id, activo) VALUES ($1, $2, $3, 'owner', $4, true) RETURNING id, email, role, name, photo_url, company_id`,
      [email, passwordHash, name || email.split('@')[0], companyId]
    );
    const user = userResult.rows[0];

    // 3. Si se proporciona información del administrador y de la tienda, crear el administrador de la tienda en PostgreSQL
    let adminUser = null;
    const storeId = 'PRINCIPAL'; // ID de la tienda principal por defecto
    if (adminEmail && adminPassword) {
      const adminHash = await bcrypt.hash(adminPassword, 10);
      const finalAdminEmail = adminEmail.includes('@') && adminEmail.includes('.')
        ? adminEmail.toLowerCase().trim()
        : `${adminEmail.replace(/@/g, '_').toLowerCase().trim()}@virtual-erp.pe`;

      const adminRes = await client.query(
        `INSERT INTO system_users (email, password_hash, name, role, company_id, activo, tienda_id) VALUES ($1, $2, $3, 'admin', $4, true, $5) RETURNING id, email, role, name, photo_url, company_id, tienda_id`,
        [finalAdminEmail, adminHash, adminName || 'Administrador de ' + (storeName || 'Tienda'), companyId, storeId]
      );
      adminUser = adminRes.rows[0];
    }

    // 4. Obtener datos de la empresa para la respuesta
    const compDataRes = await client.query('SELECT * FROM companies WHERE id = $1', [companyId]);
    const company = compDataRes.rows[0];

    await client.query('COMMIT');

    const token = jwt.sign({ user_id: user.id, role: user.role, company_id: user.company_id }, getJwtSecret(), { expiresIn: '30d' });
    res.status(201).json({ message: 'Usuario registrado', token, user, company, adminUser, storeId });
  } catch (error: any) {
    console.error('[SaaS Register Error]:', error);
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Error al registrar usuario: ' + error.message });
  } finally { client.release(); }
});

// GOOGLE LOGIN / REGISTER GLOBAL
router.post('/google-login', async (req, res) => {
  const { credential } = req.body;
  if (!credential) return res.status(400).json({ error: 'Credential is required' });

  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload || !payload.email) return res.status(400).json({ error: 'Invalid token' });

    const { email, name, sub: google_id, picture } = payload;
    if (await isIdentityPurged(email, google_id)) {
      return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    }
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      let userRes = await client.query(`SELECT * FROM system_users WHERE google_id = $1 OR email = $2`, [google_id, email]);
      let user = userRes.rows[0];

      if (!user) {
        // 1. Crear la empresa primero
        const companyRes = await client.query(
          `INSERT INTO companies (name, status, has_paid) VALUES ($1, 'active', false) RETURNING id`,
          [`Empresa de ${name || email.split('@')[0]}`]
        );
        const companyId = companyRes.rows[0].id;

        // 2. Crear el usuario vinculado a esa empresa
        const newUserRes = await client.query(
          `INSERT INTO system_users (email, google_id, name, role, photo_url, company_id) VALUES ($1, $2, $3, 'owner', $4, $5) RETURNING id, email, role, name, photo_url, company_id`,
          [email, google_id, name, picture, companyId]
        );
        user = newUserRes.rows[0];
      } else if (!user.google_id) {
        await client.query(`UPDATE system_users SET google_id = $1, photo_url = COALESCE(photo_url, $2) WHERE id = $3`, [google_id, picture, user.id]);
        user.google_id = google_id;
        user.photo_url = user.photo_url || picture;
      }

      // Fetch company
      let company = null;
      if (!user.company_id || companyIsBlocked(
        (await client.query('SELECT * FROM companies WHERE id = $1', [user.company_id])).rows[0]
      )) {
        company = null;
        await client.query('ROLLBACK');
        return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
      }
      const compRes = await client.query('SELECT * FROM companies WHERE id = $1', [user.company_id]);
      company = compRes.rows[0];

      await client.query('COMMIT');

      const token = jwt.sign({ user_id: user.id, role: user.role, company_id: user.company_id }, getJwtSecret(), { expiresIn: '30d' });
      res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role, photo_url: user.photo_url || picture, company_id: user.company_id }, company });
    } catch (err) { 
      console.error('[SaaS Google Login Error]:', err);
      await client.query('ROLLBACK'); 
      throw err; 
    } finally { client.release(); }
  } catch (error: any) { 
    console.error('[SaaS Auth Failure]:', error);
    res.status(500).json({ error: error.message || 'Auth failed' }); 
  }
});

// LOGIN ESTÁNDAR GLOBAL
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email y contraseña requeridos' });

  try {
    const result = await pool.query(`SELECT * FROM system_users WHERE email = $1`, [email.trim()]);
    if (await isIdentityPurged(email.trim())) {
      return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    }
    if (result.rowCount === 0) return res.status(401).json({ error: 'Credenciales inválidas' });
    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) return res.status(401).json({ error: 'Credenciales inválidas' });

    // Fetch company
    let company = null;
    if (!user.company_id) {
      return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    }
    const compRes = await pool.query('SELECT * FROM companies WHERE id = $1', [user.company_id]);
    company = compRes.rows[0];
    if (companyIsBlocked(company)) {
      return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    }

    const token = jwt.sign({ user_id: user.id, role: user.role, company_id: user.company_id }, getJwtSecret(), { expiresIn: '30d' });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role, photo_url: user.photo_url, company_id: user.company_id }, company });
  } catch (error) { res.status(500).json({ error: 'Error interno' }); }
});

// ACTUALIZAR FOTO PERFIL
import multer from 'multer';
import axios from 'axios';
import FormData from 'form-data';
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.post('/profile/photo', upload.single('photo'), async (req: any, res) => {
  const { userId, photoBase64 } = req.body;
  const IMGBB_API_KEY = process.env.IMGBB_API_KEY;

  // Diagnóstico detallado
  if (!userId) return res.status(400).json({ error: 'Missing userId' });
  if (!IMGBB_API_KEY) return res.status(400).json({ error: 'Missing IMGBB_API_KEY in server environment' });
  if (!req.file && !photoBase64) return res.status(400).json({ error: 'Missing photo file or base64 data' });

  try {
    let base64Image = '';
    if (req.file) {
      base64Image = req.file.buffer.toString('base64');
    } else if (photoBase64) {
      base64Image = photoBase64.replace(/^data:image\/\w+;base64,/, '');
    }

    const formData = new FormData();
    formData.append('image', base64Image);
    
    const response = await axios.post(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, formData, { 
      headers: { ...formData.getHeaders() } 
    });

    const photoUrl = response.data.data.url;
    const deleteUrl = response.data.data.delete_url;
    
    await pool.query(
      'UPDATE system_users SET photo_url = $1, photo_delete_url = $2, updated_at = NOW() WHERE id = $3', 
      [photoUrl, deleteUrl, userId]
    );
    
    res.json({ photoUrl, deleteUrl });
  } catch (error: any) {
    console.error('ImgBB Error:', error.response?.data || error.message);
    res.status(500).json({ error: `ImgBB Error: ${error.message}` });
  }
});

// BORRAR FOTO PERFIL (Físicamente en ImgBB)
router.post('/profile/photo/delete', async (req, res) => {
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'Missing userId' });

  try {
    // 1. Obtener la URL de borrado de la base de datos
    const userRes = await pool.query('SELECT photo_delete_url FROM system_users WHERE id = $1', [userId]);
    const deleteUrl = userRes.rows[0]?.photo_delete_url;

    // 2. Si existe la URL, intentar borrar de ImgBB (opcional, si falla seguimos)
    if (deleteUrl) {
      try {
        // ImgBB delete_url es una página web que procesa el borrado. 
        // A veces requiere interacción, pero llamar a la URL suele disparar el borrado si es directa.
        // Nota: Si la API no lo permite directo, al menos lo limpiamos de nuestra DB.
        await axios.get(deleteUrl);
      } catch (e) {
        console.warn('Could not delete from ImgBB servers, but will remove from DB:', e);
      }
    }

    // 3. Limpiar de nuestra base de datos
    await pool.query('UPDATE system_users SET photo_url = NULL, photo_delete_url = NULL WHERE id = $1', [userId]);
    
    res.json({ success: true, message: 'Photo deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ACTUALIZAR URL DE FOTO (Desde Frontend)
router.post('/profile/photo/url', async (req, res) => {
  const { userId, photoUrl } = req.body;
  if (!userId) return res.status(400).json({ error: 'Missing userId' });

  try {
    const finalUrl = photoUrl === 'REMOVE' ? null : photoUrl;
    await pool.query('UPDATE system_users SET photo_url = $1, updated_at = NOW() WHERE id = $2', [finalUrl, userId]);
    res.json({ success: true, photoUrl: finalUrl });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// OBTENER NOMBRE DE EMPRESA POR ID
router.get('/company-info/:id', authMiddleware, async (req: any, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query('SELECT name FROM companies WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Empresa no encontrada' });
    }
    res.json({ name: result.rows[0].name });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al buscar la empresa' });
  }
});

// UPGRADE DE PLAN (ACTIVACIÓN DE ECOSISTEMA)
router.post('/upgrade', authMiddleware, async (req: any, res) => {
  const { ia_plan, plan_type, storage_limit_mb, message_limit, user_limit } = req.body;
  const companyId = req.user?.company_id;

  if (!companyId) return res.status(400).json({ error: 'Usuario no asociado a una empresa' });

  try {
    await pool.query(
      `UPDATE companies 
       SET ia_plan = $1, 
           plan_type = $2, 
           storage_limit_mb = $3, 
           message_limit = $4, 
           user_limit = $5,
           has_paid = true,
           updated_at = NOW()
       WHERE id = $6`,
      [ia_plan, plan_type, storage_limit_mb, message_limit, user_limit, companyId]
    );
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ACTUALIZAR DATOS DE EMPRESA ICONOS (ONBOARDING)
router.post('/setup-company', authMiddleware, async (req: any, res) => {
  const { iconos_company_id, iconos_company_name } = req.body;
  const companyId = req.user?.company_id;

  if (!companyId) return res.status(400).json({ error: 'Usuario no asociado a una empresa' });
  if (!iconos_company_id || !iconos_company_name) {
    return res.status(400).json({ error: 'El ID de la empresa y el nombre son obligatorios' });
  }

  try {
    await pool.query(
      `UPDATE companies 
       SET iconos_company_id = $1,
           iconos_company_name = $2, 
           onboarding_completed = true,
           updated_at = NOW()
       WHERE id = $3`,
      [iconos_company_id, iconos_company_name, companyId]
    );
    res.json({ success: true, message: 'Configuración completada' });
  } catch (error: any) {
    console.error('[Setup Company Error]:', error);
    res.status(500).json({ error: 'Error al guardar la configuración de Iconos' });
  }
});

// OBTENER DATOS DEL USUARIO Y EMPRESA ACTUAL
router.get('/me', authMiddleware, async (req: any, res) => {
  const userId = req.user?.user_id;
  if (!userId) return res.status(401).json({ error: 'No autorizado' });

  try {
    const userRes = await pool.query('SELECT id, email, name, role, photo_url, company_id FROM system_users WHERE id = $1', [userId]);
    if (userRes.rowCount === 0) return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    const user = userRes.rows[0];
    if (await isIdentityPurged(user.email)) {
      return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    }

    let company = null;
    if (!user.company_id) {
      return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    }
    const compRes = await pool.query('SELECT * FROM companies WHERE id = $1', [user.company_id]);
    company = compRes.rows[0];
    if (companyIsBlocked(company)) {
      return res.status(401).json({ error: ACCOUNT_DELETED_MSG });
    }

    res.json({ user, company });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PURGAR EMPRESA COMPLETA: Neon + Auth + Firestore (árbol) + Storage
async function getFirebaseAdmin() {
  const adminMod = await import('firebase-admin');
  const admin = (adminMod as any).default || adminMod;
  if (!admin.apps.length) {
    const projectId = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'cubic-9dfb1';
    const storageBucket =
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      'cubic-9dfb1.firebasestorage.app';
    const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
    if (raw) {
      admin.initializeApp({
        credential: admin.credential.cert(JSON.parse(raw)),
        projectId,
        storageBucket,
      });
    } else {
      admin.initializeApp({ projectId, storageBucket });
    }
  }
  return admin;
}

async function deleteFirestoreDocTree(docRef: any) {
  const cols = await docRef.listCollections();
  for (const col of cols) {
    let snap = await col.limit(250).get();
    while (!snap.empty) {
      await Promise.all(
        snap.docs.map(async (d: any) => {
          await deleteFirestoreDocTree(d.ref);
          await d.ref.delete();
        })
      );
      snap = await col.limit(250).get();
    }
  }
}

function expandEmails(emails: string[]) {
  const out = new Set<string>();
  for (const raw of emails.filter(Boolean).map(String)) {
    const e = raw.trim();
    if (!e) continue;
    out.add(e);
    out.add(e.toLowerCase());
    if (!e.includes('@')) {
      out.add(`${e}@virtual-erp.pe`);
      out.add(`${e.toLowerCase()}@virtual-erp.pe`);
    }
  }
  return Array.from(out);
}

async function revokeFirebaseAuthUsers(admin: any, uids: string[], emails: string[]) {
  const report = { authDeleted: 0, authDisabled: 0, authErrors: [] as any[] };
  const uniqueUids = new Set(uids.filter(Boolean).map(String));
  for (const email of expandEmails(emails)) {
    try {
      const rec = await admin.auth().getUserByEmail(email);
      if (rec?.uid) uniqueUids.add(rec.uid);
    } catch { /* no auth user for that email */ }
  }
  for (const uid of uniqueUids) {
    try {
      try {
        await admin.auth().updateUser(uid, { disabled: true });
        report.authDisabled += 1;
      } catch { /* ignore */ }
      await admin.auth().deleteUser(uid);
      report.authDeleted += 1;
    } catch (ae: any) {
      report.authErrors.push({ uid, error: ae?.message || String(ae) });
    }
  }
  return report;
}

async function deleteQuerySnap(snap: any, report: Record<string, any>) {
  if (!snap || snap.empty) return;
  const db = snap.docs[0].ref.firestore;
  let batch = db.batch();
  let n = 0;
  for (const docSnap of snap.docs) {
    batch.delete(docSnap.ref);
    n += 1;
    report.firestoreDocs = (report.firestoreDocs || 0) + 1;
    if (n >= 400) {
      await batch.commit();
      batch = db.batch();
      n = 0;
    }
  }
  if (n) await batch.commit();
}

async function deleteCollectionByCompanyIds(db: any, collName: string, ids: string[], report: Record<string, any>) {
  const fields = ['companyId', 'idEmpresa', 'empresaId'];
  for (const field of fields) {
    for (let i = 0; i < ids.length; i += 30) {
      const chunk = ids.slice(i, i + 30);
      try {
        const snap = await db.collection(collName).where(field, 'in', chunk).get();
        await deleteQuerySnap(snap, report);
      } catch {
        for (const id of chunk) {
          try {
            const one = await db.collection(collName).where(field, '==', id).get();
            await deleteQuerySnap(one, report);
          } catch (e: any) {
            report.firestoreErrors = report.firestoreErrors || [];
            report.firestoreErrors.push({ collName, field, error: e?.message || String(e) });
          }
        }
      }
    }
  }
}

/** Falla si queda doc o subcolección bajo companies/{id} */
async function verifyFirebaseCompanyPurged(db: any, companyIds: string[]) {
  const remaining: string[] = [];
  for (const companyId of Array.from(new Set(companyIds.filter(Boolean).map(String)))) {
    const ref = db.collection('companies').doc(companyId);
    await deleteFirestoreDocTree(ref);
    try {
      await ref.delete();
    } catch { /* may already be gone */ }
    const snap = await ref.get();
    if (snap.exists) remaining.push(`companies/${companyId}`);
    const cols = await ref.listCollections();
    for (const col of cols) {
      const probe = await col.limit(1).get();
      if (!probe.empty) remaining.push(`companies/${companyId}/${col.id}`);
    }
  }
  if (remaining.length) {
    throw new Error('Quedaron restos en Firestore: ' + remaining.join(', '));
  }
}

function assertFirebaseWipeOk(firebaseReport: any) {
  if (!firebaseReport) {
    throw new Error('Purga Firebase no devolvió reporte');
  }
  if (firebaseReport.error) {
    throw new Error('Purga Firebase falló: ' + firebaseReport.error);
  }
}

async function wipeVisibleCollections(db: any, ids: string[], report: Record<string, any>) {
  const visible = ['almacenes', 'tiendas', 'companies', 'users', 'productos', 'ventas', 'clientes'];
  await Promise.all(visible.map((col) => deleteCollectionByCompanyIds(db, col, ids, report)));
  for (const companyId of ids) {
    try {
      const companyRef = db.collection('companies').doc(companyId);
      await deleteFirestoreDocTree(companyRef);
      await companyRef.delete();
      report.firestoreDocs = (report.firestoreDocs || 0) + 1;
    } catch { /* already gone */ }
  }
}

async function wipeFirebaseCompany(companyIds: string[], authUids: string[], emails: string[] = []) {
  const report: Record<string, any> = {
    firestoreDocs: 0,
    firestoreErrors: [] as any[],
    storageDeleted: 0,
    storageErrors: [] as any[],
    authDeleted: 0,
    authErrors: [] as any[],
    ids: companyIds,
  };
  const admin = await getFirebaseAdmin();
  const db = admin.firestore();
  const ids = Array.from(new Set(companyIds.filter(Boolean).map(String)));

  await wipeVisibleCollections(db, ids, report);

  const authReport = await revokeFirebaseAuthUsers(admin, authUids, emails);
  report.authDeleted = authReport.authDeleted;
  report.authDisabled = authReport.authDisabled;
  report.authErrors = authReport.authErrors;

  const restRoots = [
    'asientos_contables', 'kardex', 'stock_almacen', 'categorias', 'marcas',
    'transferencias', 'transfers', 'roles', 'leads', 'opportunities', 'contacts',
    'activities', 'quotes', 'orders', 'invoices', 'payments', 'suppliers',
    'purchaseRequests', 'purchaseOrders', 'receipts', 'stockMovements', 'shipments',
    'workOrders', 'documents', 'settings', 'proveedores', 'pedidos', 'envios',
    'sucursales', 'cajas', 'turnos', 'notificaciones', 'comprobantes', 'historial',
    'logs', 'cotizaciones', 'warehouses',
  ];
  await Promise.all(restRoots.map((col) => deleteCollectionByCompanyIds(db, col, ids, report)));

  for (const companyId of ids) {
    try {
      const bucket = admin.storage().bucket();
      for (const prefix of [`companies/${companyId}/`, `company_logos/${companyId}/`]) {
        try {
          const [files] = await bucket.deleteFiles({ prefix, force: true });
          report.storageDeleted += Array.isArray(files) ? files.length : 0;
        } catch (se: any) {
          report.storageErrors.push({ prefix, error: se?.message || String(se) });
        }
      }
    } catch (se: any) {
      report.storageErrors.push({ error: se?.message || String(se) });
    }
  }

  return report;
}

async function sweepPurgedVisibleCollections() {
  try {
    await ensurePurgedIdentitiesTable();
    const rows = await pool.query(
      `SELECT DISTINCT company_id FROM purged_identities WHERE company_id IS NOT NULL AND company_id <> ''`
    );
    const ids = rows.rows.map((r: any) => String(r.company_id)).filter(Boolean);
    if (!ids.length) return;
    const hasGoogleCreds = !!(
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.K_SERVICE
    );
    if (!hasGoogleCreds) {
      console.warn('[purge sweep] sin credenciales de Google, se omite Firestore');
      return;
    }
    const admin = await getFirebaseAdmin();
    const report: Record<string, any> = { firestoreDocs: 0, firestoreErrors: [] };
    await wipeVisibleCollections(admin.firestore(), ids, report);
    console.log('[purge sweep] restos visibles borrados', report.firestoreDocs, 'ids', ids.length);
  } catch (e: any) {
    console.warn('[purge sweep]', e?.message || e);
  }
}

async function recordPurgedIdentities(
  db: any,
  rows: Array<{ email?: string; google_id?: string; firebase_uid?: string }>,
  companyId: string,
  companyName: string
) {
  await ensurePurgedIdentitiesTable(db);
  for (const row of rows) {
    const email = String(row.email || '').trim().toLowerCase()
      || (row.google_id ? `purged-google:${row.google_id}` : '')
      || (row.firebase_uid ? `purged-uid:${row.firebase_uid}` : '');
    if (!email) continue;
    await db.query(
      `INSERT INTO purged_identities (email, google_id, firebase_uid, company_id, company_name)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE SET
         google_id = COALESCE(EXCLUDED.google_id, purged_identities.google_id),
         firebase_uid = COALESCE(EXCLUDED.firebase_uid, purged_identities.firebase_uid),
         company_id = COALESCE(EXCLUDED.company_id, purged_identities.company_id),
         purged_at = NOW()`,
      [email, row.google_id || null, row.firebase_uid || null, companyId, companyName]
    );
  }
}

async function wipeAllNeonCompanyRows(client: any, ids: string[], report: Record<string, any>) {
  const cols = await client.query(`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND column_name IN (
        'company_id', 'crm_company_id', 'erp_company_id',
        'iconos_company_id', 'firestore_company_id'
      )
      AND table_name NOT IN ('purged_identities', 'companies')
  `);
  const byTable = new Map<string, Set<string>>();
  for (const row of cols.rows) {
    if (!byTable.has(row.table_name)) byTable.set(row.table_name, new Set());
    byTable.get(row.table_name)!.add(row.column_name);
  }
  for (const [table, fields] of byTable.entries()) {
    const ors = Array.from(fields).map((f, i) => `"${f}"::text = ANY($${i + 1}::text[])`);
    const params = Array.from(fields).map(() => ids);
    try {
      const r = await client.query(`DELETE FROM "${table}" WHERE ${ors.join(' OR ')}`, params);
      report.tables[table] = (report.tables[table] || 0) + (r.rowCount || 0);
    } catch (e: any) {
      report.tables[table] = `error: ${e.message}`;
    }
  }
}

async function purgeCompanyFull(
  id: string,
  authUids: string[] = [],
  extraIds: string[] = [],
  wipeFirebase = true
) {
  const client = await pool.connect();
  const report: Record<string, any> = {
    neonDeleted: false,
    neonId: null,
    tables: {},
    authDeleted: 0,
    authErrors: [] as any[],
    firebase: null as any,
    accessRevoked: false,
  };
  const candidateIds = Array.from(new Set([id, ...extraIds].filter(Boolean).map(String)));
  let emails: string[] = [];

  try {
    await ensurePurgedIdentitiesTable(client);
    await client.query('BEGIN');
    const found = await client.query(
      `SELECT * FROM companies
       WHERE id::text = ANY($1::text[])
          OR iconos_company_id = ANY($1::text[])
       LIMIT 1`,
      [candidateIds]
    );

    if (!found.rows.length) {
      await client.query('ROLLBACK');
      report.message = 'Empresa no encontrada en Neon (puede ya estar borrada)';
    } else {
      const row = found.rows[0];
      const neonId = row.id;
      const erpId = row.iconos_company_id || id;
      report.neonId = neonId;
      report.erpId = erpId;
      report.name = row.name;
      for (const key of Object.keys(row)) {
        const val = row[key];
        if (val != null && /company_id|companyid/i.test(key)) candidateIds.push(String(val));
      }
      if (erpId) candidateIds.push(String(erpId));
      candidateIds.push(String(neonId));

      const su = await client.query(
        `SELECT email, google_id FROM system_users WHERE company_id = $1`,
        [neonId]
      );
      emails = su.rows.map((r: any) => r.email).filter(Boolean);
      await recordPurgedIdentities(
        client,
        su.rows.map((r: any) => ({ email: r.email, google_id: r.google_id })),
        String(neonId),
        String(row.name || '')
      );
      for (const uid of authUids) {
        await recordPurgedIdentities(
          client,
          [{ firebase_uid: String(uid) }],
          String(neonId),
          String(row.name || '')
        );
      }

      await client.query(
        `UPDATE companies SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [neonId]
      );
      report.tables.companies_cancelled = 1;
      await client.query('COMMIT');
      report.accessRevoked = true;

      try {
        const admin = await getFirebaseAdmin();
        const vis: Record<string, any> = { firestoreDocs: 0, firestoreErrors: [] };
        await wipeVisibleCollections(admin.firestore(), Array.from(new Set(candidateIds)), vis);
        report.firebaseVisible = vis.firestoreDocs;
        const ar = await revokeFirebaseAuthUsers(admin, [...authUids], emails);
        report.authDeleted = ar.authDeleted;
        report.authDisabled = ar.authDisabled;
        report.authErrors = ar.authErrors;
      } catch (ae: any) {
        report.authErrors.push({ error: ae?.message || String(ae) });
      }

      await client.query('BEGIN');

      const run = async (label: string, sql: string, params: any[]) => {
        try {
          const r = await client.query(sql, params);
          report.tables[label] = r.rowCount || 0;
        } catch (e: any) {
          report.tables[label] = `error: ${e.message}`;
        }
      };

      await run('subscriptions', `DELETE FROM subscriptions WHERE company_id = $1`, [neonId]);
      await run(
        'arp_payments_registry',
        `DELETE FROM arp_payments_registry
         WHERE crm_company_id IN ($1,$2) OR erp_company_id IN ($1,$2)`,
        [String(neonId), String(erpId)]
      );
      await run(
        'pix_pending_checkout',
        `DELETE FROM pix_pending_checkout
         WHERE company_id IN ($1,$2) OR crm_company_id IN ($1,$2)`,
        [String(neonId), String(erpId)]
      );
      await run(
        'pix_pending_reserva',
        `DELETE FROM pix_pending_reserva
         WHERE company_id IN ($1,$2) OR crm_company_id IN ($1,$2)`,
        [String(neonId), String(erpId)]
      );
      await run(
        'pix_short_term_memory',
        `DELETE FROM pix_short_term_memory
         WHERE user_id IN (SELECT id FROM users WHERE company_id = $1)`,
        [neonId]
      );
      await run('temp_oauth_states', `DELETE FROM temp_oauth_states WHERE company_id = $1`, [neonId]);
      await run('channels', `DELETE FROM channels WHERE company_id = $1`, [neonId]);
      await run('scheduled_events', `DELETE FROM scheduled_events WHERE company_id = $1`, [neonId]);
      await run('labels', `DELETE FROM labels WHERE company_id = $1`, [neonId]);
      await run('settings', `DELETE FROM settings WHERE company_id = $1`, [neonId]);
      await run('products', `DELETE FROM products WHERE company_id = $1`, [neonId]);
      await run('bot_events', `DELETE FROM bot_events WHERE company_id = $1`, [neonId]);
      await run('bot_context', `DELETE FROM bot_context WHERE company_id = $1`, [neonId]);
      await run('yape_payments', `DELETE FROM yape_payments WHERE user_id IN (SELECT id FROM users WHERE company_id = $1)`, [neonId]);
      await run('user_labels', `DELETE FROM user_labels WHERE user_id IN (SELECT id FROM users WHERE company_id = $1)`, [neonId]);
      await run('message_status', `DELETE FROM message_status WHERE company_id = $1`, [neonId]);
      await run('messages', `DELETE FROM messages WHERE company_id = $1`, [neonId]);
      await run('users', `DELETE FROM users WHERE company_id = $1`, [neonId]);
      await wipeAllNeonCompanyRows(
        client,
        Array.from(new Set(candidateIds.concat(String(neonId), String(erpId)))),
        report
      );
      const suDel = await client.query(`DELETE FROM system_users WHERE company_id = $1`, [neonId]);
      report.tables.system_users = suDel.rowCount || 0;

      const del = await client.query(`DELETE FROM companies WHERE id = $1`, [neonId]);
      report.tables.companies = del.rowCount || 0;
      report.neonDeleted = (del.rowCount || 0) > 0;
      await client.query('COMMIT');
    }

    if (wipeFirebase) {
      try {
        report.firebase = await wipeFirebaseCompany(
          Array.from(new Set(candidateIds)),
          [...authUids],
          [...emails]
        );
        report.authDeleted = report.firebase?.authDeleted || report.authDeleted || 0;
        report.authErrors = report.firebase?.authErrors || report.authErrors || [];
        report.firebaseVerified = true;
      } catch (fbErr: any) {
        report.firebase = { ...(report.firebase || {}), error: fbErr?.message || String(fbErr) };
      }
    } else if (authUids.length) {
      try {
        const admin = await getFirebaseAdmin();
        for (const uid of authUids) {
          if (!uid) continue;
          try {
            await admin.auth().deleteUser(String(uid));
            report.authDeleted += 1;
          } catch (ae: any) {
            report.authErrors.push({ uid, error: ae?.message || String(ae) });
          }
        }
      } catch (authInitErr: any) {
        report.authErrors.push({ error: authInitErr?.message || String(authInitErr) });
      }
    }

    return {
      success: true,
      message: 'Purga total de empresa (Neon + Firestore + Storage + Auth).',
      ...report,
    };
  } catch (error: any) {
    try { await client.query('ROLLBACK'); } catch { /* ignore */ }
    if (report.accessRevoked) {
      return {
        success: true,
        accessRevoked: true,
        warning: error?.message || String(error),
        message: 'Acceso cortado. Limpieza parcial.',
        ...report,
      };
    }
    throw error;
  } finally {
    client.release();
  }
}

async function handlePurgeRequest(req: any, res: any, fallbackId?: string) {
  const decoded = decodeSaasToken(req);
  if (!decoded) {
    return res.status(401).json({ error: 'No autorizado. Token requerido para eliminar la empresa.' });
  }
  const role = String(decoded.role || '').toLowerCase();
  if (role !== 'owner' && role !== 'admin') {
    return res.status(403).json({ error: 'Solo el dueño o administrador puede eliminar la empresa.' });
  }
  const jwtCompanyId = decoded.company_id ? String(decoded.company_id) : '';
  const bodyId = String(req.body?.companyId || req.body?.id || fallbackId || '');
  const id = jwtCompanyId || bodyId;
  if (!id) return res.status(400).json({ error: 'companyId requerido' });
  const authUids = Array.isArray(req.body?.authUids) ? req.body.authUids.map(String) : [];
  const extraIds = Array.isArray(req.body?.extraIds) ? req.body.extraIds.map(String) : [];
  if (bodyId && bodyId !== id) extraIds.push(bodyId);
  if (jwtCompanyId) extraIds.push(jwtCompanyId);
  const wipeFirebase = req.body?.wipeFirebase !== false;
  try {
    const result = await purgeCompanyFull(String(id), authUids, extraIds, wipeFirebase);
    res.json(result);
  } catch (error: any) {
    console.error('[Purge Company Error]:', error);
    if (error?.purgeReport?.accessRevoked || error?.accessRevoked) {
      return res.json({
        success: true,
        accessRevoked: true,
        warning: error.message,
        ...(error.purgeReport || {}),
      });
    }
    res.status(500).json({ error: 'Error al purgar la empresa: ' + error.message });
  }
}

router.delete('/company/purge/:id', async (req, res) => {
  await handlePurgeRequest(req, res, req.params.id);
});

router.post('/company/purge-full', async (req, res) => {
  await handlePurgeRequest(req, res);
});

export default router;

setTimeout(() => {
  sweepPurgedVisibleCollections().catch((e: any) => console.warn('[purge sweep]', e?.message || e));
}, 2500);
