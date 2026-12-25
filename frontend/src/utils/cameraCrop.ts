/** Normalised crop guide inside the camera stage (fraction of stage width/height). */
export const CAMERA_GUIDE = { left: 0.08, top: 0.04, right: 0.92, bottom: 0.96 };

export interface SourceCrop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Map the on-screen crop guide to source video pixels, accounting for the preview's
 * `object-fit: cover` scaling and centring.
 */
export function mapGuideToSource(
  stageWidth: number,
  stageHeight: number,
  sourceWidth: number,
  sourceHeight: number,
  guide: typeof CAMERA_GUIDE = CAMERA_GUIDE
): SourceCrop {
  if (stageWidth <= 0 || stageHeight <= 0 || sourceWidth <= 0 || sourceHeight <= 0) {
    return { sx: 0, sy: 0, sw: 1, sh: 1 };
  }
  const scale = Math.max(stageWidth / sourceWidth, stageHeight / sourceHeight);
  const displayedWidth = sourceWidth * scale;
  const displayedHeight = sourceHeight * scale;
  const offsetX = (stageWidth - displayedWidth) / 2;
  const offsetY = (stageHeight - displayedHeight) / 2;
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
  const x1 = clamp((stageWidth * guide.left - offsetX) / scale, sourceWidth);
  const y1 = clamp((stageHeight * guide.top - offsetY) / scale, sourceHeight);
  const x2 = clamp((stageWidth * guide.right - offsetX) / scale, sourceWidth);
  const y2 = clamp((stageHeight * guide.bottom - offsetY) / scale, sourceHeight);
  const sx = Math.round(Math.min(x1, x2));
  const sy = Math.round(Math.min(y1, y2));
  const sw = Math.max(1, Math.round(Math.abs(x2 - x1)));
  const sh = Math.max(1, Math.round(Math.abs(y2 - y1)));
  return {
    sx: Math.min(sx, Math.max(0, Math.round(sourceWidth) - sw)),
    sy: Math.min(sy, Math.max(0, Math.round(sourceHeight) - sh)),
    sw: Math.max(1, Math.min(sw, Math.round(sourceWidth))),
    sh: Math.max(1, Math.min(sh, Math.round(sourceHeight))),
  };
}
