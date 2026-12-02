'use strict';
// flowclip start screen. No dependencies.
// Drawn with the 3/4-height block so each row stays separate in terminals
// where a full block would touch the line above.
const ROWS = [
  '▆▆▆▆▆▆▆ ▆▆       ▆▆▆▆▆▆  ▆▆     ▆▆  ▆▆▆▆▆▆ ▆▆      ▆▆ ▆▆▆▆▆▆',
  '▆▆      ▆▆      ▆▆    ▆▆ ▆▆     ▆▆ ▆▆      ▆▆      ▆▆ ▆▆   ▆▆',
  '▆▆▆▆▆   ▆▆      ▆▆    ▆▆ ▆▆  ▆  ▆▆ ▆▆      ▆▆      ▆▆ ▆▆▆▆▆▆',
  '▆▆      ▆▆      ▆▆    ▆▆ ▆▆ ▆▆▆ ▆▆ ▆▆      ▆▆      ▆▆ ▆▆',
  '▆▆      ▆▆▆▆▆▆▆  ▆▆▆▆▆▆   ▆▆▆ ▆▆▆   ▆▆▆▆▆▆ ▆▆▆▆▆▆▆ ▆▆ ▆▆',
];
const WIDTH = Math.max(...ROWS.map((r) => r.length));

function homeScreen({ columns = process.stdout.columns || 80, color, version } = {}) {
  const useColor = color ?? (Boolean(process.stdout.isTTY) && !('NO_COLOR' in process.env));
  const paint = (code, s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
  const banner = (columns >= WIDTH + 2 ? ROWS : ['flowclip']).map((l) => paint('38;2;217;119;87', l));
  return [
    '',
    ...banner.map((l) => ' ' + l),
    '',
    ' ' + paint('2', (version ? `v${version}  ` : '') + 'turn what you learned into a flowclip gif/mp4. Linkedin Instagram friendly!!'),
    '',
  ].join('\n');
}

module.exports = { homeScreen };

if (require.main === module) console.log(homeScreen());
