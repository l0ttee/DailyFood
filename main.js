const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// --- Database setup using sql.js (pure JS SQLite) ---
let db;
let SQL;
const dbPath = path.join(app.getPath('userData'), 'dailyfood.db');

async function initDB() {
  const initSqlJs = require('sql.js');
  SQL = await initSqlJs();

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS maaltider (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      navn TEXT NOT NULL,
      beskrivelse TEXT,
      tidspunkt TEXT NOT NULL,
      dato TEXT NOT NULL
    )
  `);

  saveDB();
}

function saveDB() {
  const data = db.export();
  fs.writeFileSync(dbPath, Buffer.from(data));
}

// --- IPC handlers ---
ipcMain.handle('legg-til-maaltid', (_, { navn, beskrivelse, tidspunkt, dato }) => {
  db.run(
    'INSERT INTO maaltider (navn, beskrivelse, tidspunkt, dato) VALUES (?, ?, ?, ?)',
    [navn, beskrivelse || '', tidspunkt, dato]
  );
  saveDB();
  return { ok: true };
});

ipcMain.handle('hent-maaltider', (_, { fra, til }) => {
  const stmt = db.prepare(
    'SELECT * FROM maaltider WHERE dato >= ? AND dato <= ? ORDER BY dato ASC, tidspunkt ASC'
  );
  stmt.bind([fra, til]);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
});

ipcMain.handle('slett-maaltid', (_, id) => {
  db.run('DELETE FROM maaltider WHERE id = ?', [id]);
  saveDB();
  return { ok: true };
});

ipcMain.handle('hent-alle-datoer', () => {
  const stmt = db.prepare('SELECT DISTINCT dato FROM maaltider ORDER BY dato ASC');
  const datoer = [];
  while (stmt.step()) datoer.push(stmt.getAsObject().dato);
  stmt.free();
  return datoer;
});

// --- Window ---
function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0f0f0f',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile('index.html');
}

app.whenReady().then(async () => {
  await initDB();
  createWindow();

  // Auto-start with macOS login
  app.setLoginItemSettings({ openAtLogin: true });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});