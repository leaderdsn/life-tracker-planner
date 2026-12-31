import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'

import PlaybackSettings from './PlaybackSettings.vue'
import type * as ProgramModule from './program'

const save = vi.fn()
vi.mock('./program', async (original) => ({
  ...await original<typeof ProgramModule>(),
  useGuestProgram: () => ({ roomId: () => 'room', program: ref(null), ready: ref(true), error: ref(''), save }),
}))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

it('previews unsaved countdown settings locally and stops the demo', async () => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  // jsdom does not implement native modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.dispatchEvent(new Event('close')) }
  vi.stubGlobal('Audio', class { play = vi.fn().mockResolvedValue(undefined); pause() {}; load() {}; removeAttribute() {} })
  const wrapper = mount(PlaybackSettings, { global: { stubs: { Select: { props: ['modelValue'], emits: ['update:modelValue'], template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', Number($event.target.value))"><option value="3">3 с</option></select>' }, Button: { props: ['label'], template: '<button>{{ label }}</button>' } } } })
  await wrapper.get('select').setValue(3)
  await wrapper.findAll('button').find((button) => button.text() === 'Демонстрация')!.trigger('click')
  expect(wrapper.get('dialog strong').text()).toBe('3')
  await vi.advanceTimersByTimeAsync(1000)
  expect(wrapper.get('dialog strong').text()).toBe('2')
  await wrapper.get('.demo-stop').trigger('click')
  expect(wrapper.find('dialog').exists()).toBe(false)
  expect(save).not.toHaveBeenCalled()
  wrapper.unmount()
})
