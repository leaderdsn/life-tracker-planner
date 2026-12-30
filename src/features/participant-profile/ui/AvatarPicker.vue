<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import { ACCESS_BADGES, AccessBadgeIcon } from '@/entities/room'
import type { ParticipantAccessBadge } from '@/entities/room'
import { resizeAvatar } from '@/entities/schedule'
import { Avatar } from '@/shared/ui'

const props = defineProps<{
  name: string
  color: string
  avatar?: string
  profileRole?: 'admin' | 'coadmin' | 'participant'
  permissions?: ParticipantAccessBadge[]
}>()

const emit = defineEmits<{
  change: [dataUrl: string]
  remove: []
}>()

const roleLabel = computed(() => {
  const role = props.profileRole
  if (!role) return ''
  return role === 'participant' ? 'Участник' : ACCESS_BADGES[role].label
})
const roleBadge = computed(() => props.profileRole === 'admin' || props.profileRole === 'coadmin' ? props.profileRole : null)

const inputId = useId()
const input = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const error = ref('')

async function onPick(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  busy.value = true
  error.value = ''
  try {
    emit('change', await resizeAvatar(file))
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Не получилось загрузить фото'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="avatar-picker">
    <div class="avatar-picker__portrait">
      <Avatar :name="name" :color="color" :src="avatar" size="xl" />
      <div v-if="roleBadge" class="avatar-picker__badge avatar-picker__badge--role">
        <AccessBadgeIcon :badge="roleBadge" :title="undefined" tabindex="0" />
        <span class="avatar-picker__tooltip" aria-hidden="true">{{ roleLabel }}</span>
      </div>
      <div
        v-for="(permission, index) in permissions"
        :key="permission"
        class="avatar-picker__badge"
        :class="`avatar-picker__badge--${index}`"
      >
        <AccessBadgeIcon :badge="permission" :title="undefined" tabindex="0" />
        <span class="avatar-picker__tooltip" aria-hidden="true">{{ ACCESS_BADGES[permission].label }}</span>
      </div>
    </div>
    <div class="avatar-picker__actions">
      <p v-if="roleLabel" class="avatar-picker__role">Роль: <strong>{{ roleLabel }}</strong></p>
      <input
        :id="inputId"
        ref="input"
        class="avatar-picker__input"
        type="file"
        accept="image/*"
        tabindex="-1"
        @change="onPick"
      >
      <Button
        :label="avatar ? 'Заменить фото' : 'Загрузить фото'"
        icon="pi pi-camera"
        severity="secondary"
        :loading="busy"
        @click="input?.click()"
      />
      <Button v-if="avatar" label="Убрать фото" icon="pi pi-trash" severity="secondary" variant="text" @click="emit('remove')" />
      <p v-if="error" class="avatar-picker__error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style lang="sass" scoped>
@use './AvatarPicker'
</style>
