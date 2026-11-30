const DEFAULTS = {
  enabled: true,
  message: 'Uniform check! Are you wearing a tie?',
  volume: 80,
  voice: '',
  rate: 1,
  launchAtLogin: false,
  reminders: []
};

function validateSettings(input) {
  const voice = input?.voice ?? '';
  const rate = input?.rate ?? 1;
  if (!input || typeof input.enabled !== 'boolean' || typeof input.launchAtLogin !== 'boolean' ||
      typeof input.message !== 'string' || !input.message.trim() || input.message.length > 300 ||
      !Number.isInteger(input.volume) || input.volume < 1 || input.volume > 100 ||
      typeof voice !== 'string' || voice.length > 256 || /[\u0000-\u001f]/.test(voice) ||
      typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0.7 || rate > 1.3 ||
      !Array.isArray(input.reminders) || input.reminders.length > 50) {
    throw new Error('Enter a message, a volume from 1 to 100, and up to 50 reminders.');
  }
  const ids = new Set();
  const reminders = input.reminders.map((r) => {
    if (!r || typeof r.id !== 'string' || !/^[\w-]{1,64}$/.test(r.id) || ids.has(r.id) ||
        typeof r.enabled !== 'boolean' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ||
        !Array.isArray(r.days) || !r.days.length || r.days.length > 7 ||
        r.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6) || new Set(r.days).size !== r.days.length) {
      throw new Error('Each reminder needs a valid time and at least one weekday.');
    }
    ids.add(r.id);
    return { id: r.id, time: r.time, days: [...r.days].sort(), enabled: r.enabled };
  });
  return { enabled: input.enabled, message: input.message.trim(), volume: input.volume,
    voice, rate, launchAtLogin: input.launchAtLogin, reminders };
}

function minuteKey(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dueReminders(settings, fired, date) {
  if (!settings.enabled) return [];
  const key = minuteKey(date);
  return settings.reminders.filter((r) => r.enabled && r.days.includes(date.getDay()) &&
    r.time === key.slice(-5) && fired[r.id] !== key);
}

module.exports = { DEFAULTS, validateSettings, minuteKey, dueReminders };
