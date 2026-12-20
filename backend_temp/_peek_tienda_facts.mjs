import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(root, 'deploy-pix-maestra', 'pixLogicaNegocioService.js'), 'utf8');
const key = (src.match(/FIREBASE_API_KEY \|\| '([^']+)'/) || [])[1];
const project = (src.match(/FIREBASE_PROJECT_ID \|\| '([^']+)'/) || [])[1];
if (!key || !project) throw new Error('no key');

const ids = [
  '4f94f477-1e2c-486b-a3ad-d2221dba100a',
  '09b665ef-8869-423f-8b3d-7e906f46617f',
  'EfWGSm6EpAeGD4waQH6z',
];

function mapFs(v) {
  if (v == null || typeof v !== 'object') return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.integerValue != null) return Number(v.integerValue);
  if (v.doubleValue != null) return Number(v.doubleValue);
  if (v.booleanValue != null) return v.booleanValue;
  if (v.mapValue?.fields) {
    const out = {};
    for (const [k, val] of Object.entries(v.mapValue.fields)) out[k] = mapFs(val);
    return out;
  }
  if (v.arrayValue?.values) return v.arrayValue.values.map(mapFs);
  return null;
}

async function getJson(url) {
  const res = await fetch(url);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  return { status: res.status, data };
}

const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;

for (const id of ids) {
  const company = await getJson(`${base}/companies/${encodeURIComponent(id)}?key=${key}`);
  const fields = company.data?.fields || {};
  const bx = mapFs(fields.ai_business_context) || {};
  const quest = mapFs(fields.ai_quest) || {};
  console.log('COMPANY', id, company.status, {
    nombre: mapFs(fields.nombre) || mapFs(fields.name),
    rubro: bx.businessTypeLabel || bx.dedicacion,
    canal: bx.salesChannelLabel || bx.salesChannel,
    hours: bx.businessHours,
    sells: bx.what_they_sell,
    brief: mapFs(fields.ai_company_brief),
    quest: quest.resolved || quest.answers || null,
    horario: mapFs(fields.horario_atencion),
  });
  const products = await getJson(
    `${base}/companies/${encodeURIComponent(id)}/products?key=${key}&pageSize=40`
  );
  const names = (products.data?.documents || []).map((d) => {
    const f = d.fields || {};
    return {
      n: mapFs(f.nombre) || mapFs(f.name),
      c: mapFs(f.categoria) || mapFs(f.category) || mapFs(f.tipo),
    };
  });
  console.log('PRODUCTS', id, products.status, JSON.stringify(names), 'n=' + names.length);
}
