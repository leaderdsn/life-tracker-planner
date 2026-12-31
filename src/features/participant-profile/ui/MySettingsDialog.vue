<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { participantAccessBadges, roomError, useRoomStore } from '@/entities/room'
import { useDeviceStore, useScheduleStore } from '@/entities/schedule'
import { ROUTE_NAMES } from '@/shared/config'
import { AppDialog } from '@/shared/ui'

import AvatarPicker from './AvatarPicker.vue'
import DismissEffectPicker from './DismissEffectPicker.vue'
import SoundPicker from './SoundPicker.vue'

const visible = defineModel<boolean>('visible', { required: true })

const store = useScheduleStore()
const device = useDeviceStore()
const router = useRouter()
const rooms = useRoomStore()
const error = ref('')

const me = computed(() => (device.participantId ? store.participantById(device.participantId) : undefined))
const permissions = computed(() => rooms.session?.role === 'participant'
  ? participantAccessBadges(rooms.canEditAssigned, rooms.eventManagement) : [])

async function leave() {
  if (rooms.enabled) {
    try { await rooms.logout(); visible.value = false }
    catch (reason) { error.value = roomError(reason) }
    return
  }
  visible.value = false
  device.logout()
  void router.replace({ name: ROUTE_NAMES.join })
}
</script>

<template>
  <AppDialog v-model:visible="visible" header="Мои настройки">
    <div v-if="me" class="my-settings">
      <section aria-labelledby="my-sound">
        <h3 id="my-sound" class="my-settings__title">Мой сигнал</h3>
        <label class="my-settings__label" for="my-sound-select">Звук напоминаний на этом устройстве</label>
        <SoundPicker
          input-id="my-sound-select"
          :model-value="me.alarmSound"
          @update:model-value="store.updateOwnProfile(me.id, { alarmSound: $event })"
        />
        <DismissEffectPicker :participant="me" />
      </section>

      <section aria-labelledby="my-avatar">
        <h3 id="my-avatar" class="my-settings__title">Аватар</h3>
        <AvatarPicker
          :name="me.name"
          :color="me.color"
          :avatar="me.avatar"
          profile-role="participant"
          :permissions="permissions"
          @change="store.updateOwnProfile(me.id, { avatar: $event })"
          @remove="store.updateOwnProfile(me.id, { avatar: undefined })"
        />
      </section>
    </div>
    <Button class="my-settings__leave" label="Выйти" icon="pi pi-sign-out" severity="secondary" @click="leave" />
    <p v-if="error" role="alert">{{ error }}</p>
  </AppDialog>
</template>

<style lang="sass" scoped>
@use './MySettingsDialog'

</style>
