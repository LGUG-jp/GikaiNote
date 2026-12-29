// All graphics and type fallbacks are local. Paths use a common 24-unit grid.
const PATH = {
  menu: 'M3 6h18M3 12h18M3 18h18',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6 6 18',
  down: 'M6 9l6 6 6-6',
  back: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.7 2.5Q12 12.4 12 14M12 17v.2',
  bell: 'M5 10a7 7 0 0 1 14 0v4l1.5 2.6q.7 1.4-1.1 1.4H4.6q-1.8 0-1.1-1.4L5 14zM10 21q2 2 4 0M12 2v1',
  home: 'M3 10 11 3q1-.9 2 0l8 7v9q0 2-2 2h-4v-7H9v7H5q-2 0-2-2z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  inbox:
    'M3 14V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8m-18 0v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4h-5l-2 3h-4l-2-3H3M12 7v6M9 10l3 3 3-3',
  folder: 'M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9q0 2-2 2H5q-2 0-2-2M3 10h18',
  list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  group: 'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20v-1q0-5 8-5t8 5v1zM17 4q5 3 0 6M20 15q3 1 2 5',
  person: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-5 8-5t8 5v2z',
  chat: 'M15 15H8l-5 4V5a2 2 0 0 1 2-2h12q2 0 2 2v5M8 7h7M8 11h4M21 14v7l-3-2h-6q-2 0-2-1M17 13h2q2 0 2 1',
  calendar:
    'M3 19V7q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2zM7 3v4M17 3v4M3 10h18M7 14h.5M12 14h.5M17 14h.5M7 17.5h.5M12 17.5h.5',
  review:
    'M8 5H6q-2 0-2 2v13q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-2M10 3h4a2 2 0 0 1 0 4h-4a2 2 0 0 1 0-4M8.5 14l2.5 2.5 5-5',
  swap: 'M4 7h15l-4-4M20 17H5l4 4M19 7l-4 4M5 17l4-4',
  mark: 'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z',
  cloud: 'M6 19a5 5 0 0 1-.5-10 6.8 6.8 0 0 1 13 1 4.5 4.5 0 0 1-.5 9z',
  setting: 'M4 6h5m4 0h7M4 12h9m4 0h3M4 18h2m4 0h10M9 4v4h4V4zM13 10v4h4v-4zM6 16v4h4v-4z',
  filter: 'M3 5h18M6 12h12M10 19h4',
  tune: 'M4 7h6m4 0h6M4 17h10m4 0h2M14 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  sort: 'M3 6h14M3 12h10M3 18h6M18 10v10m-3-3 3 3 3-3',
  done: 'M5 12l4.5 4.5L19 7',
  check: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7.5 12l3 3 6-6',
  time: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2.5',
  alert:
    'M12 8v5m0 3.5v.2M12 3c.7 0 1 .3 1.5 1.2l8.2 14.2a1.5 1.5 0 0 1-1.4 2.2H3.7a1.5 1.5 0 0 1-1.4-2.2l8.2-14.2C11 3.3 11.3 3 12 3Z',
  edit: 'M4 15 15.7 3.3q1.4-1.4 3 0l2 2q1.4 1.4 0 3L9 20l-6 1zM14 5l5 5M4 15l5 5',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  link: 'M10 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-4 4a5 5 0 1 0 7 7l2-2',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  dot: 'M12 12h.01',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  office: 'M3 20h18M5 17V9m5 8V9m4 8V9m5 8V9M2 7h20L12 2z',
  history: 'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v5l4 2',
  expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M20 15v5h-5',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  school: 'M2 9 12 3l10 6-10 6zM6 12v5q6 5 12 0v-5M22 9v8',
  road: 'M7 3 2 21M17 3l5 18M12 4v3M12 10v4M12 18v3',
  tree: 'M12 2 5 11h3l-5 7h18l-5-7h3zM12 18v4',
  building: 'M4 21V3h11v18M15 9h5v12M2 21h20M8 7h3M8 11h3M8 15h3M9 19v2',
  ball: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 2v20M2 12h20M5 5q7 7 0 14m14 0q-7-7 0-14',
  bus: 'M5 17V6q0-3 7-3t7 3v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2M5 7h14M5 13h14M8 16h.5m7 0h.5M7 19v2M17 19v2',
  flag: 'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  file: 'M5 3h10l5 5v13H5zM14 3v6h6M9 13h7M9 17h5',
  heart: 'M12 21 3.7 12.3C-2 6.5 7 .4 12 6.5 17 .4 26 6.5 20.3 12.3Z',
  notes: 'M4 4h16v12l-5 5H4zM15 21v-5h5M8 9h8M8 13h3',
  rewind: 'M3 11a9 9 0 1 1 2 7M3 4v7h6',
};
function icon(k, n = 20, fill = false) {
  return `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${k === 'more' ? 3.7 : 1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${PATH[k] || PATH.file}"/></svg>`;
}
const logo = `<svg viewBox="0 0 40 40" width="39" height="39" aria-hidden="true"><path fill="#2254ba" d="M3 12 19 3q1-.6 2 0l16 9q2 1-.1 2H3q-2-1 0-2"/><circle cx="20" cy="9" r="1.9" fill="#f4f7fd"/><path fill="#2254ba" d="M6 17h5v11l-5-1zm11 0h5v14l-5-2z"/><path fill="#5a89e3" d="M28 17h5v10l-5 2z"/><path fill="#2254ba" d="M3 28q9 0 17 5v5Q10 33 3 33Z"/><path fill="#0a928c" d="M20 33q8-5 17-5v5q-7 0-17 5Z"/></svg>`;
// Four tonal illustrations identify the task behind each count.
const arts = [
  `<path d="M8 26Q7 20 13 19l18-2q5 0 9 5l4 3 28-3q6-1 7 6l3 28-69 6z" fill="#6492e7"/><g transform="rotate(7 53 36)"><rect x="27" y="9" width="43" height="48" rx="5" fill="#a3c0ff"/><rect x="32" y="13" width="43" height="47" rx="5" fill="#f9fcff"/><path stroke="#adc8ff" stroke-width="3.4" stroke-linecap="round" d="M40 21h20M40 28h28"/></g><path fill="#3266ce" d="M16 39q1-6 7-6h58q5 0 4 5l-7 24q-1 4-6 4H20q-7 0-7-6Z"/><path fill="#628cf0" d="M17 38q1-5 6-5h55q4 0 4 3L33 56q-14 5-19 3Z"/><path d="M27 46h15" stroke="#dce9ff" stroke-width="4" stroke-linecap="round"/>`,
  `<g transform="rotate(-8 43 41)"><rect x="12" y="14" width="60" height="50" rx="9" fill="#ef9e98"/><rect x="15" y="12" width="59" height="50" rx="8" fill="#fffaf8"/><path fill="#e5645d" d="M15 21q0-9 9-9h41q9 0 9 9v6H15Z"/><path stroke="#a43d3c" stroke-width="5" stroke-linecap="round" d="M30 8v10M59 8v10"/><path stroke="#f4b0a8" stroke-width="5" stroke-dasharray="7 5" d="M24 36h38M24 46h38M24 55h26"/></g><circle cx="69" cy="52" r="16" fill="#cd3e3f"/><path stroke="#fff" stroke-width="4" stroke-linecap="round" d="M69 43v10m0 6v.2"/>`,
  `<path d="M20 61q-2 7 5 7l6-7M67 61q3 7-5 7l-6-7" fill="#a66313"/><path fill="#edac41" d="M10 28C0 15 21 0 30 10ZM58 9C70-1 88 18 77 27Z"/><circle cx="44" cy="39" r="29" fill="#de8b1e"/><circle cx="44" cy="37" r="29" fill="#f4b851"/><circle cx="44" cy="37" r="23" fill="#fffdf2"/><path d="M44 21v16l11 6" fill="none" stroke="#995517" stroke-linecap="round" stroke-width="4.5"/><circle cx="44" cy="37" r="3.5" fill="#bc6811"/><path d="M28 37h1m15 16v1m15-17h1" stroke="#f4b851" stroke-width="3" stroke-linecap="round"/>`,
  `<path d="M42 24h28q14 0 14 14v9q0 8-7 12l1 9-13-7H42q-14 0-14-14v-9q0-14 14-14Z" fill="#9080d8"/><path d="M21 9h29q15 0 15 15v9q0 14-15 14H30L15 57l2-12Q6 42 6 32v-8Q6 9 21 9Z" fill="#6651ba"/><path d="M21 9h29q15 0 15 15v2Q26 25 9 40q-3-3-3-11v-5Q6 9 21 9Z" fill="#8069d3"/><path stroke="#fff" stroke-width="5.5" stroke-linecap="round" d="M23 28h.1m12 0h.1m12 0h.1"/><path d="M71 6v6m11 4-5 3" stroke="#8870cb" stroke-width="3" stroke-linecap="round"/>`,
];
const art = (i) =>
  `<svg class="art" viewBox="0 0 92 76" aria-hidden="true"><ellipse cx="47" cy="66" rx="37" ry="4" opacity=".10" fill="currentColor"/>${arts[i]}</svg>`;
const town = `<svg viewBox="0 0 220 114" width="100%" aria-hidden="true" class="town"><circle cx="152" cy="29" r="14" fill="#ffdd91"/><path fill="#dfe9fa" d="M3 96Q49 11 111 68Q164 27 217 95Z"/><path fill="#d5e2f7" d="M0 97V70h18V59h18v38m137 1V56h20v16h15v26"/><path fill="#fff" d="M17 38a7 7 0 0 1 8-7q7-18 21-4 10-1 11 11M164 46q0-6 7-6 6-12 17-2 9-2 9 8Z"/><path fill="#bfd3f5" d="M45 54h126v45H45z"/><path fill="#94b4ea" d="M42 52h134v5H42z"/><path stroke="#7298d3" d="M107 42V12" stroke-width="2"/><path fill="#6492e2" d="M108 12q8 4 19 0v12q-11 4-19 0Z"/><path fill="#fafdff" d="M75 50h64v49H75z"/><path fill="#80a4df" d="M67 50 107 30l40 20v4H67z"/><circle cx="107" cy="44" r="5.5" fill="white"/><path stroke="#5f8fd4" d="M107 40v4l3 1" fill="none"/><path stroke="#88acdf" stroke-dasharray="7 5" stroke-width="9" d="M50 68h22m70 0h25M50 83h22m70 0h25"/><path stroke="#b8cef2" stroke-width="5" d="M81 57v38m10-38v38m32-38v38m10-38v38"/><path fill="#658dcc" d="M98 98V82q0-9 9-9t9 9v16Z"/><path fill="#91b4ed" d="M69 94h76v4H69z"/><path fill="#bed5f2" d="M64 98h86v3H64z"/><g fill="#90cebe"><ellipse cx="40" cy="74" rx="11" ry="21"/><ellipse cx="171" cy="73" rx="12" ry="21"/><ellipse cx="189" cy="83" rx="10" ry="14"/></g><path stroke="#568d8c" stroke-width="2" d="M40 102V75m131 27V73m18 29V85"/><path fill="#baded1" d="M0 102q6-20 21-10 10-18 31 2 11-1 13 8m84 0q3-11 15-8 16-11 29-1 16-14 27 9Z"/><path stroke="#bdd0ea" stroke-width="2" d="M0 102h220"/></svg>`;
