// Electron main process: runs the BeatVote server as a child process, serves the web UI through an
// Express proxy and opens the host page in the system browser. BeatVote then lives in the tray (menu bar
// on macOS), whose menu controls the music, reopens the host page or quits.
//
// The host page is not shown in an Electron window on purpose: Spotify's Web Playback SDK needs
// Widevine DRM, which stock Electron does not ship. Chrome, Firefox and Edge do.
import { app, BrowserWindow, dialog, Menu, nativeImage, Notification, powerSaveBlocker, shell, Tray } from 'electron';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { execFile, spawn } from 'node:child_process';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const isDev = !app.isPackaged;

// Dev: project root one level above desktop/. Packaged: process.resourcesPath.
const root = isDev ? join(__dirname, '..') : process.resourcesPath;

const SERVER_PORT = 3100;
const PROXY_PORT = 4173;
// Spotify only accepts http redirect URIs on 127.0.0.1, so the host must use exactly this address.
const HOST_URL = `http://127.0.0.1:${PROXY_PORT}/`;

let statusWindow = null;
let serverProc = null;
let httpServer = null;
let sleepBlocker = null;
let tray = null;

function startServer() {
  const env = {
    ...process.env,
    PORT: String(SERVER_PORT),
    ELECTRON_RUN_AS_NODE: '1',
    DJ_DATA_FILE: join(app.getPath('userData'), 'sessions.json'),
  };

  // Dev runs the TypeScript source via tsx. The packaged app runs the self-contained esbuild
  // bundle (resources/server.mjs), which needs neither tsx nor node_modules at runtime.
  const serverArgs = isDev
    ? ['--import', 'tsx/esm', join(root, 'server', 'src', 'index.ts')]
    : [join(process.resourcesPath, 'server.mjs')];
  serverProc = spawn(process.execPath, serverArgs, { env, stdio: ['ignore', 'pipe', 'pipe'] });

  serverProc.stdout?.on('data', (d) => console.log('[server]', d.toString().trimEnd()));
  serverProc.stderr?.on('data', (d) => console.error('[server]', d.toString().trimEnd()));
  serverProc.on('exit', (code) => console.log('[server] exited with code', code));
}

function stopServer() {
  clearInterval(remoteTimer);
  remoteTimer = null;
  if (sleepBlocker !== null) powerSaveBlocker.stop(sleepBlocker);
  sleepBlocker = null;
  if (serverProc && !serverProc.killed) serverProc.kill();
  serverProc = null;
  httpServer?.close();
  httpServer = null;
}

async function waitForServer(port, timeout = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (serverProc?.exitCode != null) break;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/info`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`The BeatVote server did not start on port ${port}. Is another BeatVote or dev server running?`);
}

function startProxy() {
  const webDist = join(root, 'web', 'dist');
  const proxyApp = express();
  // WebSockets are wired up below via server.on('upgrade'); `ws: true` would subscribe a second time.
  // xfwd: the server tells the host page from guests by X-Forwarded-For (server/src/hostDevice.ts).
  const apiProxy = createProxyMiddleware({ target: `http://127.0.0.1:${SERVER_PORT}`, pathFilter: '/api', xfwd: true });

  proxyApp.use(apiProxy);
  proxyApp.use(express.static(webDist));
  // SPA fallback for /s/<code> (guests) and /callback (Spotify login). `root` matters: the AppImage
  // is mounted under /tmp/.mount_*, and sendFile rejects absolute paths with dot-directories (404).
  proxyApp.use((_req, res) => res.sendFile('index.html', { root: webDist }));

  return new Promise((resolve, reject) => {
    // 0.0.0.0 so guests on the same Wi-Fi can open the guest page via the LAN IP.
    const server = proxyApp.listen(PROXY_PORT, '0.0.0.0', () => resolve(server));
    server.on('error', reject);
    server.on('upgrade', apiProxy.upgrade);
  });
}

const openHostPage = () => void shell.openExternal(HOST_URL);

async function confirmQuit() {
  const { response } = await dialog.showMessageBox({
    type: 'question',
    buttons: ['Quit', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    message: 'Quit BeatVote?',
    detail: 'The party stops: guests can no longer reach it and the DJ picks no more songs.',
  });
  if (response === 0) app.quit();
}

// The player runs in the host page, not here: the tray reads its state from the server (/api/remote, only for
// this computer) and sends commands that the server passes on to the page.
const REMOTE_URL = `http://127.0.0.1:${SERVER_PORT}/api/remote`;
const REMOTE_POLL_MS = 2000;
let remote = { connected: false };
let remoteJson = '';
let remoteTimer = null;

async function pollRemote() {
  try {
    const res = await fetch(REMOTE_URL);
    if (res.ok) remote = await res.json();
  } catch {
    remote = { connected: false };
  }
  const json = JSON.stringify(remote);
  // Rebuilding the menu closes it where it is open, so only on a change.
  if (json === remoteJson) return;
  remoteJson = json;
  updateTrayMenu();
}

async function sendRemote(action) {
  await fetch(REMOTE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  }).catch(() => undefined);
  // The page carries out the command and reports back within a moment.
  for (const wait of [300, 1200]) setTimeout(() => void pollRemote(), wait);
}

// Windows reads & in menu labels as a keyboard shortcut marker.
const menuText = (text) => {
  const short = text.length > 60 ? `${text.slice(0, 59)}…` : text;
  return process.platform === 'win32' ? short.replaceAll('&', '&&') : short;
};

function playerItems() {
  if (!remote.connected) return [{ label: 'Open the host page to control the music', enabled: false }];
  const { running, paused, canStart, muted, track } = remote;
  return [
    ...(track ? [{ label: menuText(`♪ ${track}`), enabled: false }] : []),
    running
      ? { label: 'Stop the DJ', click: () => void sendRemote('stop') }
      : { label: 'Start the DJ', enabled: !!canStart, click: () => void sendRemote('start') },
    paused
      ? { label: 'Resume', click: () => void sendRemote('resume') }
      : { label: 'Pause', enabled: !!running, click: () => void sendRemote('pause') },
    { label: 'Mute', type: 'checkbox', checked: !!muted, click: () => void sendRemote(muted ? 'unmute' : 'mute') },
  ];
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'BeatVote is running', enabled: false },
      ...playerItems(),
      { type: 'separator' },
      { label: 'Open host page', click: openHostPage },
      { type: 'separator' },
      { label: 'This computer stays awake.', enabled: false },
      { label: 'On a laptop, keep the lid open.', enabled: false },
      { type: 'separator' },
      { label: 'Quit BeatVote', click: () => void confirmQuit() },
    ]),
  );
}

function createTray() {
  const mac = process.platform === 'darwin';
  // tray.png / trayTemplate.png, with @2x for sharp displays. macOS tints the template for light and dark menu bars.
  tray = new Tray(nativeImage.createFromPath(join(__dirname, 'tray', mac ? 'trayTemplate.png' : 'tray.png')));
  tray.setToolTip('BeatVote – party running');
  updateTrayMenu();
  remoteTimer = setInterval(() => void pollRemote(), REMOTE_POLL_MS);
  // On Windows the menu opens on a right click; a left click opens the host page.
  if (process.platform === 'win32') tray.on('click', openHostPage);
}

// Linux shows tray icons only where a StatusNotifier host runs (KDE, Deepin, Xfce …; GNOME only with an
// extension). Without one the icon is invisible, so BeatVote falls back to the status window.
function linuxHasTray() {
  const args = ['--session', '--print-reply', '--dest=org.freedesktop.DBus', '/org/freedesktop/DBus'];
  args.push('org.freedesktop.DBus.NameHasOwner', 'string:org.kde.StatusNotifierWatcher');
  return new Promise((resolve) => {
    execFile('dbus-send', args, { timeout: 2000 }, (err, stdout) => resolve(!err && stdout.includes('boolean true')));
  });
}

function showStatusWindow({ minimized = false } = {}) {
  if (statusWindow) {
    statusWindow.show();
    statusWindow.focus();
    return;
  }
  statusWindow = new BrowserWindow({
    width: 460,
    height: 300,
    useContentSize: true,
    resizable: false,
    show: false,
    title: 'BeatVote',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  // Links in the status page open in the system browser.
  statusWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });
  // Fonts and scaling differ between systems: size the window to its content instead of scrolling.
  statusWindow.webContents.once('did-finish-load', async () => {
    const height = await statusWindow.webContents.executeJavaScript('document.documentElement.scrollHeight');
    statusWindow.setContentSize(460, Math.ceil(height));
    if (minimized) {
      statusWindow.showInactive();
      statusWindow.minimize();
    } else {
      statusWindow.show();
    }
  });
  void statusWindow.loadFile(join(__dirname, 'status.html'), { query: { host: HOST_URL } });
  statusWindow.on('closed', () => {
    statusWindow = null;
  });
}

let withoutTray = false;

async function start() {
  try {
    startServer();
    await waitForServer(SERVER_PORT);
    httpServer = await startProxy();
  } catch (e) {
    const busy = e?.code === 'EADDRINUSE';
    dialog.showErrorBox(
      'BeatVote could not start',
      busy ? `Port ${PROXY_PORT} is already in use. Is BeatVote already running?` : String(e?.message ?? e),
    );
    stopServer();
    app.quit();
    return;
  }
  // The party runs on this computer: idle sleep would stop the server and the music. The display may
  // still turn off. Closing a laptop lid sleeps anyway; the tray menu says so.
  sleepBlocker = powerSaveBlocker.start('prevent-app-suspension');
  withoutTray = process.platform === 'linux' && !(await linuxHasTray());
  if (withoutTray) {
    showStatusWindow({ minimized: true });
  } else {
    createTray();
    if (Notification.isSupported()) {
      const where = process.platform === 'darwin' ? 'menu bar' : 'tray';
      new Notification({
        title: 'BeatVote is running',
        body: `The host page opens in your browser. To open it again or quit, use the BeatVote icon in the ${where}.`,
      }).show();
    }
  }
  openHostPage();
}

// A second launch would fail on the busy ports; reopen the host page in the running app instead.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (withoutTray) showStatusWindow();
    openHostPage();
  });
  app.whenReady().then(start);
}

// macOS: a click on the Dock icon opens the host page (the Dock stays as a way in when the menu bar is full).
app.on('activate', () => {
  if (httpServer) openHostPage();
});

// Only the fallback status window exists as a window; closing it quits BeatVote and stops the party.
app.on('window-all-closed', () => app.quit());
app.on('before-quit', stopServer);
