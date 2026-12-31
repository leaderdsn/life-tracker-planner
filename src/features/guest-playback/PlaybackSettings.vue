<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'

import { roomError } from '@/entities/room'
import { useScheduleStore } from '@/entities/schedule'

import GuestPlayback from './GuestPlayback.vue'
import { maxBytes, nextNewYear, useGuestProgram } from './program'
import type { Program } from './program'

const { roomId, program, ready, error, save } = useGuestProgram()
const store = useScheduleStore()
const demo = ref<Program | null>(null)
const demoDialog = useTemplateRef<HTMLDialogElement>('demoDialog')
const time = ref('')
const seconds = ref<Program['seconds']>(10)
const fireworks = ref(true)
const file = ref<File>()
const filePicker = useTemplateRef<HTMLInputElement>('filePicker')
const durations = [10, 5, 3].map((value) => ({ value, label: `${value} с` }))
const message = ref('')
const busy = ref(false)
watch([roomId, program], () => {
  const date = new Date(program.value?.at ?? nextNewYear(Date.now()))
  time.value = new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  seconds.value = program.value?.seconds ?? 10
  fireworks.value = program.value?.fireworks ?? true
  file.value = undefined
}, { immediate: true })

function readMp3(source: File): Promise<string> {
  if (!source.size || source.size > maxBytes || !/\.mp3$/i.test(source.name)) throw new Error('Выберите MP3 размером до 7 МБ')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Не удалось прочитать MP3'))
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'))
    reader.readAsDataURL(source.slice(0, source.size, 'audio/mpeg'))
  })
}

async function preview() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    const audio = file.value ? await readMp3(file.value) : program.value?.audio ?? ''
    demo.value = { at: Date.now() + seconds.value * 1000, seconds: seconds.value, fireworks: fireworks.value, audio, name: file.value?.name ?? program.value?.name ?? 'Отсчёт завершён' }
    await nextTick()
    demoDialog.value?.showModal()
  } catch (reason) { message.value = roomError(reason); demo.value = null }
  finally { busy.value = false }
}

async function submit(cancel = false) {
  const room = roomId()
  if (!room || busy.value) return
  busy.value = true
  message.value = ''
  try {
    let next: Program | null = null
    if (!cancel) {
      const at = new Date(time.value).getTime()
      if (!Number.isFinite(at) || at <= Date.now()) throw new Error('Выберите будущее время запуска')
      const audio = file.value ? await readMp3(file.value) : program.value?.audio
      if (!audio) throw new Error('Выберите файл MP3')
      next = { at, seconds: seconds.value, fireworks: fireworks.value, audio, name: file.value?.name ?? program.value!.name }
    }
    await save(room, next)
    message.value = cancel ? 'Запуск отменён' : 'Запуск запланирован'
  } catch (reason) { message.value = roomError(reason) }
  finally { busy.value = false }
}
</script>

<template>
  <fieldset class="playback-settings" :disabled="busy">
    <legend>Музыка по расписанию</legend>
    <div class="playback-settings__field">
      <span>Файл MP3 (до 7 МБ)</span>
      <div class="playback-settings__file">
        <Button type="button" label="Выбрать MP3" icon="pi pi-folder-open" severity="secondary" outlined @click="filePicker?.click()" />
        <input ref="filePicker" type="file" accept=".mp3,audio/mpeg" hidden @change="file = ($event.target as HTMLInputElement).files?.[0]">
        <span v-if="file || program" class="playback-settings__filename" aria-live="polite">{{ file?.name ?? program?.name }}</span>
      </div>
    </div>
    <div class="playback-settings__field">
      <label for="guest-playback-time">Дата и время на этом устройстве</label>
      <InputText id="guest-playback-time" v-model="time" type="datetime-local" fluid />
    </div>
    <div class="playback-settings__field">
      <label for="guest-playback-duration">Голосовой отсчёт</label>
      <Select v-model="seconds" input-id="guest-playback-duration" :options="durations" option-label="label" option-value="value" fluid />
    </div>
    <div class="playback-settings__switch">
      <label for="guest-playback-fireworks">Салют во время музыки</label>
      <ToggleSwitch v-model="fireworks" input-id="guest-playback-fireworks" />
    </div>
    <div class="playback-settings__actions">
      <Button label="Демонстрация" severity="secondary" @click="preview" />
      <Button label="Запланировать" :disabled="!ready" @click="submit()" />
      <Button v-if="program" label="Отменить запуск" variant="text" @click="submit(true)" />
    </div>
    <span v-if="message || error" role="status">{{ message || error }}</span>
  </fieldset>
  <dialog v-if="demo" ref="demoDialog" class="demo-dialog" aria-label="Демонстрация гостевого экрана" @close="demo = null">
    <GuestPlayback
      :program="demo" preview :preview-new-year="/^\d{4}-01-01T00:00$/.test(time)"
      sound :volume="store.settings.alarmVolume" @finished="demoDialog?.close()"
    />
    <Button class="demo-stop" label="Остановить демонстрацию" @click="demoDialog?.close()" />
  </dialog>
</template>

<style lang="sass" scoped>
.playback-settings
  display: grid
  grid-template-columns: minmax(0, 1fr)
  min-width: 0
  margin: ds.$space-4 0 0
  padding: ds.$space-4
  gap: ds.$space-4
  border: 1px solid var(--app-border)
  border-radius: ds.$radius-lg
  legend
    padding-inline: ds.$space-1
    font-weight: 600
  &__field
    display: grid
    grid-template-columns: minmax(0, 1fr)
    gap: ds.$space-2
  &__actions, &__file
    display: flex
    flex-wrap: wrap
    align-items: center
    gap: ds.$space-3
  &__switch
    display: flex
    align-items: center
    justify-content: space-between
    gap: ds.$space-3
  &__filename
    flex: 1 1 10rem
    min-width: 0
    overflow-wrap: anywhere
    color: var(--app-ink-muted)
    font-size: ds.$font-size-sm
.demo-dialog
  position: fixed
  inset: 0
  width: 100%
  height: 100%
  max-width: none
  max-height: none
  border: 0
  background: transparent
.demo-stop
  position: fixed
  z-index: 101
  right: 1rem
  bottom: 1rem
</style>
