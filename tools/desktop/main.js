// Programma per Windows (Electron): apre l'app compilata in una finestra, con i dati salvati nel profilo dell'utente.
const { app, BrowserWindow, protocol, net, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WWW = path.join(__dirname, 'www');
// schema proprio «app://»: permette fetch dei dati e localStorage, cosa che da file:// il browser blocca
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    const f = path.normalize(path.join(WWW, p === '/' ? 'index.html' : p));
    if (!f.startsWith(WWW)) return new Response('no', { status: 403 });
    return net.fetch(pathToFileURL(f).toString());
  });
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Software Dieta',
    autoHideMenuBar: true,
    backgroundColor: '#f6f4ee',
  });
  win.loadURL('app://dieta/');
  // i link esterni si aprono nel browser, non dentro il programma
  win.webContents.setWindowOpenHandler(({ url }) => {
    require('electron').shell.openExternal(url);
    return { action: 'deny' };
  });
});
app.on('window-all-closed', () => app.quit());
