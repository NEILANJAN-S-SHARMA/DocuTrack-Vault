export const ALLOWED_UPLOAD_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

export interface PreparedFile {
  mimeType: string;
  base64ForOcr: string;
  thumbnailDataUrl: string;
  fileName: string;
  isPdf: boolean;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(
  dataUrl: string,
  maxDimension: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not initialize image processor.'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Could not decode this image file.'));
    img.src = dataUrl;
  });
}

export function extractBase64Payload(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

export function validateUploadFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const nameLower = file.name.toLowerCase();
  const inferredAllowed =
    ALLOWED_UPLOAD_TYPES.has(mime) ||
    nameLower.endsWith('.jpg') ||
    nameLower.endsWith('.jpeg') ||
    nameLower.endsWith('.png') ||
    nameLower.endsWith('.webp') ||
    nameLower.endsWith('.heic') ||
    nameLower.endsWith('.pdf');

  if (!inferredAllowed) {
    return 'Unsupported file type. Please choose a JPG, PNG, WebP, HEIC image, or PDF document.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return `File is ${mb} MB, which exceeds the 8 MB limit. Please upload a smaller scan.`;
  }
  return null;
}

export async function prepareFileForVault(file: File): Promise<PreparedFile> {
  const rawDataUrl = await readAsDataUrl(file);
  const nameLower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || nameLower.endsWith('.pdf');

  if (isPdf) {
    // Store PDF data URL only if small enough for localStorage (~1.2 MB raw max)
    const storePdf = file.size <= 1.2 * 1024 * 1024 ? rawDataUrl : '';
    return {
      mimeType: 'application/pdf',
      base64ForOcr: extractBase64Payload(rawDataUrl),
      thumbnailDataUrl: storePdf,
      fileName: file.name,
      isPdf: true,
    };
  }

  let effectiveMime = mime || 'image/jpeg';
  if (!effectiveMime.startsWith('image/')) {
    effectiveMime = 'image/jpeg';
  }

  // Try creating a readable OCR image (up to 1400px) and compact thumbnail (up to 720px) for localStorage
  try {
    const ocrDataUrl = await compressImageDataUrl(rawDataUrl, 1400, 0.84);
    const thumbnailDataUrl = await compressImageDataUrl(rawDataUrl, 720, 0.68);
    return {
      mimeType: 'image/jpeg',
      base64ForOcr: extractBase64Payload(ocrDataUrl),
      thumbnailDataUrl,
      fileName: file.name,
      isPdf: false,
    };
  } catch {
    // Fallback for formats canvas cannot decode directly (e.g. some HEIC images in non-Safari browsers)
    return {
      mimeType: effectiveMime,
      base64ForOcr: extractBase64Payload(rawDataUrl),
      thumbnailDataUrl: rawDataUrl.length < 400_000 ? rawDataUrl : '',
      fileName: file.name,
      isPdf: false,
    };
  }
}

export function triggerFileDownload(dataUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
