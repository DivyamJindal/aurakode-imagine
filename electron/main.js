const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let backendProcess;

const isDev = process.env.NODE_ENV === 'development';

// Get backend path based on environment
function getBackendPath() {
  if (isDev) {
    return path.join(__dirname, '..', 'backend');
  } else {
    // In production, backend is in resources folder
    return path.join(process.resourcesPath, 'backend');
  }
}

// Start the backend server
function startBackend() {
  const backendPath = getBackendPath();
  
  console.log('Backend path:', backendPath);
  
  // Use node from system (or bundled)
  backendProcess = spawn('node', ['index.js'], {
    cwd: backendPath,
    env: { ...process.env, PORT: '4000' },
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: true
  });

  backendProcess.stdout.on('data', (data) => {
    console.log(`[Backend] ${data.toString().trim()}`);
  });

  backendProcess.stderr.on('data', (data) => {
    console.error(`[Backend Error] ${data.toString().trim()}`);
  });

  backendProcess.on('error', (err) => {
    console.error('Failed to start backend:', err);
  });

  backendProcess.on('close', (code) => {
    console.log(`Backend exited with code ${code}`);
  });

  // Wait for backend to be ready
  return new Promise((resolve) => {
    let attempts = 0;
    const maxAttempts = 30;
    
    const checkBackend = setInterval(async () => {
      attempts++;
      try {
        const response = await fetch('http://localhost:4000/');
        if (response.ok) {
          clearInterval(checkBackend);
          console.log('✓ Backend is ready!');
          resolve();
        }
      } catch (e) {
        if (attempts >= maxAttempts) {
          clearInterval(checkBackend);
          console.log('Backend taking long, proceeding anyway...');
          resolve();
        }
      }
    }, 500);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 20, y: 20 },
    vibrancy: 'under-window',
    visualEffectState: 'active',
    backgroundColor: '#00000000',
    transparent: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    // Open DevTools in dev mode
    // mainWindow.webContents.openDevTools();
  } else {
    // In production, load from dist folder
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  console.log('\n🚀 Starting Aurakode Imagine...\n');
  
  // Start backend first
  await startBackend();
  
  // Then create window
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Kill backend when app closes
  if (backendProcess) {
    backendProcess.kill('SIGTERM');
  }
  
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (backendProcess) {
    backendProcess.kill('SIGTERM');
  }
});

// Handle app quit
app.on('will-quit', () => {
  if (backendProcess) {
    backendProcess.kill('SIGKILL');
  }
});
