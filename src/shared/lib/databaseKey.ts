export const databaseKey = (key: string) =>
  key.replace(/[%.$#[\]/\u0000-\u001f\u007f]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()}`)
