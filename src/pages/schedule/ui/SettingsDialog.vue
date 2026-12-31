<script setup lang="ts">
import { useConfirm } from 'primevue/useconfirm'
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { roomError, useRoomStore } from '@/entities/room'
import { useDeviceStore, useScheduleStore } from '@/entities/schedule'
import { PlaybackSettings } from '@/features/guest-playback'
import { WeatherSettings } from '@/features/guest-weather'
import { downloadScheduleBackup, ImportExportPanel } from '@/features/import-export'
import { NotificationSettings } from '@/features/notifications'
import { OwnedRoomPicker, RoomDevices } from '@/features/room-access'
import { SectionVisibilitySettings } from '@/features/schedule-sections'
import { SyncSettings } from '@/features/sync-settings'
import { CalendarThemeSettings } from '@/features/toggle-theme'
import { ROUTE_NAMES } from '@/shared/config'
import { AppDialog } from '@/shared/ui'

const visible = defineModel<boolean>('visible', { required: true })

const store = useScheduleStore()
const device = useDeviceStore()
const router = useRouter()
const confirm = useConfirm()
const rooms = useRoomStore()
const deleteOpen = ref(false)
const deleteBusy = ref(false)
const deleteError = ref('')

async function logout() {
  try { await rooms.logout(); visible.value = false }
  catch (error) { window.alert(roomError(error)) }
}

async function deleteRoom() {
  if (deleteBusy.value) return
  deleteBusy.value = true
  deleteError.value = ''
  try { await rooms.deleteRoomAndLogout(); deleteOpen.value = false; visible.value = false }
  catch (error) { deleteError.value = roomError(error) }
  finally { deleteBusy.value = false }
}

function confirmDelete() {
  deleteError.value = ''
  deleteOpen.value = true
}

function saveRoomBackup() {
  deleteError.value = ''
  try { downloadScheduleBackup(store.exportJson()) }
  catch { deleteError.value = 'Не удалось скачать копию расписания. Попробуйте ещё раз.' }
}

function switchUser() {
  confirm.require({
    header: 'Сменить пользователя?',
    message: 'Устройство перейдёт к выбору пользователя. Вернуться в режим администратора можно по PIN',
    acceptLabel: 'Сменить',
    rejectLabel: 'Отмена',
    accept: () => {
      visible.value = false
      device.logout()
      void router.replace({ name: ROUTE_NAMES.join })
    },
  })
}
</script>

<template>
  <AppDialog v-model:visible="visible" header="Настройки" wide>
    <div class="settings-dialog">
      <section v-if="rooms.session?.role === 'admin' && rooms.session.owner" aria-labelledby="settings-owned-rooms">
        <h3 id="settings-owned-rooms" class="settings-dialog__title">Мои комнаты</h3>
        <OwnedRoomPicker />
      </section>
      <section aria-labelledby="settings-theme">
        <h3 id="settings-theme" class="settings-dialog__title">Оформление</h3>
        <CalendarThemeSettings />
      </section>
      <section aria-labelledby="settings-marks">
        <h3 id="settings-marks" class="settings-dialog__title">Отметки о выполнении</h3>
        <div class="settings-dialog__row">
          <div class="settings-dialog__label">
            <label for="settings-auto-complete">Отмечать выполненным автоматически</label>
            <p class="settings-dialog__hint">Занятие отмечается, когда наступает время следующего</p>
          </div>
          <ToggleSwitch
            input-id="settings-auto-complete"
            :model-value="store.settings.autoComplete"
            @update:model-value="store.updateSettings({ autoComplete: $event })"
          />
        </div>
      </section>
      <section aria-labelledby="settings-sections">
        <h3 id="settings-sections" class="settings-dialog__title">Разделы страницы</h3>
        <SectionVisibilitySettings />
      </section>
      <section aria-labelledby="settings-notify">
        <h3 id="settings-notify" class="settings-dialog__title">Напоминания</h3>
        <NotificationSettings />
      </section>
      <section aria-labelledby="settings-guest">
        <h3 id="settings-guest" class="settings-dialog__title">Гостевой экран</h3>
        <SyncSettings />
        <WeatherSettings />
        <PlaybackSettings
          v-if="visible && (rooms.enabled ? rooms.session?.role === 'admin' && rooms.session.owner : device.role === 'admin')"
          :key="rooms.session?.room ?? device.householdId ?? 'local'"
        />
      </section>
      <RoomDevices v-if="rooms.enabled && visible" />
      <section v-if="device.householdId" aria-labelledby="settings-user">
        <h3 id="settings-user" class="settings-dialog__title">Пользователь</h3>
        <Button v-if="rooms.enabled" label="Выйти" icon="pi pi-sign-out" severity="secondary" @click="logout" />
        <Button v-else label="Сменить пользователя" icon="pi pi-users" severity="secondary" @click="switchUser" />
      </section>
      <section aria-labelledby="settings-data">
        <h3 id="settings-data" class="settings-dialog__title">Данные</h3>
        <ImportExportPanel />
      </section>
      <section v-if="rooms.session?.role === 'admin' && rooms.session.owner" aria-labelledby="settings-delete-room">
        <h3 id="settings-delete-room" class="settings-dialog__title">Удаление комнаты</h3>
        <Button label="Удалить текущую комнату" icon="pi pi-trash" severity="danger" outlined @click="confirmDelete" />
      </section>
    </div>
  </AppDialog>

  <AppDialog v-model:visible="deleteOpen" header="Удалить текущую комнату навсегда?" :busy="deleteBusy">
    <p>Данные текущей комнаты будут удалены без возможности восстановления. После удаления вы выйдете из аккаунта.</p>
    <p>Перед удалением можно скачать резервную копию расписания в JSON.</p>
    <p v-if="deleteError" role="alert">{{ deleteError }}</p>
    <template #footer>
      <Button label="Отмена" severity="secondary" :disabled="deleteBusy" @click="deleteOpen = false" />
      <Button label="Скачать копию" icon="pi pi-download" severity="secondary" :disabled="deleteBusy" @click="saveRoomBackup" />
      <Button label="Удалить и выйти" severity="danger" :loading="deleteBusy" @click="deleteRoom" />
    </template>
  </AppDialog>
</template>

<style lang="sass" scoped>
@use './SettingsDialog'
</style>
