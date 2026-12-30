export const ACCESS_BADGES = {
  admin: { label: 'Владелец комнаты', icon: null },
  coadmin: { label: 'Соадминистратор', icon: null },
  edit: { label: 'Может редактировать назначенные занятия', icon: 'pi pi-pencil' },
  own: { label: 'Может создавать и удалять свои занятия', icon: 'pi pi-calendar-plus' },
  leave: { label: 'Может исключать себя из общих занятий', icon: 'pi pi-sign-out' },
} as const

export type AccessBadge = keyof typeof ACCESS_BADGES
export type ParticipantAccessBadge = Exclude<AccessBadge, 'admin' | 'coadmin'>

export function participantAccessBadges(canEdit: boolean, management: 'own' | 'own-and-leave' | null): ParticipantAccessBadge[] {
  const badges: ParticipantAccessBadge[] = []
  if (canEdit) badges.push('edit')
  if (management) badges.push('own')
  if (management === 'own-and-leave') badges.push('leave')
  return badges
}
