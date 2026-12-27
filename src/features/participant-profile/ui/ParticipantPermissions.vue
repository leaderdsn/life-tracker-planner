<script setup lang="ts">
import { ref, watch } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import { useScheduleStore } from '@/entities/schedule'

const props = defineProps<{ participantId: string }>()
const rooms = useRoomStore()
const schedule = useScheduleStore()
const allowed = ref(false)
const grantedEmail = ref('')
const email = ref('')
const busy = ref(false)
const loaded = ref(false)
const emailLoaded = ref(false)
const managementLoaded = ref(false)
const management = ref<typeof rooms.eventManagement>(null)
const error = ref('')

function showError(reason: unknown) { error.value = roomError(reason) }

watch(() => [props.participantId, rooms.session] as const, ([id, session], _, cleanup) => {
  loaded.value = false
  emailLoaded.value = false
  managementLoaded.value = false
  management.value = null
  error.value = ''
  if (session?.role !== 'admin') return
  const stop = rooms.watchEditor(id, (value) => { allowed.value = value; loaded.value = true }, showError)
  const stopManagement = rooms.watchEventManagement(id, (value) => { management.value = value; managementLoaded.value = true }, showError)
  const stopAdmin = session.owner ? rooms.watchAdministrator(id, (value) => {
    grantedEmail.value = value
    email.value = value
    emailLoaded.value = true
  }, showError) : undefined
  cleanup(() => { stop(); stopManagement(); stopAdmin?.() })
}, { immediate: true })

async function act(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() } catch (reason) { showError(reason) } finally { busy.value = false }
}

function toggleOwn(on: boolean) {
  const id = props.participantId
  return act(async () => {
    if (on) await schedule.prepareRoomEvents()
    await rooms.setEventManagement(id, on ? 'own' : null)
  })
}
</script>

<template>
  <section class="participant-permissions" aria-label="Права участника">
    <h3>Права участника</h3>
    <div v-if="loaded" class="participant-permissions__row">
      <label for="participant-event-edit">Редактировать назначенные занятия</label>
      <ToggleSwitch
        input-id="participant-event-edit"
        :model-value="allowed"
        :disabled="busy"
        @update:model-value="act(() => rooms.setEditor(participantId, $event))"
      />
    </div>
    <p class="participant-permissions__hint">Редактирование не даёт прав на создание, удаление и изменение состава участников.</p>
    <div v-if="managementLoaded" class="participant-permissions__row">
      <label for="participant-event-own">Создавать и удалять свои занятия</label>
      <ToggleSwitch input-id="participant-event-own" :model-value="management !== null" :disabled="busy" @update:model-value="toggleOwn" />
    </div>
    <div v-if="managementLoaded && management !== null" class="participant-permissions__row">
      <label for="participant-event-leave">Исключать себя из общих занятий</label>
      <ToggleSwitch
        input-id="participant-event-leave"
        :model-value="management === 'own-and-leave'"
        :disabled="busy"
        @update:model-value="act(() => rooms.setEventManagement(participantId, $event ? 'own-and-leave' : 'own'))"
      />
    </div>
    <form v-if="emailLoaded" @submit.prevent="act(() => rooms.setAdministrator(participantId, email))">
      <label for="participant-admin-email">Email соадминистратора</label>
      <InputText id="participant-admin-email" v-model="email" type="email" required maxlength="254" autocomplete="off" />
      <p class="participant-permissions__hint">Соадминистратор входит с кодом комнаты и подтверждённым email. Он может управлять расписанием, участниками и устройствами.</p>
      <div class="participant-permissions__row">
        <Button type="submit" :label="grantedEmail ? 'Обновить email' : 'Назначить соадминистратором'" :loading="busy" />
        <Button
          v-if="grantedEmail"
          type="button"
          label="Отозвать права администратора"
          severity="secondary"
          :disabled="busy"
          @click="act(() => rooms.setAdministrator(participantId, null))"
        />
      </div>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style lang="sass" scoped>
.participant-permissions, form
  display: grid
  gap: .6rem
  :is(h3, p)
    margin: 0
.participant-permissions__hint
  color: var(--app-ink-muted)
  font-size: ds.$font-size-xs
  line-height: 1.4
.participant-permissions__row
  display: flex
  align-items: center
  flex-wrap: wrap
  gap: .6rem
</style>
