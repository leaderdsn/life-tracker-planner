<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { GUEST_LEAD_OPTIONS, hashPin, ReminderLeadInput, SOUND_GROUPS, SOUND_LABELS, useDeviceStore, useScheduleStore, useSyncStore } from '@/entities/schedule'
import { env, ROUTE_NAMES } from '@/shared/config'
import { playOnce, unlockAudio, yandexMusicPlayerUrl } from '@/shared/lib'

import SyncBadge from './SyncBadge.vue'

const IDLE_OPTIONS = [
  { label: '30 секунд', value: 30 },
  { label: '1 минута', value: 60 },
  { label: '2 минуты', value: 120 },
  { label: '5 минут', value: 300 },
]
const SOUND_OPTIONS = SOUND_GROUPS.map(({ label, sounds }) => ({
  label,
  items: sounds.map((value) => ({ label: SOUND_LABELS[value], value })),
}))
const PIN_PATTERN = /^\d{4,6}$/

const store = useScheduleStore()
const device = useDeviceStore()
const sync = useSyncStore()
const router = useRouter()
const hasPin = computed(() => store.settings.adminPinHash !== null)
const hasGuestPin = computed(() => Boolean(store.settings.guestPinHash))
const firebaseReady = Boolean(env.firebase)
const musicLink = ref('')
const musicError = ref('')
watch(() => store.settings.guestMusicUrl, (url) => {
  musicLink.value = url
  musicError.value = ''
}, { immediate: true })

function saveMusicLink() {
  const url = yandexMusicPlayerUrl(musicLink.value)
  if (!url && musicLink.value.trim()) {
    musicError.value = 'В Яндекс Музыке откройте «Поделиться → HTML-код» и вставьте код плеера.'
    return
  }
  musicError.value = ''
  musicLink.value = url
  store.updateSettings({ guestMusicUrl: url })
}

const volumePercent = computed({
  get: () => Math.round(store.settings.alarmVolume * 100),
  set: (value: number) => store.updateSettings({ alarmVolume: value / 100 }),
})

async function preview() {
  await unlockAudio()
  playOnce(store.settings.alarmSound, store.settings.alarmVolume)
}

const pinFormOpen = ref(false)
const pin = ref('')
const pinRepeat = ref('')
const pinError = ref('')
const pinSaved = ref(false)

function openPinForm() {
  pin.value = ''
  pinRepeat.value = ''
  pinError.value = ''
  pinSaved.value = false
  pinFormOpen.value = true
}

async function savePin() {
  if (!PIN_PATTERN.test(pin.value)) {
    pinError.value = 'PIN состоит из 4–6 цифр'
    return
  }
  if (pin.value !== pinRepeat.value) {
    pinError.value = 'PIN в двух полях не совпадает'
    return
  }
  store.updateSettings({ adminPinHash: await hashPin(pin.value) })
  pinFormOpen.value = false
  pinSaved.value = true
}

function removePin() {
  store.updateSettings({ adminPinHash: null })
  pinSaved.value = false
}

const guestPinFormOpen = ref(false)
const guestPin = ref('')
const guestPinRepeat = ref('')
const guestPinError = ref('')
const guestPinSaved = ref(false)

function openGuestPinForm() {
  guestPin.value = ''
  guestPinRepeat.value = ''
  guestPinError.value = ''
  guestPinSaved.value = false
  guestPinFormOpen.value = true
}

async function saveGuestPin() {
  if (!PIN_PATTERN.test(guestPin.value)) {
    guestPinError.value = 'PIN состоит из 4–6 цифр'
    return
  }
  if (guestPin.value !== guestPinRepeat.value) {
    guestPinError.value = 'PIN в двух полях не совпадает'
    return
  }
  store.updateSettings({ guestPinHash: await hashPin(guestPin.value) })
  guestPinFormOpen.value = false
  guestPinSaved.value = true
}

function removeGuestPin() {
  store.updateSettings({ guestPinHash: null })
  guestPinSaved.value = false
}

function openGuestHere() {
  if (!store.isAdmin || (!firebaseReady && !hasPin.value)) return
  if (!firebaseReady && !device.householdId) sync.enableSync()
  void router.replace({ name: ROUTE_NAMES.guest })
}
</script>

<template>
  <div class="sync-settings">
    <p v-if="!firebaseReady" class="sync-settings__note" role="note">
      <i class="pi pi-info-circle" aria-hidden="true" />
      Синхронизация между компьютерами не подключена: гостевой экран увидит изменения только в этом браузере.
      Как подключить Firebase, описано в README, раздел «Синхронизация (Firebase)».
    </p>

    <div class="sync-settings__row">
      <span>Состояние</span>
      <SyncBadge />
    </div>

    <ReminderLeadInput
      input-id="guest-lead"
      label="Звонить заранее"
      :model-value="store.settings.guestAlarmLead"
      :presets="GUEST_LEAD_OPTIONS"
      @update:model-value="$event !== null && store.updateSettings({ guestAlarmLead: $event })"
    />

    <div class="sync-settings__row">
      <label for="guest-idle">Возврат к «Все» через</label>
      <Select
        input-id="guest-idle"
        :model-value="store.settings.guestIdleReturn"
        :options="IDLE_OPTIONS"
        option-label="label"
        option-value="value"
        @update:model-value="store.updateSettings({ guestIdleReturn: $event })"
      />
    </div>

    <div class="sync-settings__row">
      <label for="guest-sound">Звук</label>
      <div class="sync-settings__inline">
        <Select
          input-id="guest-sound"
          :model-value="store.settings.alarmSound"
          :options="SOUND_OPTIONS"
          option-label="label"
          option-value="value"
          option-group-label="label"
          option-group-children="items"
          @update:model-value="store.updateSettings({ alarmSound: $event })"
        />
        <Button label="Прослушать" icon="pi pi-volume-up" severity="secondary" @click="preview" />
      </div>
    </div>

    <div v-if="store.isAdmin" class="sync-settings__link">
      <div class="sync-settings__row">
        <label for="guest-music-enabled">Яндекс Музыка на гостевом экране</label>
        <ToggleSwitch
          input-id="guest-music-enabled" :model-value="store.settings.guestMusicEnabled"
          @update:model-value="store.updateSettings({ guestMusicEnabled: $event })"
        />
      </div>
      <template v-if="store.settings.guestMusicEnabled">
        <label for="guest-music-link">Ссылка на трек, альбом или HTML-код плеера</label>
        <form class="sync-settings__pin-form" @submit.prevent="saveMusicLink">
          <InputText id="guest-music-link" v-model="musicLink" maxlength="8192" placeholder="https://music.yandex.ru/…" />
          <Button type="submit" label="Сохранить" severity="secondary" />
        </form>
        <p v-if="musicError" class="sync-settings__error" role="alert">{{ musicError }}</p>
        <p v-else class="sync-settings__hint">Для плейлиста скопируйте «Поделиться → HTML-код». Музыку включают вручную в плеере.</p>
      </template>
    </div>

    <div class="sync-settings__volume">
      <label id="guest-volume-label">Громкость: {{ volumePercent }}%</label>
      <Slider
        v-model="volumePercent"
        :min="0"
        :max="100"
        :step="5"
        aria-labelledby="guest-volume-label"
      />
    </div>

    <div class="sync-settings__pin sync-settings__pin--guest">
      <div class="sync-settings__row">
        <span>PIN для гостевого экрана</span>
        <div class="sync-settings__inline">
          <Button
            :label="hasGuestPin ? 'Изменить PIN' : 'Задать PIN'"
            severity="secondary"
            @click="openGuestPinForm"
          />
          <Button v-if="hasGuestPin" label="Убрать" severity="secondary" variant="text" @click="removeGuestPin" />
        </div>
      </div>
      <p v-if="!hasGuestPin" class="sync-settings__hint" role="note">
        Если PIN не задан, звук на гостевом экране отключается без подтверждения, а выход к расписанию работает как раньше.
      </p>
      <p v-else class="sync-settings__hint" role="note">
        Нужен для отключения звука и выхода к расписанию на гостевом экране. Вводится кнопками на экране.
      </p>
      <p v-if="guestPinSaved" class="sync-settings__hint" role="status">PIN сохранён.</p>
      <form v-if="guestPinFormOpen" class="sync-settings__pin-form" @submit.prevent="saveGuestPin">
        <InputText
          v-model="guestPin"
          type="password"
          inputmode="numeric"
          autocomplete="off"
          maxlength="6"
          placeholder="Новый PIN"
          aria-label="Новый PIN гостевого экрана"
        />
        <InputText
          v-model="guestPinRepeat"
          type="password"
          inputmode="numeric"
          autocomplete="off"
          maxlength="6"
          placeholder="Ещё раз"
          aria-label="Повторите PIN гостевого экрана"
        />
        <Button type="submit" label="Сохранить" />
        <p v-if="guestPinError" class="sync-settings__error" role="alert">{{ guestPinError }}</p>
      </form>
    </div>

    <div v-if="!firebaseReady" class="sync-settings__pin">
      <div class="sync-settings__row">
        <span>PIN администратора</span>
        <div class="sync-settings__inline">
          <Button
            :label="hasPin ? 'Изменить PIN' : 'Задать PIN'"
            severity="secondary"
            @click="openPinForm"
          />
          <Button v-if="hasPin" label="Убрать" severity="secondary" variant="text" @click="removePin" />
        </div>
      </div>
      <p v-if="!hasPin" class="sync-settings__warning" role="note">
        <i class="pi pi-exclamation-triangle" aria-hidden="true" />
        Перед открытием гостевого экрана задайте PIN администратора для выхода.
      </p>
      <p v-if="pinSaved" class="sync-settings__hint" role="status">PIN сохранён.</p>
      <form v-if="pinFormOpen" class="sync-settings__pin-form" @submit.prevent="savePin">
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
        <p v-if="pinError" class="sync-settings__error" role="alert">{{ pinError }}</p>
      </form>
    </div>

    <p v-if="firebaseReady && !hasGuestPin" class="sync-settings__hint">PIN для выхода не задан — используется пароль вашего аккаунта администратора.</p>
    <Button
      label="Открыть гостевой экран на этом устройстве"
      icon="pi pi-desktop"
      severity="secondary"
      :disabled="!firebaseReady && !hasPin"
      @click="openGuestHere"
    />
  </div>
</template>

<style lang="sass" scoped>
@use './SyncSettings'
</style>
