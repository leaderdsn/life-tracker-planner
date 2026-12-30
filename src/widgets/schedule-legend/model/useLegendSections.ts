import { ref } from 'vue'

const STORAGE_KEY = 'life-tracker:legend-sections'

function read(): Set<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (Array.isArray(stored)) return new Set(stored.filter((key): key is string => typeof key === 'string'))
  } catch {
    // Keep sections open if preferences are unavailable.
  }
  return new Set()
}

const collapsed = ref<Set<string>>()

export function useLegendSections() {
  collapsed.value ??= read()

  function toggle(section: string) {
    const next = new Set(collapsed.value)
    if (next.has(section)) next.delete(section)
    else next.add(section)
    collapsed.value = next
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...next])) } catch { /* Use in-memory preferences. */ }
  }

  return { isOpen: (section: string) => !collapsed.value?.has(section), toggle }
}
