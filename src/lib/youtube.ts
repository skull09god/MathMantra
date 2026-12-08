const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
export function extractYouTubeVideoId(input: string): string | null {
  const value = input.trim()
  if (VIDEO_ID.test(value)) return value
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase().replace(/^www\\./, '')
    let candidate: string | null = null
    if (host === 'youtu.be') candidate = url.pathname.split('/').filter(Boolean)[0] ?? null
    else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (url.pathname === '/watch') candidate = url.searchParams.get('v')
      else if (/^\\/(live|embed|shorts)\\//.test(url.pathname)) candidate = url.pathname.split('/')[2] ?? null
    }
    return candidate && VIDEO_ID.test(candidate) ? candidate : null
  } catch { return null }
}