/** Accept a share link or the src from Yandex's embed code. Only load player routes. */
export function yandexMusicPlayerUrl(input: unknown): string {
  if (typeof input !== 'string' || input.length > 8192) return ''
  const text = input.trim()
  const src = /^<iframe\b[^>]*?\ssrc\s*=\s*(["'])(.*?)\1/i.exec(text)?.[2] ?? text
  let url: URL
  try { url = new URL(src) } catch { return '' }
  if (url.origin !== 'https://music.yandex.ru' || url.username || url.password) return ''
  const path = url.pathname.replace(/^\/iframe\//, '/').replace(/\/$/, '')
  const legacy = url.pathname === '/iframe/' && /^#track\/(\d+)\/(\d+)\/?$/.exec(url.hash)
  let media = path
  if (legacy) media = `/album/${legacy[2]}/track/${legacy[1]}`
  else media = path.replace(/^\/users\/([\w.-]+)\/playlists\/(\d+)$/, '/playlist/$1/$2')
  if (!/^\/(?:album\/\d+(?:\/track\/\d+)?|playlist\/[\w.-]+\/\d+)$/.test(media)) return ''
  return 'https://music.yandex.ru/iframe' + media
}
