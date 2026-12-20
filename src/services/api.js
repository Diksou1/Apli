const CLOUD_API = 'https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api'
const CLOUD_ERP = 'https://iconos-erp-backend-678007643078.southamerica-east1.run.app/api'

const isLocalHost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

// En local usamos proxy de Vite (/api) para evitar CORS del backend en Cloud Run
export const API_URL = import.meta.env.VITE_API_URL || (isLocalHost ? '/api' : CLOUD_API)
export const ERP_API_URL = import.meta.env.VITE_ERP_API_URL || (isLocalHost ? '/erp-api' : CLOUD_ERP)

export const registerRequest = async (data) => {
  const res = await fetch(`${API_URL}/saas/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Error al registrar');
  
  return result;
};

export const loginRequest = async (data) => {
  const res = await fetch(`${API_URL}/saas/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: data.email, password: data.password }),
  });

  const txt = await res.text();
  let result = {};
  try {
    result = JSON.parse(txt);
  } catch {
    // ignore
  }
  if (!res.ok) {
    const err = new Error(result.error || `Error ${res.status}${txt ? `: ${txt.slice(0, 120)}` : ''}`);
    err.status = res.status;
    throw err;
  }

  return result;
};

export const uploadProfilePhoto = async (userId, file, photoBase64) => {
  const formData = new FormData();
  formData.append('userId', userId);
  if (file) {
    formData.append('photo', file);
  }
  if (photoBase64) {
    formData.append('photoBase64', photoBase64);
  }

  const res = await fetch(`${API_URL}/saas/profile/photo`, {
    method: 'POST',
    body: formData,
  });

  const contentType = res.headers.get("content-type");
  if (contentType && contentType.indexOf("application/json") !== -1) {
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Error al subir la foto');
    return result;
  } else {
    const text = await res.text();
    console.error('Server returned non-JSON response:', text);
    throw new Error('El servidor no respondió correctamente. Asegúrate de que el backend esté corriendo.');
  }
};

export const deleteProfilePhoto = async (userId) => {
  const res = await fetch(`${API_URL}/saas/profile/photo/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });

  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Error al eliminar la foto');
  return result;
};

export const updateProfilePhotoUrl = async (userId, photoUrl) => {
  const res = await fetch(`${API_URL}/saas/profile/photo/url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, photoUrl }),
  });

  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Error al actualizar la URL de la foto');
  return result;
};

export const updateCompanyLogoUrl = async (companyId, logoUrl) => {
  const res = await fetch(`${API_URL}/saas/company/logo/url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyId, logoUrl }),
  });

  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Error al actualizar el logo de la empresa');
  return result;
};
