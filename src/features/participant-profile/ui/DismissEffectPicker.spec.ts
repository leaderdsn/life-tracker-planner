import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { describe, expect, it, vi } from 'vitest'

import { useScheduleStore } from '@/entities/schedule'
import DismissEffectPicker from './DismissEffectPicker.vue'

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useScheduleStore()
  const participant = store.addParticipant({ name: 'Ира', color: '#abc' })
  const wrapper = mount(defineComponent({
    components: { DismissEffectPicker },
    setup: () => ({ store, id: participant.id }),
    template: '<DismissEffectPicker :participant="store.participantById(id)" />',
  }), { global: { plugins: [pinia] } })
  return { wrapper, store, id: participant.id }
}

describe('DismissEffectPicker', () => {
  it('selects and saves all choices through the visible controls', async () => {
    const { wrapper, store, id } = setup()
    for (const effect of ['shatter', 'deflate', 'plane', 'stamp', 'bubble', 'leaf', 'ticket', 'shot', 'standard']) {
      const radio = wrapper.get<HTMLInputElement>(`input[value="${effect}"]`)
      await radio.setValue()
      await flushPromises()
      expect(radio.element.checked).toBe(true)
      expect(store.participantById(id)?.dismissEffect).toBe(effect === 'standard' ? undefined : effect)
    }
    wrapper.unmount()
  })

  it('shows a rejected write and restores the saved selection', async () => {
    const { wrapper, store } = setup()
    vi.spyOn(store, 'updateOwnProfile').mockResolvedValue(false)
    await wrapper.get('input[value="deflate"]').setValue()
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось сохранить')
    expect(wrapper.get<HTMLInputElement>('input[value="standard"]').element.checked).toBe(true)
    wrapper.unmount()
  })
})
