import { ref, watch } from 'vue'

function createCollapsed(storageKey: string) {
  const read = () => {
    try {
      return localStorage.getItem(storageKey) === '1'
    } catch {
      return false
    }
  }
  const collapsed = ref(read())
  watch(collapsed, (value) => {
    try {
      localStorage.setItem(storageKey, value ? '1' : '0')
    } catch {
      // Storage may be unavailable; the choice then lasts until reload.
    }
  })
  return { collapsed, toggle: () => { collapsed.value = !collapsed.value } }
}

const progress = createCollapsed('life-tracker:progress-collapsed')
const yearSummary = createCollapsed('life-tracker:year-summary-collapsed')

export function useProgressCollapsed() {
  return progress
}

export function useYearSummaryCollapsed() {
  return yearSummary
}
