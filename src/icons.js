const paths = {
  d4: '<path d="M12 2.5 22 20.5H2L12 2.5Zm0 0v13m-10 5 10-5 10 5"/>',
  d6: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5m-9 5v10"/>',
  d8: '<path d="m12 2 9 10-9 10-9-10L12 2Zm0 0v20M3 12h18"/>',
  d10: '<path d="m12 2 9 8v4l-9 8-9-8v-4l9-8Zm0 0-6 10 6 10 6-10-6-10ZM3 10l3 2m12 0 3 2M3 14l3-2m12 0 3-2"/>',
  d12: '<path d="m8 2 8 0 6 6v8l-6 6H8l-6-6V8l6-6Zm4 4 6 4-2 7H8l-2-7 6-4ZM8 2l4 4 4-4m2 8 4-2m-6 9 6-1m-6 1v5m-8-5v5m0-5-6-1m4-6L2 8"/>',
  d20: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 0-5.5 12h11L12 2ZM3 7l3.5 7 5.5 8 5.5-8L21 7M3 17l3.5-3m11 0 3.5 3"/>',
  d100: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2.5 12h19M5 6.5h14M5 17.5h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  history: '<path d="M3 12a9 9 0 1 1 2.6 6.4M3 12V6m0 6h6m3-5v5l3 2"/>',
  trash: '<path d="M4 7h16m-14 0 1 13h10l1-13M9 7V4h6v3m-5 3v7m4-7v7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm9 9-9 5-9-5m18 4-9 5-9-5"/>',
  spark: '<path d="M12 2c.6 6 3.9 9.4 10 10-6.1.6-9.4 4-10 10-.6-6-3.9-9.4-10-10 6.1-.6 9.4-4 10-10Z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

export function icon(name, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
