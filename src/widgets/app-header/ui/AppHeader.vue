<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'

import { AccessBadgeIcon, participantAccessBadges, useRoomStore } from '@/entities/room'
import { initialLabels, useDeviceStore, useScheduleStore } from '@/entities/schedule'
import { SyncBadge } from '@/features/sync-settings'
import { ThemeToggle, useCalendarThemeStore } from '@/features/toggle-theme'
import { env, ROUTE_NAMES } from '@/shared/config'
import { databaseKey } from '@/shared/lib'
import { Avatar } from '@/shared/ui'

const emit = defineEmits<{
  'add-participant': []
  'open-settings': []
}>()

const logo = `${import.meta.env.BASE_URL}favicon.svg`

const store = useScheduleStore()
const device = useDeviceStore()
const rooms = useRoomStore()
const themes = useCalendarThemeStore()
const labels = computed(() => initialLabels(store.sortedParticipants))
const isAdmin = computed(() => device.role === 'admin')
const ownerBadges = shallowRef(new Map<string, 'admin' | 'coadmin'>())
const editors = shallowRef<ReadonlySet<string>>(new Set())
const management = shallowRef<ReadonlyMap<string, 'own' | 'own-and-leave'>>(new Map())
watch(() => rooms.session, (session, _, onCleanup) => {
  ownerBadges.value = new Map()
  editors.value = new Set()
  management.value = new Map()
  if (session?.role !== 'admin') return
  if (session.owner) onCleanup(rooms.watchAdministratorBadges((badges) => { ownerBadges.value = badges }))
  onCleanup(rooms.watchParticipantAccess(
    (keys) => { editors.value = keys },
    (entries) => { management.value = entries },
  ))
}, { immediate: true })

function adminBadgeFor(participantId: string) {
  const session = rooms.session
  if (!isAdmin.value || session?.role !== 'admin') return undefined
  const key = databaseKey(participantId)
  return session.owner ? ownerBadges.value.get(key) : session.participantKey === key ? 'coadmin' : undefined
}
function permissionsFor(participantId: string) {
  const session = rooms.session
  if (isAdmin.value && session?.role === 'admin') {
    const key = databaseKey(participantId)
    return participantAccessBadges(editors.value.has(key), management.value.get(key) ?? null)
  }
  if (device.role === 'participant' && session?.role === 'participant' && session.participantId === participantId) {
    return participantAccessBadges(rooms.canEditAssigned, rooms.eventManagement)
  }
  return []
}
const identity = computed(() => {
  const session = rooms.session
  if (session?.role === 'admin') {
    return {
      role: session.owner ? 'Администратор' : 'Соадминистратор',
      name: session.email,
    }
  }
  if (device.role === 'participant') return { role: 'Участник', name: store.ownParticipant?.name }
  if (isAdmin.value) return { role: 'Администратор', name: 'Локальный режим' }
  return null
})
const tabs = computed(() =>
  (isAdmin.value ? store.sortedParticipants : store.sortedParticipants.filter((p) => p.id === device.participantId))
    .map((participant) => ({ participant, badge: adminBadgeFor(participant.id), permissions: permissionsFor(participant.id) })),
)
const muteLabel = computed(() =>
  device.muted ? 'Включить звук на этом устройстве' : 'Выключить звук на этом устройстве',
)
const route = useRoute()
</script>

<template>
  <header class="app-header">
    <div class="app-header__inner">
      <div class="app-header__top">
        <div class="app-header__brand">
          <h1 class="app-header__title">
            <img :src="logo" alt="" width="28" height="28">
            <i class="app-header__calendar pi pi-calendar" aria-hidden="true" />
            {{ env.appTitle }}
          </h1>
          <p v-if="identity" class="app-header__identity" :title="identity.name ? `${identity.role} · ${identity.name}` : identity.role">
            <span class="app-header__identity-role">{{ identity.role }}</span>
            <span v-if="identity.name" class="app-header__identity-name">{{ identity.name }}</span>
          </p>
        </div>
        <div class="app-header__actions">
          <SyncBadge />
          <ThemeToggle />
          <Button
            v-if="isAdmin"
            :class="{ 'is-active': device.muted }"
            :icon="device.muted ? 'pi pi-volume-off' : 'pi pi-volume-up'"
            :aria-label="muteLabel"
            :aria-pressed="device.muted"
            :title="muteLabel"
            :severity="device.muted ? 'primary' : 'secondary'"
            :variant="device.muted ? undefined : 'text'"
            rounded
            @click="device.toggleMuted()"
          />
          <Button
            icon="pi pi-cog"
            :aria-label="isAdmin ? 'Настройки' : 'Мои настройки'"
            severity="secondary"
            variant="text"
            rounded
            @click="emit('open-settings')"
          />
        </div>
      </div>

      <nav class="app-header__tabs" aria-label="Участники">
        <RouterLink
          v-if="isAdmin"
          :to="{ name: ROUTE_NAMES.all, query: route.query }"
          class="app-header__tab app-header__tab--all"
          active-class="is-active"
        >
          Все
        </RouterLink>
        <RouterLink
          v-for="{ participant: p, badge, permissions } in tabs"
          :key="p.id"
          :to="{ name: ROUTE_NAMES.participant, params: { id: p.id }, query: route.query }"
          class="app-header__tab"
          :class="{ 'is-birthday': themes.birthdayIds.has(p.id) }"
          active-class="is-active"
        >
          <span class="app-header__tab-avatar">
            <Avatar :name="p.name" :color="p.color" :src="p.avatar" :label="labels[p.id]" size="sm" />
            <AccessBadgeIcon
              v-if="badge"
              :badge="badge"
              class="app-header__avatar-badge"
              :class="`app-header__avatar-badge--${badge}`"
            />
          </span>
          <span v-if="permissions.length" class="app-header__permissions">
            <AccessBadgeIcon v-for="permission in permissions" :key="permission" :badge="permission" />
          </span>
          <span class="app-header__tab-text">
            <span class="app-header__tab-name">{{ p.name }}</span>
            <span v-if="themes.birthdayIds.has(p.id)" class="app-header__tab-greeting">С днём рождения!</span>
          </span>
        </RouterLink>
        <button v-if="isAdmin" type="button" class="app-header__tab app-header__tab--add" @click="emit('add-participant')">
          <i class="pi pi-plus" aria-hidden="true" />
          <span class="app-header__add-label">Добавить участника</span>
        </button>
      </nav>
    </div>
  </header>
</template>

<style lang="sass" scoped>
@use './AppHeader'
</style>
