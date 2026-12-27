<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import { ROUTE_NAMES } from '@/shared/config'

const props = defineProps<{ register?: boolean }>()
const rooms = useRoomStore()
const role = ref<'admin' | 'participant' | 'delegated'>('admin')
const email = ref('')
const code = ref('')
const login = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')
const message = ref('')
const isAdmin = computed(() => props.register || role.value !== 'participant')
const delegated = computed(() => role.value === 'delegated')

watch([() => props.register, role], () => {
  password.value = ''
  error.value = ''
  message.value = ''
})

async function perform(work: () => Promise<void>) {
  if (busy.value) return
  error.value = ''
  message.value = ''
  busy.value = true
  try { await work() } catch (e) { error.value = roomError(e) } finally { busy.value = false }
}

function submit() {
  return perform(async () => {
    if (isAdmin.value) await rooms.loginAdmin(email.value, password.value, Boolean(props.register), delegated.value ? code.value : '')
    else await rooms.loginParticipant(code.value, login.value, password.value)
    password.value = ''
  })
}

function recover() {
  return perform(async () => {
    await rooms.resetAdminPassword(email.value)
    message.value = 'Если этот адрес зарегистрирован, на него придёт письмо для сброса пароля.'
  })
}

function sendVerification() {
  return perform(async () => {
    await rooms.sendVerification()
    message.value = 'Письмо отправлено. Проверьте входящие и папку «Спам».'
  })
}
</script>

<template>
  <main class="auth-page">
    <section class="auth-card">
      <p class="auth-eyebrow">Семейное расписание</p>
      <h1>{{ register ? (delegated ? 'Регистрация соадминистратора' : 'Создать комнату') : 'Вход в расписание' }}</h1>
      <template v-if="!rooms.enabled">
        <p>Для входа и синхронизации нужно настроить Firebase.</p>
        <RouterLink :to="{ name: ROUTE_NAMES.all }">Локальное расписание</RouterLink>
      </template>
      <template v-else-if="rooms.pending">
        <p role="status">Запрос отправлен. После подтверждения расписание откроется автоматически.</p>
        <p>Код устройства для сверки: <strong>{{ rooms.pending.device.slice(-8) }}</strong></p>
        <Button label="Отменить запрос" severity="secondary" :loading="busy" @click="perform(rooms.logout)" />
      </template>
      <template v-else-if="rooms.verificationEmail">
        <p>Подтвердите адрес <strong>{{ rooms.verificationEmail }}</strong> по ссылке из письма Firebase.</p>
        <Button label="Я подтвердил почту" :loading="busy" @click="perform(rooms.refreshVerification)" />
        <Button label="Отправить письмо" severity="secondary" :disabled="busy" @click="sendVerification" />
        <Button label="Выйти" variant="text" :disabled="busy" @click="perform(rooms.logout)" />
      </template>
      <template v-else>
        <p v-if="register && !delegated">Вы станете администратором и сможете добавлять участников и занятия.</p>
        <p v-if="delegated">Используйте код комнаты и email, который указал её владелец.</p>
        <div class="auth-roles" role="group" aria-label="Роль">
          <Button :label="register ? 'Своя комната' : 'Администратор'" :outlined="register ? delegated : role !== 'admin'" :aria-pressed="register ? !delegated : role === 'admin'" :disabled="busy" @click="role = 'admin'" />
          <Button v-if="!register" label="Участник" :outlined="role !== 'participant'" :aria-pressed="role === 'participant'" :disabled="busy" @click="role = 'participant'" />
          <Button label="Соадминистратор" :outlined="!delegated" :aria-pressed="delegated" :disabled="busy" @click="role = 'delegated'" />
        </div>
        <form @submit.prevent="submit">
          <template v-if="delegated || !isAdmin">
            <label for="auth-room">Код комнаты</label>
            <InputText id="auth-room" v-model="code" autocomplete="off" required :disabled="busy" />
          </template>
          <template v-if="isAdmin">
            <label for="auth-email">Электронная почта</label>
            <InputText id="auth-email" v-model="email" type="email" autocomplete="username" required :disabled="busy" />
          </template>
          <template v-else>
            <label for="auth-login">Логин участника</label>
            <InputText id="auth-login" v-model="login" autocomplete="username" required :disabled="busy" />
          </template>
          <label for="auth-password">Пароль</label>
          <InputText
            id="auth-password"
            v-model="password"
            type="password"
            :autocomplete="register ? 'new-password' : 'current-password'"
            :required="isAdmin"
            :minlength="register ? 6 : undefined"
            :disabled="busy"
          />
          <small v-if="!isAdmin">Оставьте пустым, если администратор не задал пароль. Новое устройство нужно подтвердить.</small>
          <Button type="submit" :label="register ? 'Зарегистрироваться' : 'Войти'" :loading="busy" />
        </form>
        <Button v-if="!register && isAdmin" label="Забыли пароль?" variant="text" :disabled="busy" @click="recover" />
        <RouterLink :to="{ name: register ? ROUTE_NAMES.login : ROUTE_NAMES.register }">
          {{ register ? 'Уже есть аккаунт? Войти' : delegated ? 'Зарегистрироваться как соадминистратор' : 'Создать свою комнату' }}
        </RouterLink>
      </template>
      <p v-if="error || rooms.notice" role="alert">{{ error || rooms.notice }}</p>
      <p v-if="message" role="status">{{ message }}</p>
    </section>
  </main>
</template>

<style lang="sass" scoped>
.auth-page
  min-height: 100dvh
  display: grid
  place-items: center
  padding: 1rem
.auth-card
  display: grid
  gap: 1rem
  width: min(100%, 28rem)
  padding: clamp(1rem, 5vw, 2rem)
  border: 1px solid var(--p-content-border-color)
  border-radius: 1rem
  background: var(--p-content-background)
  :is(h1, p)
    margin: 0
  form
    display: grid
    gap: .6rem
    button
      margin-top: .5rem
.auth-eyebrow
  color: var(--p-text-muted-color)
.auth-roles
  display: flex
  flex-wrap: wrap
  gap: .5rem
</style>
