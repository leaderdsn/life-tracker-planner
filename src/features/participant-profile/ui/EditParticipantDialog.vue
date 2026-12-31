<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { useRoomStore } from '@/entities/room'
import type { ParticipantAccessBadge } from '@/entities/room'
import { ColorSwatches, hashParticipantPin, useDeviceStore, useScheduleStore } from '@/entities/schedule'
import { AppDialog } from '@/shared/ui'
import { isBirthDate, parseIsoDate, toIsoDate } from '@/shared/lib'

import AvatarPicker from './AvatarPicker.vue'
import ParticipantAccess from './ParticipantAccess.vue'
import ParticipantPermissions from './ParticipantPermissions.vue'
import DismissEffectPicker from './DismissEffectPicker.vue'
import SoundPicker from './SoundPicker.vue'

const props = defineProps<{
  participantId: string | null
}>()

const visible = defineModel<boolean>('visible', { required: true })
const profileAccess = ref<{ role: 'admin' | 'coadmin' | 'participant'; permissions: ParticipantAccessBadge[] } | null>(null)
watch([visible, () => props.participantId], () => { profileAccess.value = null }, { flush: 'sync' })

const PIN_PATTERN = /^\d{4,6}$/

const store = useScheduleStore()
const device = useDeviceStore()
const rooms = useRoomStore()

const participant = computed(() => (props.participantId ? store.participantById(props.participantId) : undefined))
const hasPin = computed(() => Boolean(participant.value?.pinHash))
const birthDateError = ref('')
const birthday = computed(() => participant.value?.birthDate ? parseIsoDate(participant.value.birthDate) : null)

function saveBirthday(date: Date | null) {
  if (!participant.value) return
  const value = date ? toIsoDate(date) : ''
  birthDateError.value = value && !isBirthDate(value) ? 'Укажите действительную дату рождения' : ''
  if (!birthDateError.value) store.updateParticipant(participant.value.id, { birthDate: value || undefined })
}

const pinFormOpen = ref(false)
const pin = ref('')
const pinRepeat = ref('')
const pinError = ref('')
const pinMessage = ref('')

watch(visible, (open) => {
  if (!open) return
  birthDateError.value = ''
  pinFormOpen.value = false
  pinError.value = ''
  pinMessage.value = ''
})

function openPinForm() {
  pin.value = ''
  pinRepeat.value = ''
  pinError.value = ''
  pinMessage.value = ''
  pinFormOpen.value = true
}

async function savePin() {
  const id = props.participantId
  if (!id) return
  if (!PIN_PATTERN.test(pin.value)) {
    pinError.value = 'PIN состоит из 4–6 цифр'
    return
  }
  if (pin.value !== pinRepeat.value) {
    pinError.value = 'PIN в двух полях не совпадает'
    return
  }
  store.updateParticipant(id, { pinHash: await hashParticipantPin(pin.value, id, device.householdId) })
  pinFormOpen.value = false
  pinMessage.value = 'PIN сохранён.'
}

function removePin() {
  if (!props.participantId) return
  store.updateParticipant(props.participantId, { pinHash: null })
  pinFormOpen.value = false
  pinMessage.value = 'PIN убран: участник входит без него.'
}
</script>

<template>
  <AppDialog v-model:visible="visible" :header="participant ? `Профиль: ${participant.name}` : 'Профиль'">
    <div v-if="participant" class="edit-participant">
      <section aria-labelledby="ep-avatar">
        <h3 id="ep-avatar" class="edit-participant__title">Аватар</h3>
        <AvatarPicker
          :name="participant.name"
          :color="participant.color"
          :avatar="participant.avatar"
          :profile-role="profileAccess?.role ?? 'participant'"
          :permissions="profileAccess?.permissions"
          @change="store.updateOwnProfile(participant.id, { avatar: $event })"
          @remove="store.updateOwnProfile(participant.id, { avatar: undefined })"
        />
      </section>

      <section aria-labelledby="ep-color">
        <h3 id="ep-color" class="edit-participant__title">Цвет</h3>
        <ColorSwatches
          :model-value="participant.color"
          @update:model-value="store.updateParticipant(participant.id, { color: $event })"
        />
      </section>

      <section aria-labelledby="ep-birthday-label">
        <h3 id="ep-birthday-label" class="edit-participant__title">День рождения</h3>
        <label class="edit-participant__label" for="ep-birthday">Дата рождения (необязательно)</label>
        <DatePicker
          input-id="ep-birthday"
          :model-value="birthday"
          :max-date="new Date()"
          :invalid="!!birthDateError"
          placeholder="ДД.ММ.ГГГГ"
          show-icon
          show-button-bar
          fluid
          @update:model-value="saveBirthday($event instanceof Date ? $event : null)"
        />
        <p v-if="birthDateError" role="alert">{{ birthDateError }}</p>
      </section>

      <section aria-labelledby="ep-sound">
        <h3 id="ep-sound" class="edit-participant__title">Сигнал</h3>
        <label class="edit-participant__label" for="ep-sound-select">Звук напоминаний для этого участника</label>
        <SoundPicker
          input-id="ep-sound-select"
          :model-value="participant.alarmSound"
          @update:model-value="store.updateOwnProfile(participant.id, { alarmSound: $event })"
        />
        <DismissEffectPicker :participant="participant" />
      </section>

      <template v-if="rooms.enabled && visible">
        <ParticipantAccess :participant-id="participant.id" />
        <ParticipantPermissions :key="participant.id" :participant-id="participant.id" @access-change="profileAccess = $event" />
      </template>
      <section v-else-if="!rooms.enabled" aria-labelledby="ep-pin">
        <h3 id="ep-pin" class="edit-participant__title">PIN для входа</h3>
        <p class="edit-participant__hint">
          Защита от случайных правок, а не от взлома: участник вводит PIN после выбора своего имени.
        </p>
        <div class="edit-participant__inline">
          <Button :label="hasPin ? 'Изменить PIN' : 'Задать PIN'" severity="secondary" @click="openPinForm" />
          <Button v-if="hasPin" label="Убрать PIN" severity="secondary" variant="text" @click="removePin" />
        </div>
        <p v-if="!hasPin && !pinMessage" class="edit-participant__hint">PIN не задан: вход без пароля.</p>
        <p v-if="pinMessage" class="edit-participant__hint" role="status">{{ pinMessage }}</p>
        <form v-if="pinFormOpen" class="edit-participant__pin-form" @submit.prevent="savePin">
          <InputText
            v-model="pin"
            type="password"
            inputmode="numeric"
            autocomplete="off"
            maxlength="6"
            placeholder="Новый PIN"
            aria-label="Новый PIN"
          />
          <InputText
            v-model="pinRepeat"
            type="password"
            inputmode="numeric"
            autocomplete="off"
            maxlength="6"
            placeholder="Ещё раз"
            aria-label="Повторите PIN"
          />
          <Button type="submit" label="Сохранить" />
          <p v-if="pinError" class="edit-participant__error" role="alert">{{ pinError }}</p>
        </form>
      </section>
    </div>
  </AppDialog>
</template>

<style lang="sass" scoped>
@use './EditParticipantDialog'
</style>
