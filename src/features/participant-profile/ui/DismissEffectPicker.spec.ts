import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { describe, expect, it, vi } from 'vitest'

import { useScheduleStore } from '@/entities/schedule'
import { dismissEffectLabels } from '@/shared/lib'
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
    for (const effect of ['shatter', 'deflate', 'plane', 'stamp', 'bubble', 'leaf', 'ticket', 'shot', 'zipper', 'foam', 'camera', 'bulb', 'eraser', 'darts', 'standard']) {
      const radio = wrapper.get<HTMLInputElement>(`input[value="${effect}"]`)
      await radio.setValue()
      await flushPromises()
      expect(radio.element.checked).toBe(true)
      expect(store.participantById(id)?.dismissEffect).toBe(effect === 'standard' ? undefined : effect)
      const sample = wrapper.get('.guest-card.is-seen')
      expect(sample.attributes('data-effect')).toBe(effect === 'standard' ? undefined : effect)
    }
    wrapper.unmount()
  })

  it('draws all available animations before repeating and keeps the random preference', async () => {
    const { wrapper, store, id } = setup()
    await wrapper.get('input[value="random"]').setValue()
    await flushPromises()
    const samples = [wrapper.get('.guest-card.is-seen').attributes('data-effect')]
    const count = Object.keys(dismissEffectLabels).length
    for (let i = 0; i < count; i++) {
      await wrapper.get('.dismiss-picker__replay').trigger('click')
      await flushPromises()
      samples.push(wrapper.get('.guest-card.is-seen').attributes('data-effect'))
    }
    expect(new Set(samples.slice(0, count)).size).toBe(count)
    expect(samples[count]).not.toBe(samples[count - 1])
    expect(store.participantById(id)?.dismissEffect).toBe('random')
    wrapper.unmount()
  })

  it('replays the sample without writing the profile again', async () => {
    const { wrapper, store } = setup()
    const save = vi.spyOn(store, 'updateOwnProfile')
    await wrapper.get('input[value="stamp"]').setValue()
    await flushPromises()
    const previous = wrapper.get('.guest-card__stamp').element
    await wrapper.get('.dismiss-picker__replay').trigger('click')
    await flushPromises()
    expect(wrapper.get('.guest-card__stamp').element).not.toBe(previous)
    expect(save).toHaveBeenCalledTimes(1)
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
