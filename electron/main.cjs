const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, powerMonitor, protocol, net, nativeTheme } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { DEFAULTS, validateSettings, dueReminders, minuteKey } = require('./schedule.cjs');
const { readStore, writeStore } = require('./store.cjs');
const { speak, stop, getVoices } = require('./audio.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.setName('Uniform Check');
if (process.env.UNIFORM_DATA_DIR) app.setPath('userData', process.env.UNIFORM_DATA_DIR);
const devUrl = !app.isPackaged && process.env.UNIFORM_DEV_URL;
const entry = path.join(__dirname, '../build/index.html');
let window, tray, data, file, timer, playing, quitting = false, storageError = '';
let status = { speaking: false, error: '', lastPlayed: null };
let skipMinute = '';

function publish() {
  if (window && !window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.send('status', status);
}

function menu() {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Uniform Check', click: show },
    { label: 'Reminders active', type: 'checkbox', checked: data.settings.enabled, click: (item) => {
      try {
        const next = { ...data, settings: { ...data.settings, enabled: item.checked } };
        persist(next);
        window.webContents.reload();
      } catch (error) { status.error = error.message; publish(); }
      menu();
    } },
    { type: 'separator' },
    { label: 'Quit Uniform Check', click: () => app.quit() }
  ]));
}

function persist(next) {
  if (storageError) throw new Error(storageError);
  writeStore(file, next);
  data = next;
}

function show() { window.show(); window.focus(); }

async function announce(settings) {
  if (playing) throw new Error('An announcement is already playing. Try again when it finishes.');
  status = { ...status, speaking: true, error: '' };
  publish();
  playing = speak(settings);
  try {
    const result = await playing;
    status.stopped = result.stopped;
    if (!result.stopped) status.lastPlayed = new Date().toISOString();
  } catch (error) {
    status.error = error.message;
    throw error;
  } finally {
    playing = undefined;
    status.speaking = false;
    publish();
  }
}

function tick() {
  if (storageError || quitting) return;
  const now = new Date();
  const key = minuteKey(now);
  if (key === skipMinute) return;
  const due = dueReminders(data.settings, data.fired, now);
  if (!due.length) return;
  try {
    const fired = { ...data.fired };
    for (const r of due) fired[r.id] = key;
    persist({ ...data, fired });
    if (!playing) announce({ ...data.settings }).catch(() => {});
  } catch (error) { status.error = error.message; publish(); }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) show(); });
  app.whenReady().then(() => {
    file = path.join(app.getPath('userData'), 'reminders.json');
    try { data = readStore(file); }
    catch (error) {
      storageError = error.message;
      status.error = storageError;
      data = { settings: structuredClone(DEFAULTS), fired: {} };
      dialog.showErrorBox('Your reminders could not be loaded', storageError);
    }
    window = new BrowserWindow({
      width: 900, height: 600, minWidth: 800, minHeight: 480,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#f5f5f5',
      title: 'Uniform Check', show: false, autoHideMenuBar: true,
      ...(process.platform === 'darwin' && { titleBarStyle: 'hiddenInset', fullscreenable: false, trafficLightPosition: { x: 16, y: 15 } }),
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
        nodeIntegration: false, sandbox: true, backgroundThrottling: false }
    });
    // no viewMenu outside dev: Reload would discard unsaved edits
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
      { role: 'fileMenu' }, { role: 'editMenu' }, ...(devUrl ? [{ role: 'viewMenu' }] : []), { role: 'windowMenu' }
    ]));
    protocol.handle('app', (request) => {
      const url = new URL(request.url);
      const root = path.dirname(entry);
      const target = path.resolve(root, `.${decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)}`);
      if (url.host !== 'uniform' || !target.startsWith(root + path.sep)) return new Response('Forbidden', { status: 403 });
      return net.fetch(pathToFileURL(target).href);
    });
    const trustedUrl = devUrl || 'app://uniform/';
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event, url) => { if (url !== trustedUrl) event.preventDefault(); });
    window.webContents.session.setPermissionRequestHandler((_, __, callback) => callback(false));
    window.once('ready-to-show', () => { if (!process.argv.includes('--background')) show(); });
    window.on('close', (event) => { if (!quitting) { event.preventDefault(); window.hide(); } });
    const icon = nativeImage.createFromPath(path.join(__dirname, 'tray.png'));
    icon.setTemplateImage(process.platform === 'darwin');
    tray = new Tray(icon);
    tray.setToolTip('Uniform Check');
    tray.on('click', show);
    menu();
    function handle(channel, fn) {
      ipcMain.handle(channel, async (event, ...args) => {
        if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame ||
            event.senderFrame.url !== trustedUrl && event.senderFrame.url !== `${trustedUrl}/`) {
          throw new Error('Untrusted request.');
        }
        return fn(...args);
      });
    }
    handle('settings:get', () => ({ settings: data.settings, status, packaged: app.isPackaged }));
    handle('voices:list', () => getVoices());
    handle('settings:save', (input) => {
      const settings = validateSettings(input);
      const fired = Object.fromEntries(Object.entries(data.fired).filter(([id]) => settings.reminders.some((r) => r.id === id)));
      if (app.isPackaged && settings.launchAtLogin !== data.settings.launchAtLogin) {
        app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin, args: ['--background'] });
        if (app.getLoginItemSettings().openAtLogin !== settings.launchAtLogin) {
          throw new Error('Could not change startup settings. Check your system’s Login Items permissions, then try again.');
        }
      }
      persist({ settings, fired });
      menu();
      return settings;
    });
    handle('announcement:test', async (input) => { await announce(validateSettings(input)); return status; });
    handle('announcement:stop', () => stop());
    window.loadURL(trustedUrl);
    powerMonitor.on('resume', () => { skipMinute = minuteKey(new Date()); });
    timer = setInterval(tick, 1000);
  }).catch((error) => { dialog.showErrorBox('Uniform Check could not start', error.message); app.exit(1); });
}

app.on('activate', () => { if (window) show(); });
app.on('window-all-closed', () => {});
app.on('before-quit', (event) => {
  quitting = true;
  clearInterval(timer);
  if (playing) { event.preventDefault(); playing.catch(() => {}).finally(() => app.quit()); }
});
