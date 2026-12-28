<script setup lang="ts">
import { storeToRefs } from 'pinia'

import type { PageSection } from '@/entities/schedule'

import { usePageSectionsStore } from '../model/pageSections'
import type { SectionMode } from '../model/pageSections'

const sections = usePageSectionsStore()
const { modes } = storeToRefs(sections)

const ITEMS: { section: PageSection; label: string }[] = [
  { section: 'progress', label: 'Выполнено' },
  { section: 'yearSummary', label: 'Итоги года' },
  { section: 'legend', label: 'Обозначения' },
]

const OPTIONS: { value: SectionMode; label: string }[] = [
  { value: 'off', label: 'Показывать всем' },
  { value: 'self', label: 'Скрыть у себя' },
  { value: 'all', label: 'Скрыть у всех' },
]

function setMode(section: PageSection, value: unknown) {
  if (value === 'off' || value === 'self' || value === 'all') sections.setMode(section, value)
}
</script>

<template>
  <div class="section-visibility">
    <p class="section-visibility__hint">
      «У себя» скрывает раздел только на вашем устройстве, «У всех» — на всех устройствах, включая участников.
    </p>
    <div v-for="item in ITEMS" :key="item.section" class="section-visibility__row">
      <label :for="`section-visibility-${item.section}`">{{ item.label }}</label>
      <Select
        :input-id="`section-visibility-${item.section}`"
        :model-value="modes[item.section]"
        :options="OPTIONS"
        option-value="value"
        option-label="label"
        @update:model-value="setMode(item.section, $event)"
      />
    </div>
  </div>
</template>

<style lang="sass" scoped>
.section-visibility
  display: grid
  gap: .6rem

  &__hint
    margin: 0
    color: var(--app-ink-muted)
    font-size: .875rem

  &__row
    display: grid
    gap: .3rem

    label
      font-size: .875rem
      font-weight: 600

  :deep(.p-select)
    width: 100%
</style>
