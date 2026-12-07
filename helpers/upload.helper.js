// Límite de subida de documentos (por archivo). Debe coincidir con el backend
// (spike-server-main/src/config/upload.config.ts).
export const MAX_UPLOAD_MB = 25;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

// Tiempo máximo de una subida antes de abortarla.
export const UPLOAD_TIMEOUT_MS = 180000;

const toFile = (item) => (item && item.file ? item.file : item);

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

// Devuelve los archivos que superan el límite.
export function findOversizedFiles(files) {
  return Array.from(files || [])
    .map(toFile)
    .filter((file) => file && typeof file.size === "number" && file.size > MAX_UPLOAD_BYTES);
}

export function oversizedFilesMessage(files) {
  const list = files.map((f) => `"${f.name}" (${formatFileSize(f.size)})`).join(", ");
  return files.length === 1
    ? `El archivo ${list} supera el tamaño máximo de ${MAX_UPLOAD_MB} MB.`
    : `Estos archivos superan el tamaño máximo de ${MAX_UPLOAD_MB} MB: ${list}.`;
}

// Extrae un mensaje legible de una respuesta de subida fallida.
export async function readUploadError(response) {
  if (response.status === 413) {
    return `El archivo supera el tamaño máximo de ${MAX_UPLOAD_MB} MB.`;
  }
  try {
    const data = await response.json();
    const message =
      data?.error?.message ||
      data?.message ||
      (typeof data?.error === "string" ? data.error : null);
    if (message) return message;
  } catch {
    // respuesta sin JSON
  }
  return `Error al subir el documento (${response.status}).`;
}

// En una subida múltiple el backend responde 201 con results[] por archivo;
// devuelve un mensaje con los que fallaron, o null si todos se subieron.
export function failedBatchUploadsMessage(data) {
  const failed = (data?.results || []).filter((r) => r && r.success === false);
  if (failed.length === 0) return null;
  const names = failed.map((r) => r.fileName || r.originalName || r.name || "archivo").join(", ");
  return `No se pudieron subir ${failed.length} documento(s): ${names}.`;
}
