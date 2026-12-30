<script setup lang="ts">
import { useToast } from 'primevue/usetoast'
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useRoomStore } from '@/entities/room'
import { useDeviceStore, useScheduleStore, useSyncStore } from '@/entities/schedule'
import { useGuestRingingNotifier, useReminderScheduler } from '@/features/notifications'
import { ArchivedRoom } from '@/features/room-access'
import { useCalendarAppearance, useThemeStore } from '@/features/toggle-theme'
import { ROUTE_NAMES, setGuestScreenLocked } from '@/shared/config'
import { useIsMobile, UndoToast } from '@/shared/ui'

const REMINDER_TOAST_MS = 10_000

// Initializes theme (reads saved choice and applies the dark-mode class) before first paint.
useThemeStore()
useCalendarAppearance()

const store = useScheduleStore()
const device = useDeviceStore()
const sync = useSyncStore()
const toast = useToast()
const isMobile = useIsMobile()
const rooms = useRoomStore()
const router = useRouter()
const route = useRoute()

if (rooms.enabled) {
  watch(() => rooms.canEditAssigned, (allowed) => { device.canEditAssigned = allowed }, { immediate: true, flush: 'sync' })
  watch(() => rooms.eventManagement, (value) => { device.eventManagement = value }, { immediate: true, flush: 'sync' })
  watch(() => rooms.session, (session, previous) => {
    if (previous?.role === 'admin' && session?.role === 'admin' && previous.room === session.room && previous.owner === session.owner) return
    if (previous?.room && previous.room !== session?.room) {
      sync.stop()
      setGuestScreenLocked(false)
    }
    device.useRoomSession(session)
    if (!session) void router.replace({ name: ROUTE_NAMES.login })
    else if (session.role === 'participant') {
      void router.replace({ name: ROUTE_NAMES.participant, params: { id: session.participantId } })
    } else void router.replace({ name: ROUTE_NAMES.all })
  }, { flush: 'sync' })
}

watch(
  [() => device.householdId, () => rooms.session?.role === 'admin' ? rooms.session.email : undefined,
    () => rooms.archiveLoading || !!rooms.archive],
  ([id, account, blocked]) => (id && !blocked ? sync.start(account ?? null) : sync.stop()),
  { immediate: true },
)

watch(() => rooms.archive, (archive) => {
  if (archive) setGuestScreenLocked(false)
})

function onToast(message: string) {
  if (device.role !== 'guest') toast.add({ severity: 'info', summary: message, life: REMINDER_TOAST_MS })
}

useReminderScheduler({ onToast })
useGuestRingingNotifier({ onToast })
</script>

<template>
  <ArchivedRoom v-if="rooms.archive && rooms.session?.role === 'admin' && rooms.session.owner" />
  <RouterView v-else-if="!rooms.enabled || route.name === ROUTE_NAMES.login || route.name === ROUTE_NAMES.register || (rooms.session && !rooms.archiveLoading && (sync.remoteReceived || (route.name === ROUTE_NAMES.guest && sync.remoteSchedule)))" />
  <main v-else-if="rooms.session" class="room-loading" role="status">
    <p>{{ ['offline', 'denied'].includes(sync.status) ? 'Не удалось загрузить комнату. Проверьте подключение и доступ.' : 'Загружаем расписание…' }}</p>
    <Button label="Выйти" severity="secondary" @click="rooms.logout()" />
  </main>
  <Toast position="top-center" />
  <UndoToast @undo="store.undo()" />
  <ConfirmDialog :position="isMobile ? 'bottom' : 'center'" />
</template>

<style lang="sass" scoped>
.room-loading
  padding: 2rem
  text-align: center
</style>
