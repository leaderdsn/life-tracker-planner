import { describe, expect, it } from 'vitest'

import { yandexMusicPlayerUrl } from './yandexMusic'

describe('Yandex Music player links', () => {
  it.each([
    ['https://music.yandex.ru/album/1/track/2?utm_source=web', 'album/1/track/2'],
    ['https://music.yandex.ru/iframe/#track/2/1', 'album/1/track/2'],
    ['https://music.yandex.ru/users/test/playlists/3', 'playlist/test/3'],
    ['<iframe src="https://music.yandex.ru/iframe/playlist/test/3"></iframe>', 'playlist/test/3'],
  ])('normalizes %s', (input, path) => {
    expect(yandexMusicPlayerUrl(input)).toBe('https://music.yandex.ru/iframe/' + path)
  })

  it.each(['https://example.com/album/1', 'https://music.yandex.ru.evil.test/album/1', 'javascript:alert(1)', 'https://music.yandex.ru/'])('rejects %s', input => {
    expect(yandexMusicPlayerUrl(input)).toBe('')
  })
})
