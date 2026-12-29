export function apiErrorDetail(error: unknown, fallback: string): string {
  const detail = (
    error as { response?: { data?: { detail?: unknown } } } | null
  )?.response?.data?.detail;
  return typeof detail === 'string' && detail.trim() ? detail : fallback;
}
