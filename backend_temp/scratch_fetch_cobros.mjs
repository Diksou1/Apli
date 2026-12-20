import axios from 'axios';

const key = process.env.FIREBASE_API_KEY || 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA';
const project = 'cubic-9dfb1';
const ids = [
  '209bc3cf-2516-4596-a131-9415c3b9cf59',
  '9bec8cd6-21f6-449d-9b66-226170ce826f',
  'b3975e84-bac5-4712-aa19-59df9961ba0f',
];

function mapValue(value) {
  if (!value || typeof value !== 'object') return value;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return parseInt(String(value.integerValue), 10);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('mapValue' in value) {
    const fields = value.mapValue?.fields || {};
    const out = {};
    for (const [k, val] of Object.entries(fields)) out[k] = mapValue(val);
    return out;
  }
  if ('arrayValue' in value) {
    return (value.arrayValue?.values || []).map(mapValue);
  }
  return value;
}

for (const id of ids) {
  const url = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/companies/${id}/settings/cobros?key=${key}`;
  try {
    const r = await axios.get(url, { timeout: 8000 });
    const fields = r.data.fields || {};
    const mapped = {};
    for (const [k, v] of Object.entries(fields)) mapped[k] = mapValue(v);
    console.log('\nOK', id);
    console.log('keys', Object.keys(mapped));
    console.log(JSON.stringify(mapped, null, 2).slice(0, 2500));
  } catch (e) {
    console.log('\nFAIL', id, e.response?.status || e.message);
  }
}
