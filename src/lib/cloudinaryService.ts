/**
 * Client-side unsigned Cloudinary upload helper.
 * Uses only public env vars (VITE_CLOUDINARY_CLOUD_NAME, VITE_CLOUDINARY_UPLOAD_PRESET).
 * Zero secret keys are ever exposed in the browser.
 */

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 60 * 1024 * 1024; // 60 MB

export type CloudinaryMediaType = 'image' | 'video';

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  mediaType: CloudinaryMediaType;
  bytes: number;
  width?: number;
  height?: number;
  format?: string;
}

export function getCloudinaryConfig(): { cloudName: string; uploadPreset: string } {
  const cloudName = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  return { cloudName, uploadPreset };
}

export function isCloudinaryConfigured(): boolean {
  const { cloudName, uploadPreset } = getCloudinaryConfig();
  return Boolean(cloudName && uploadPreset);
}

export function detectMediaType(file: File): CloudinaryMediaType | null {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return null;
}

export async function uploadToCloudinary(
  file: File,
  options: {
    folder?: string;
    allowVideo?: boolean;
    onProgress?: (percent: number) => void;
  } = {}
): Promise<CloudinaryUploadResult> {
  const { cloudName, uploadPreset } = getCloudinaryConfig();
  if (!cloudName || !uploadPreset) {
    throw new Error(
      'Le stockage média n’est pas encore activé. Contactez l’administrateur pour finaliser la configuration média.'
    );
  }

  const mediaType = detectMediaType(file);
  if (!mediaType) {
    throw new Error('Format non pris en charge. Choisissez une image (JPG, PNG, WebP) ou une vidéo (MP4, WebM, MOV).');
  }
  if (mediaType === 'video' && options.allowVideo === false) {
    throw new Error('Seules les images sont autorisées pour cet emplacement.');
  }
  if (mediaType === 'image' && file.size > MAX_IMAGE_BYTES) {
    throw new Error('L’image dépasse la taille maximale autorisée (10 Mo).');
  }
  if (mediaType === 'video' && file.size > MAX_VIDEO_BYTES) {
    throw new Error('La vidéo dépasse la taille maximale autorisée (60 Mo).');
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${mediaType}/upload`;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);
  if (options.folder) {
    formData.append('folder', options.folder.replace(/[^a-zA-Z0-9/_-]/g, '').slice(0, 80));
  }

  const result = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);

    if (options.onProgress && xhr.upload) {
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          options.onProgress?.(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      };
    }

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
        if (xhr.status >= 200 && xhr.status < 300 && typeof parsed.secure_url === 'string') {
          options.onProgress?.(100);
          resolve(parsed);
          return;
        }
        const errMsg =
          typeof parsed.error === 'object' &&
          parsed.error !== null &&
          typeof (parsed.error as Record<string, unknown>).message === 'string'
            ? String((parsed.error as Record<string, unknown>).message)
            : 'Échec de l’envoi du fichier.';
        reject(new Error(errMsg));
      } catch {
        reject(new Error('Réponse inattendue lors de l’envoi du fichier.'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Erreur réseau pendant l’envoi du fichier. Vérifiez votre connexion.'));
    };

    xhr.send(formData);
  });

  const url = String(result.secure_url);
  if (!url.startsWith('https://')) {
    throw new Error('Lien média sécurisé invalide.');
  }

  return {
    url,
    publicId: typeof result.public_id === 'string' ? result.public_id : '',
    mediaType,
    bytes: typeof result.bytes === 'number' ? result.bytes : file.size,
    width: typeof result.width === 'number' ? result.width : undefined,
    height: typeof result.height === 'number' ? result.height : undefined,
    format: typeof result.format === 'string' ? result.format : undefined,
  };
}
