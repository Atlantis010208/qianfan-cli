const fs = require('fs');
const path = require('path');
const os = require('os');

const CONFIG_FILE = path.join(os.homedir(), '.qianfanrc');

const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) eva/1.2.6 Chrome/128.0.6613.186 Electron/32.2.8 Safari/537.36';

function saveConfig(config) {
  const data = JSON.stringify(config, null, 2);
  fs.writeFileSync(CONFIG_FILE, data, 'utf-8');
}

function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function configExists() {
  return fs.existsSync(CONFIG_FILE);
}

module.exports = {
  CONFIG_FILE,
  DEFAULT_USER_AGENT,
  saveConfig,
  loadConfig,
  configExists,
};
