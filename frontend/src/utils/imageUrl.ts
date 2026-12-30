import type { SyntheticEvent } from 'react';

/**
 * Converts an image path to a full URL
 * Static files are served at /uploads, not /api/uploads
 */
export function apiOrigin(apiBaseUrl: string): string {
  // Only strip the trailing /api path segment. A plain .replace('/api', '')
  // corrupts hostnames like https://api.example.com/api by removing the
  // "/api" from the protocol/host boundary.
  return apiBaseUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');
}

export function getImageUrl(
  imagePath: string | null | undefined,
  apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'
): string | null {
  if (!imagePath) return null;
  
  // If it's already a full URL, return it
  if (imagePath.startsWith('http')) {
    return imagePath;
  }
  
  const baseUrl = apiOrigin(apiBaseUrl);
  
  // Ensure the path starts with /
  const path = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  
  return `${baseUrl}${path}`;
}

export const FALLBACK_COVER = '/images/fallback-cover.svg?v=2';

/** Always returns a usable image URL: uploaded path, remote URL, or local fallback artwork. */
export function resolveImageUrl(imagePath: string | null | undefined): string {
  return getImageUrl(imagePath) || FALLBACK_COVER;
}

/** Use as an <img onError> handler so missing/broken uploads fall back gracefully. */
export function handleImageError(event: SyntheticEvent<HTMLImageElement>): void {
  const img = event.currentTarget;
  if (!img.src.endsWith(FALLBACK_COVER)) img.src = FALLBACK_COVER;
}

/**
 * Fixes image URLs in HTML content to use the correct base URL
 * Static files are served at /uploads, not /api/uploads
 */
export function fixImageUrls(
  html: string,
  apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'
): string {
  if (!html) return html;
  
  const baseUrl = apiOrigin(apiBaseUrl);
  
  // Fix URLs that start with /api/uploads or /uploads
  // Replace /api/uploads with /uploads
  let fixed = html.replace(/src=["']\/api\/uploads\//g, `src="${baseUrl}/uploads/`);
  
  // Fix relative /uploads URLs to use full base URL
  fixed = fixed.replace(/src=["']\/uploads\//g, `src="${baseUrl}/uploads/`);
  
  return fixed;
}
