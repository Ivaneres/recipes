export interface CoverCrop {
  image_index: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CoverCandidate {
  file: File;
  previewUrl: string;
  cropped: boolean;
  sourceIndex: number;
}

const MAX_COVER_EDGE = 1600;

export function createObjectUrl(file: File): string {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';
}

export function revokeObjectUrl(url: string) {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}

async function cropPhotoToCover(file: File, crop: CoverCrop): Promise<File> {
  const left = Math.max(0, Math.min(1, crop.left));
  const top = Math.max(0, Math.min(1, crop.top));
  const right = Math.max(0, Math.min(1, crop.right));
  const bottom = Math.max(0, Math.min(1, crop.bottom));
  if (right <= left || bottom <= top) {
    throw new Error('Invalid crop box');
  }
  const url = createObjectUrl(file);
  if (!url) throw new Error('Object URLs are unavailable');
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not decode photo'));
      image.src = url;
    });
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error('Empty photo');
    const sx = Math.max(0, Math.floor(left * width));
    const sy = Math.max(0, Math.floor(top * height));
    const ex = Math.min(width, Math.ceil(right * width));
    const ey = Math.min(height, Math.ceil(bottom * height));
    const sw = Math.max(1, ex - sx);
    const sh = Math.max(1, ey - sy);
    const scale = Math.min(1, MAX_COVER_EDGE / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw new Error('Could not create cropped cover');
    const baseName = (file.name || 'recipe-photo').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}-cover.jpg`, { type: 'image/jpeg' });
  } finally {
    revokeObjectUrl(url);
  }
}

export async function buildCoverCandidates(files: File[], crops: CoverCrop[]): Promise<CoverCandidate[]> {
  const cropByIndex = new Map<number, CoverCrop>();
  crops.forEach((crop) => {
    if (!cropByIndex.has(crop.image_index)) cropByIndex.set(crop.image_index, crop);
  });
  const candidates: CoverCandidate[] = [];
  for (let index = 0; index < files.length; index += 1) {
    const source = files[index];
    const crop = cropByIndex.get(index);
    let coverFile = source;
    let cropped = false;
    if (crop) {
      try {
        coverFile = await cropPhotoToCover(source, crop);
        cropped = true;
      } catch (err) {
        console.warn('Could not crop suggested cover; using the full photo instead.', err);
      }
    }
    candidates.push({
      file: coverFile,
      previewUrl: createObjectUrl(coverFile),
      cropped,
      sourceIndex: index,
    });
  }
  return candidates;
}

/** Map a recipe's global uploaded-photo indices/crops onto a local image subset. */
export function buildRecipeCoverCandidates(
  allFiles: File[],
  imageIndices: number[] | undefined,
  coverCrops: CoverCrop[] | undefined
): Promise<CoverCandidate[]> {
  const validGlobal = (imageIndices ?? [])
    .filter((index) => Number.isInteger(index) && index >= 0 && index < allFiles.length);
  const uniqueGlobal = Array.from(new Set(validGlobal));
  const subsetFiles = uniqueGlobal.map((index) => allFiles[index]);
  const localByGlobal = new Map<number, number>();
  uniqueGlobal.forEach((globalIndex, localIndex) => localByGlobal.set(globalIndex, localIndex));
  const localCrops = (coverCrops ?? [])
    .map((crop) => ({ ...crop, image_index: localByGlobal.get(crop.image_index) ?? -1 }))
    .filter((crop) => crop.image_index >= 0);
  return buildCoverCandidates(subsetFiles, localCrops);
}
