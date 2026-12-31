import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import GuestEventCard from './GuestEventCard.vue'

import type { EventStatus, Participant } from '../../model/types'

const participant: Participant = { id: 'r', name: 'Миша', color: '#cfe2ff', order: 0 }

function mountCard(props: { effect?: Participant['dismissEffect']; status?: EventStatus; seen?: boolean; ringing?: boolean } = {}) {
  return mount(GuestEventCard, {
    props: { title: 'Вокал', category: 'activity', time: '09:00', place: 'Студия', participants: [participant], status: 'upcoming', ...props },
  })
}

describe('GuestEventCard', () => {
  it('updates the ringing hint with the profile color and contrasting ink', async () => {
    const wrapper = mountCard({ ringing: true })
    const hint = wrapper.get<HTMLElement>('.guest-card').element.style
    expect(hint.getPropertyValue('--ringing-color')).toBe(participant.color)
    expect(hint.getPropertyValue('--hint-ink')).toBe('#1f2937')
    await wrapper.setProps({
      participants: [participant, { ...participant, id: 'b', color: '#10203a' }],
      participantColor: '#10203a',
    })
    expect(hint.getPropertyValue('--ringing-color')).toBe('#10203a')
    expect(hint.getPropertyValue('--hint-ink')).toBe('#ffffff')
  })

  it('в обычном состоянии это не кнопка и не звенит', () => {
    const wrapper = mountCard()
    expect(wrapper.element.tagName).toBe('DIV')
    expect(wrapper.text()).toContain('Вокал')
    expect(wrapper.text()).toContain('09:00')
    expect(wrapper.text()).not.toContain('Нажмите')
  })

  it('звенящая карточка — кнопка с подсказкой и колокольчиком, нажатие отключает', async () => {
    const wrapper = mountCard({ ringing: true })
    expect(wrapper.element.tagName).toBe('BUTTON')
    expect(wrapper.classes()).toContain('is-ringing')
    expect(wrapper.text()).toContain('Нажмите, чтобы отключить')
    expect(wrapper.find('.pi-bell').exists()).toBe(true)
    await wrapper.trigger('click')
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
  })

  it.each([['shatter', '.guest-card__fracture'], ['deflate', '.guest-card__latex']] as const)('shows %s on click and keeps the mark after reopening', async (effect, selector) => {
    const wrapper = mountCard({ effect, ringing: true })
    await wrapper.trigger('click')
    await wrapper.setProps({ seen: true, ringing: false })
    expect(wrapper.find(selector).exists()).toBe(true)
    expect(wrapper.classes()).toContain('is-reacting')
    const reopened = mountCard({ effect, seen: true })
    expect(reopened.find(selector).exists()).toBe(true)
    expect(reopened.classes()).not.toContain('is-reacting')
  })

  it.each(['plane', 'stamp', 'bubble', 'leaf', 'ticket', 'shot', 'zipper', 'foam', 'camera', 'bulb', 'eraser', 'darts'] as const)('acknowledges %s once and preserves its seen state', async (effect) => {
    const card = mountCard({ effect, ringing: true })
    await card.trigger('click')
    await card.trigger('click')
    expect(card.emitted('dismiss')).toHaveLength(1)
    const seen = mountCard({ effect, seen: true })
    expect(seen.attributes('data-effect')).toBe(effect)
    expect(seen.get('.guest-card__seen').text()).toContain('Увидено')
    expect(seen.classes()).not.toContain('is-reacting')
  })

  it('обычная карточка не отправляет dismiss по нажатию', async () => {
    const wrapper = mountCard({ status: 'current' })
    await wrapper.trigger('click')
    expect(wrapper.emitted('dismiss')).toBeUndefined()
  })

  it('увиденная карточка помечена галочкой и приглушена', () => {
    const wrapper = mountCard({ seen: true })
    expect(wrapper.classes()).toContain('is-seen')
    expect(wrapper.find('.pi-check-circle').exists()).toBe(true)
    expect(wrapper.text()).toContain('Увидено')
  })

  it.each([
    ['current', 'is-current', 'Сейчас'],
    ['next', 'is-next', 'Дальше'],
    ['past', 'is-past', ''],
  ] as const)('статус %s даёт класс %s', (status, cls, tag) => {
    const wrapper = mountCard({ status })
    expect(wrapper.classes()).toContain(cls)
    expect(wrapper.text()).toContain(tag)
  })

  it('во время звонка не показывает галочку, даже если уже было увидено', () => {
    const wrapper = mountCard({ ringing: true, seen: true })
    expect(wrapper.find('.pi-check-circle').exists()).toBe(false)
  })
})
