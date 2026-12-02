// Where user files live. From a project folder: next to the code. Installed with npm: outside the
// install folder, so an upgrade or uninstall cannot delete keys, videos or fonts.
'use strict';
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const INSTALLED = ROOT.split(path.sep).includes('node_modules');
const DATA = INSTALLED ? path.join(os.homedir(), '.flowclip') : ROOT;

module.exports = {
  ROOT, INSTALLED, DATA,
  CONFIG: path.join(DATA, 'config.json'),
  STATE: path.join(DATA, 'style-choice.json'),
  OUT: INSTALLED ? path.join(process.cwd(), 'flowclip-outputs') : path.join(ROOT, 'outputs'),
  BUNDLED_FONTS: path.join(ROOT, 'assets', 'fonts'),
  USER_FONTS: INSTALLED ? path.join(DATA, 'fonts') : path.join(ROOT, 'assets', 'fonts')
};
