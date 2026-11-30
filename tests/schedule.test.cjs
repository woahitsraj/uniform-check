const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DEFAULTS, validateSettings, dueReminders, minuteKey } = require('../electron/schedule.cjs');
const { readStore, writeStore } = require('../electron/store.cjs');
const reminder = { id: 'test', time: '09:00', days: [1, 3], enabled: true };
const settings = { ...DEFAULTS, reminders: [reminder] };

test('fires on chosen days and times once per local minute, even after restart', () => {
  const monday = new Date(2026, 10, 30, 9, 0, 30);
  assert.deepEqual(dueReminders(settings, {}, monday), [reminder]);
  assert.deepEqual(dueReminders(settings, { test: minuteKey(monday) }, monday), []);
  assert.deepEqual(dueReminders(settings, {}, new Date(2026, 11, 1, 9, 0)), []);
  assert.deepEqual(dueReminders(settings, {}, new Date(2026, 10, 30, 9, 1)), []);
  assert.deepEqual(dueReminders(settings, {}, new Date(2026, 11, 2, 9, 0)), [reminder]);
  assert.deepEqual(dueReminders({ ...settings, enabled: false }, {}, monday), []);
  assert.deepEqual(dueReminders({ ...settings, reminders: [{ ...reminder, enabled: false }] }, {}, monday), []);
  assert.equal(minuteKey(new Date(2026, 11, 1, 0, 0)), '2026-12-01T00:00');
});

test('rejects invalid IPC data and preserves literal speech text', () => {
  const message = 'Uniform check! "Tie?" $(echo nope) `not code` 🧣';
  assert.equal(validateSettings({ ...settings, message }).message, message);
  assert.equal(validateSettings({ ...settings, voice: 'com.apple.voice.test', rate: 0.85 }).rate, 0.85);
  const { voice, rate, ...legacy } = settings;
  assert.equal(validateSettings(legacy).rate, 1);
  assert.equal(validateSettings(legacy).voice, '');
  for (const input of [null, { ...settings, volume: 101 }, { ...settings, message: '' },
    { ...settings, rate: NaN }, { ...settings, rate: 1.5 }, { ...settings, voice: 123 },
    { ...settings, reminders: [{ ...reminder, time: '25:00' }] },
    { ...settings, reminders: [{ ...reminder, days: [] }] },
    { ...settings, reminders: [{ ...reminder, days: [7] }] },
    { ...settings, reminders: [reminder, reminder] }]) {
    assert.throws(() => validateSettings(input));
  }
});

test('persists settings and duplicate markers and never overwrites an unreadable store', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uniform-store-'));
  const file = path.join(dir, 'reminders.json');
  try {
    assert.deepEqual(readStore(file).settings, DEFAULTS);
    const data = { settings, fired: { test: '2026-11-30T09:00' } };
    writeStore(file, data);
    assert.deepEqual(readStore(file), data);
    fs.writeFileSync(file, 'broken json');
    assert.throws(() => readStore(file), /Could not read/);
    assert.equal(fs.readFileSync(file, 'utf8'), 'broken json');
  } finally { fs.rmSync(dir, { recursive: true }); }
});
