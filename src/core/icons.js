export const paths = {
  macos: 'M6 4h12q2 0 2 2v10H4V6q0-2 2-2ZM4 16l-2 3q0 1 1 1h18q1 0 1-1l-2-3M10 16v1h4v-1',
  linux: 'M6.5 18C4 15 7 12 7 9V7a5 5 0 0 1 10 0v2c0 3 3 6 .5 9M9 7h.15M15 7h.15M10 9l2 1 2-1M8 13q-2 6 4 6t4-6M7 17l-4 3 6 1 1-2M17 17l4 3-6 1-1-2',
  android: 'M3 17q0-10 9-10t9 10ZM8 8 5 3M16 8l3-5M8 13h.1M16 13h.1M6 20h12',
  ios:'M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3ZM10 5h4M10 19h4',
  sliders: 'M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z',
  compare: 'M3 4h7v16H3zM14 4h7v16h-7z',
  upload: 'M4 16v4h16v-4M12 16V4M6 10l6-6 6 6',
  out: 'M6 18 18 6M7 6h11v11',
  box: 'M12 2 2.8 7v10L12 22l9.2-5V7L12 2Zm0 10L2.8 7M12 12l9.2-5M12 12v10M7.4 4.5l9.2 5',
  copy: 'M9 9h12v12H9zM15 5V3H3v12h2',
  reset: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  check: 'm5 12 4 4L19 6',
  tag: 'M3 3h9l9 9-9 9-9-9zM8 8h.1',
  dl: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  right: 'm9 6 6 6-6 6',
  palette:
    'M12 2a10 10 0 0 0 0 20c2.4 0 2.7-2 2-3.1-1.6-2 .2-4 2-4h2a4 4 0 0 0 4-4C22 6 17 2 12 2ZM7 11h.2M10 7h.2M15 7h.2M18 11h.2',
  eye: 'M2 12Q12 -4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  code: 'm7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5M18.5 18.5 20 20M4 20l1.5-1.5M18.5 5.5 20 4',
  moon: 'M20 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 11 12Z',
  expand: 'M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5',
  shrink: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  book: 'M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  link: 'M9 15l6-6m-5 9-2 2a4.25 4.25 0 1 1-6-6l4-4a4.3 4.3 0 0 1 6 0m2-4 2-2a4.25 4.25 0 1 1 6 6l-4 4a4.3 4.3 0 0 1-6 0',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 1.7M12 17h.1',
  close: 'M5 5l14 14m0-14L5 19',
  win: 'M1 1h10v10H1zM13 1h10v10H13zM1 13h10v10H1zM13 13h10v10H13z',
  git: 'M5 8.82v6.36a3.5 3.5 0 1 0 2 0V15c0-2 2-2.5 5.7-2.5 4 0 6.3-1.11 6.3-4a3.5 3.5 0 1 0-2-.2c0 1.65-1.7 2.2-4.3 2.2-2.55 0-4.3.15-5.7.88V8.82a3.5 3.5 0 1 0-2 0ZM6 4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3Zm12-.3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3ZM6 17a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3Z',
}
export function icon(k, s = 18) {
  return (
    '<svg aria-hidden="true" width="' +
    s +
    '" height="' +
    s +
    '" viewBox="0 0 24 24" ' +
    (['win', 'git'].includes(k)
      ? 'fill="currentColor"'
      : 'fill="none" stroke="currentColor" stroke-width="' +
        (k === 'check' ? 3 : 1.85) +
        '" stroke-linejoin="round" stroke-linecap="round"') +
    '><path d="' +
    paths[k] +
    '"/></svg>'
  )
}
