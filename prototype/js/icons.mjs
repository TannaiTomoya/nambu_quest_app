const marks = {
  next:'<path d="m9 5 7 7-7 7"/>',
  back:'<path d="m10 5-7 7 7 7M3 12h18"/>',
  out:'<path d="M9 5H4v15h15v-5M13 4h7v7M10 14 20 4"/>',
  play:'<path d="M5 4q0-2 2-1l13 8q1 1 0 2L7 21q-2 1-2-1Z" fill="currentColor"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12"/>',
  help:'<circle cx="12" cy="12" r="9.6"/><path d="M9 9a3 3 0 1 1 4 2.8q-1 .3-1 2M12 17h.01"/>',
  map:'<path d="m8 4-6 2v15l6-2.5 8 2.5 6-2.5V7l-1-.4M8 4v14m8-3v6M4 15l2-1m4-1 2-1m6 5 2-2"/><path d="M19 6.3c0 3-4.5 7-4.5 7S10 9.3 10 6.3a4.5 4.5 0 0 1 9 0Z"/><circle cx="14.5" cy="6.3" r="1.35"/>',
  book:'<path d="M12 6C9 4 4 3 1.5 4.5v15C5 18 9 19 12 21c3-2 7-3 10.5-1.5v-15C20 3 15 4 12 6v15ZM5 8l4 1M5 12l4 1m6-4 4-1m-4 5 4-1"/>',
  seal:'<rect x="3.5" y="2" width="17" height="20" rx="2.5"/><path d="M6.5 2v20M11 18h6M14 10v4m-3.5-3.2q3.5 6.4 7 0"/><circle cx="14" cy="8" r="1.5"/>',
  people:'<circle cx="12" cy="8" r="3.2"/><path d="M6.5 20v-1a5.5 5.5 0 0 1 11 0v1ZM5.5 6a2.5 2.5 0 1 0 0 5m13-5a2.5 2.5 0 1 1 0 5M1 18v-1a4 4 0 0 1 4-4m14 0a4 4 0 0 1 4 4v1"/>',
  check:'<circle cx="12" cy="12" r="10"/><path d="m7.5 12 3 3 6-7"/>',
  star:'<path d="M12 1.5 15 8l7.2 1.1-5.2 5 .9 7.1-6-3.4-6.2 3.4 1-7.1-5.1-5L9 8Z"/>',
  anchor:'<path d="M12 8v13M7 11h10M2 14l2 1 2-1m-2 1q1 4 8 6 7-2 8-6m-2-1 2 1 2-1"/><circle cx="12" cy="5" r="3"/>'
};
export const icon = name => `<svg aria-hidden="true" class="qicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${['people','map','book','seal'].includes(name)?1.35:1.8}">${marks[name]}</svg>`;
