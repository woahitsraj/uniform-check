const fs = require('node:fs');
const path = require('node:path');
const { DEFAULTS, validateSettings } = require('./schedule.cjs');

function readStore(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { settings: validateSettings(data.settings), fired: data.fired ?? {} };
  } catch (error) {
    if (error.code === 'ENOENT') return { settings: structuredClone(DEFAULTS), fired: {} };
    throw new Error(`Could not read your saved reminders. Your file has been kept at ${file}. ${error.message}`);
  }
}

function writeStore(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(`${file}.tmp`, file);
}

module.exports = { readStore, writeStore };
