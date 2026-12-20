import { ref, uploadBytesResumable, getDownloadURL, deleteObject, listAll } from 'firebase/storage'
import { storage } from '../config/firebase'

export const storageRefFromUrl = (url) => {
  if (!url || typeof url !== 'string') return null
  try {
    const oMatch = url.match(/\/o\/([^?]+)/)
    if (oMatch && oMatch[1]) {
      return ref(storage, decodeURIComponent(oMatch[1]))
    }
    const gcs = url.match(/storage\.googleapis\.com\/[^/]+\/(.+?)(?:\?|$)/)
    if (gcs && gcs[1]) {
      return ref(storage, decodeURIComponent(gcs[1]))
    }
    return null
  } catch (e) {
    return null
  }
}

const isFirebaseFile = (url) =>
  typeof url === 'string' && (
    url.includes('firebasestorage') ||
    url.includes('appspot.com') ||
    url.includes('storage.googleapis.com')
  )

/** Sube a `{folder}/current` (pisa el archivo) y borra el resto de esa carpeta + la URL anterior. */
export const replaceStorageImage = async ({ folder, blob, oldUrl }) => {
  const destRef = ref(storage, `${folder.replace(/\/$/, '')}/current`)
  const task = await uploadBytesResumable(destRef, blob)
  const url = await getDownloadURL(task.ref)

  const extras = []
  try {
    const listed = await listAll(ref(storage, folder.replace(/\/$/, '')))
    for (const item of listed.items || []) {
      if (item.fullPath !== destRef.fullPath) extras.push(item)
    }
  } catch (e) {
    /* list puede fallar; igual intentamos borrar oldUrl */
  }

  if (oldUrl && isFirebaseFile(oldUrl) && oldUrl !== url) {
    const oldRef = storageRefFromUrl(oldUrl)
    if (oldRef && oldRef.fullPath !== destRef.fullPath) extras.push(oldRef)
  }

  await Promise.all(extras.map((item) => deleteObject(item).catch(() => {})))
  return url
}

export const deleteStorageUrl = async (url) => {
  if (!url || !isFirebaseFile(url)) return
  const r = storageRefFromUrl(url)
  if (!r) return
  try {
    await deleteObject(r)
  } catch (e) {
    console.warn('No se pudo borrar archivo de Storage:', e)
  }
}
