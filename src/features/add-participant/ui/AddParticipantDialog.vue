<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'

import { ParticipantCredentialsError, roomError, useRoomStore, validateParticipantCredentials } from '@/entities/room'
import { ColorSwatches, EventForm, initialOf, useScheduleStore, VIVID_COLORS, WEEKDAY_SHORT } from '@/entities/schedule'
import type { NewEvent } from '@/entities/schedule'
import { readableInk } from '@/shared/lib'
import { AppDialog } from '@/shared/ui'

const emit = defineEmits<{
  created: [participantId: string]
}>()

const visible = defineModel<boolean>('visible', { required: true })

const PLACEHOLDER_ID = 'new-participant'

const store = useScheduleStore()
const rooms = useRoomStore()
const form = useTemplateRef<InstanceType<typeof EventForm>>('form')

const step = ref<1 | 2>(1)
const name = ref('')
const color = ref<string>(VIVID_COLORS[0] ?? '#C62828')
const nameError = ref('')
const loginError = ref('')
const passwordError = ref('')
const formError = ref('')
const pending = ref<NewEvent[]>([])
const login = ref('')
const password = ref('')
const busy = ref(false)

const header = computed(() => (step.value === 1 ? 'Новый участник' : `Занятия: ${name.value.trim()}`))
const previewInitial = computed(() => initialOf(name.value) || '?')

function clearErrors() {
  nameError.value = loginError.value = passwordError.value = formError.value = ''
}

function showError(error: unknown) {
  const message = roomError(error)
  if (error instanceof ParticipantCredentialsError) {
    if (error.field === 'login') loginError.value = message
    else passwordError.value = message
    return
  }
  const code = (error as { code?: string } | null)?.code
  if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') passwordError.value = message
  else formError.value = message
}

watch(name, () => { nameError.value = '' })
watch(login, () => { loginError.value = '' })
watch(password, () => { passwordError.value = '' })

watch(visible, (open) => {
  if (!open) return
  step.value = 1
  name.value = ''
  color.value = VIVID_COLORS[store.participants.length % VIVID_COLORS.length] ?? color.value
  clearErrors()
  login.value = ''
  password.value = ''
  pending.value = []
})

function toStepTwo() {
  clearErrors()
  if (!name.value.trim()) {
    nameError.value = 'Как зовут участника?'
    return
  }
  if (rooms.enabled) {
    try { validateParticipantCredentials(login.value.trim().toLowerCase(), password.value) }
    catch (error) { showError(error); return }
  }
  step.value = 2
}

function addToList(events: NewEvent[]) {
  pending.value.push(...events)
}

function describe(event: NewEvent): string {
  const when = event.day ? WEEKDAY_SHORT[event.day] : (event.date ?? '')
  const time = event.end ? `${event.start}–${event.end}` : event.start
  return `${when} · ${time}`
}

async function finish() {
  if (busy.value) return
  if (form.value && !form.value.isBlank() && !form.value.submit()) return
  busy.value = true
  clearErrors()
  const id = rooms.enabled ? crypto.randomUUID() : undefined
  try {
    if (id) await rooms.saveAccount(id, login.value, password.value)
    const participant = store.addParticipant({ name: name.value.trim(), color: color.value, id })
    if (pending.value.length > 0) {
      store.addEvents(pending.value.map((event) => ({ ...event, participantIds: [participant.id] })))
    }
    password.value = ''
    visible.value = false
    emit('created', participant.id)
  } catch (error) {
    showError(error)
    step.value = 1
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppDialog v-model:visible="visible" :header="header" :busy="busy" wide>
    <form v-if="step === 1" class="add-participant" novalidate @submit.prevent="toStepTwo">
      <div class="add-participant__field">
        <label class="add-participant__label" for="participant-name">Имя</label>
        <InputText
          id="participant-name"
          v-model="name"
          autocomplete="off"
          placeholder="Например, Аня"
          :invalid="Boolean(nameError)"
          :aria-describedby="nameError ? 'participant-name-error' : undefined"
          autofocus
          fluid
        />
        <p v-if="nameError" id="participant-name-error" class="add-participant__error" role="alert">{{ nameError }}</p>
      </div>

      <template v-if="rooms.enabled">
        <div class="add-participant__field">
          <label for="participant-login">Логин для входа</label>
          <InputText
            id="participant-login"
            v-model="login"
            :invalid="Boolean(loginError)"
            :aria-describedby="loginError ? 'participant-login-error' : undefined"
            autocomplete="off"
            fluid
          />
          <p v-if="loginError" id="participant-login-error" class="add-participant__error" role="alert">{{ loginError }}</p>
        </div>
        <div class="add-participant__field">
          <label for="participant-password">Пароль (необязательно)</label>
          <InputText
            id="participant-password"
            v-model="password"
            type="password"
            :invalid="Boolean(passwordError)"
            :aria-describedby="passwordError ? 'participant-password-error participant-password-hint' : 'participant-password-hint'"
            autocomplete="new-password"
            fluid
          />
          <p v-if="passwordError" id="participant-password-error" class="add-participant__error" role="alert">{{ passwordError }}</p>
          <small id="participant-password-hint">Без пароля участник войдёт по коду комнаты и логину после подтверждения устройства.</small>
        </div>
      </template>

      <div class="add-participant__field">
        <span class="add-participant__label">Цвет</span>
        <ColorSwatches v-model="color" />
      </div>

      <div class="add-participant__preview" aria-label="Так будет выглядеть метка">
        <span class="add-participant__chip" :style="{ '--aero-color': color, color: readableInk(color) }">
          <span class="add-participant__initial" aria-hidden="true">{{ previewInitial }}</span>
          {{ name.trim() || 'Имя участника' }}
        </span>
      </div>

      <p v-if="formError" class="add-participant__error" role="alert">{{ formError }}</p>
      <Button type="submit" label="Дальше" icon="pi pi-arrow-right" icon-pos="right" fluid />
    </form>

    <div v-else class="add-participant">
      <p class="add-participant__hint">Добавьте занятия или пропустите этот шаг: их можно добавить позже.</p>

      <EventForm
        ref="form"
        :participant-ids="[PLACEHOLDER_ID]"
        submit-label="Добавить в список"
        @submit="addToList"
      />

      <section v-if="pending.length > 0" class="add-participant__list" aria-label="Добавленные занятия">
        <h3 class="add-participant__list-title">В списке: {{ pending.length }}</h3>
        <ul>
          <li v-for="(event, index) in pending" :key="index">
            <span class="add-participant__list-title-text">{{ event.title }}</span>
            <span class="add-participant__list-meta">{{ describe(event) }}</span>
            <Button
              icon="pi pi-times"
              severity="secondary"
              variant="text"
              rounded
              :aria-label="`Убрать «${event.title}» из списка`"
              @click="pending.splice(index, 1)"
            />
          </li>
        </ul>
      </section>
    </div>

    <template v-if="step === 2" #footer>
      <Button label="Назад" severity="secondary" variant="text" icon="pi pi-arrow-left" :disabled="busy" @click="step = 1" />
      <Button
        :label="pending.length > 0 ? 'Готово' : 'Пропустить и закончить'"
        icon="pi pi-check"
        :loading="busy"
        @click="finish"
      />
    </template>
  </AppDialog>
</template>

<style lang="sass" scoped>
@use './AddParticipantDialog'
</style>
