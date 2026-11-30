const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const run = promisify(execFile);
const scripts = __dirname.replace('app.asar', 'app.asar.unpacked');
const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
const winArgs = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(scripts, 'speak-win.ps1')];
let active;

async function getVoices() {
  const { stdout } = process.platform === 'darwin'
    ? await run(path.join(scripts, 'speech-mac'), ['--list'])
    : await run(powershell, [...winArgs, '-ListVoices'], { windowsHide: true });
  const result = JSON.parse(stdout.replace(/^\uFEFF/, ''));
  result.voices.sort((a, b) => Number(b.language.startsWith('en')) - Number(a.language.startsWith('en')) ||
    b.quality - a.quality || a.name.localeCompare(b.name));
  return result;
}

function stop() {
  if (!active) return;
  active.cancelled = true;
  if (process.platform === 'darwin') active.child?.kill();
  else if (active.directory) fs.writeFileSync(path.join(active.directory, 'stop'), '');
}

function playback(command, args, operation) {
  return new Promise((resolve, reject) => {
    operation.child = execFile(command, args, { windowsHide: true }, (error, stdout, stderr) => {
      operation.child = null;
      if (error && !operation.cancelled) reject(new Error(stderr.trim() || error.message));
      else resolve();
    });
    if (operation.cancelled && process.platform === 'darwin') operation.child.kill();
  });
}

async function speak(settings) {
  if (active) throw new Error('An announcement is already playing.');
  const operation = { cancelled: false, child: null, directory: null };
  active = operation;
  try {
    if (process.platform === 'darwin') {
      const { stdout } = await run('/usr/bin/osascript', ['-e',
        'set v to get volume settings\nreturn (output volume of v as text) & "," & (output muted of v as text)']);
      const [volume, muted] = stdout.trim().split(',');
      if (!/^\d{1,3}$/.test(volume) || !['true', 'false'].includes(muted)) throw new Error('Could not read the current output volume.');
      try {
        await run('/usr/bin/osascript', ['-e', `set volume output volume ${settings.volume} without output muted`]);
        if (!operation.cancelled) await playback(path.join(scripts, 'speech-mac'),
          [settings.voice || '', String(settings.rate ?? 1), settings.message], operation);
      } finally {
        await run('/usr/bin/osascript', ['-e', `set volume output volume ${volume} output muted ${muted}`]);
      }
    } else if (process.platform === 'win32') {
      operation.directory = fs.mkdtempSync(path.join(os.tmpdir(), 'uniform-speech-'));
      await playback(powershell, [...winArgs,
        '-MessageBase64', Buffer.from(settings.message).toString('base64'), '-Volume', String(settings.volume),
        '-VoiceBase64', Buffer.from(settings.voice || '').toString('base64'), '-Rate', String(settings.rate ?? 1),
        '-StopFile', path.join(operation.directory, 'stop')], operation);
    } else {
      throw new Error('Announcements are supported on macOS and Windows.');
    }
    return { stopped: operation.cancelled };
  } catch (error) {
    throw new Error(`Could not play the announcement. ${error.message}`);
  } finally {
    if (operation.directory) fs.rmSync(operation.directory, { recursive: true, force: true });
    active = undefined;
  }
}

module.exports = { speak, stop, getVoices };
