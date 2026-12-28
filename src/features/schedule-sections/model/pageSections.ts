import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { useRoomStore } from '@/entities/room'
import { useScheduleStore } from '@/entities/schedule'
import type { HiddenSections, PageSection } from '@/entities/schedule'

export type SectionMode = 'off' | 'self' | 'all'

const empty = (): HiddenSections => ({ progress: false, yearSummary: false, legend: false })

function readLocal(key: string | null): HiddenSections {
  if (!key) return empty()
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Record<PageSection, unknown>> | null
    return {
      progress: raw?.progress === true,
      yearSummary: raw?.yearSummary === true,
      legend: raw?.legend === true,
    }
  } catch {
    return empty()
  }
}

export const usePageSectionsStore = defineStore('page-sections', () => {
  const schedule = useScheduleStore()
  const rooms = useRoomStore()
  const storageKey = computed(() => {
    if (!rooms.enabled) return 'life-tracker:hidden-sections:local'
    const session = rooms.session
    return session?.role === 'admin' ? `life-tracker:hidden-sections:${session.room}:${session.email}` : null
  })
  const localHidden = ref<HiddenSections>(readLocal(storageKey.value))
  watch(storageKey, (key) => { localHidden.value = readLocal(key) }, { flush: 'sync' })
  watch(localHidden, (value) => {
    const key = storageKey.value
    if (!key) return
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Keep for this session. */ }
  }, { deep: true })

  const hidden = computed<HiddenSections>(() => {
    const global = schedule.settings.hiddenSections
    const local = schedule.isAdmin ? localHidden.value : empty()
    return {
      progress: global.progress || local.progress,
      yearSummary: global.yearSummary || local.yearSummary,
      legend: global.legend || local.legend,
    }
  })

  const modes = computed<Record<PageSection, SectionMode>>(() => {
    const global = schedule.settings.hiddenSections
    const mode = (section: PageSection): SectionMode =>
      global[section] ? 'all' : schedule.isAdmin && localHidden.value[section] ? 'self' : 'off'
    return { progress: mode('progress'), yearSummary: mode('yearSummary'), legend: mode('legend') }
  })

  function setMode(section: PageSection, mode: SectionMode) {
    if (!schedule.isAdmin || (mode !== 'off' && mode !== 'self' && mode !== 'all')) return
    const global = schedule.settings.hiddenSections
    const hideForAll = mode === 'all'
    if (global[section] !== hideForAll) {
      schedule.updateSettings({ hiddenSections: { ...global, [section]: hideForAll } })
    }
    const hideForSelf = mode === 'self'
    if (localHidden.value[section] !== hideForSelf) {
      localHidden.value = { ...localHidden.value, [section]: hideForSelf }
    }
  }

  return { hidden, modes, setMode }
})
