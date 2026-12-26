/* ===== The icon set (v3): one stroke style, drawn in currentColor, sized by font-size.
   Replaces the emoji and text glyphs that rendered differently on every device. Each is
   decorative (aria-hidden); the control that carries it keeps its own label. ===== */
const ICON_PATHS: Record<string, string> = {
  /* Settings: a cog, so it never reads as a drill's Setup (sliders) */
  gear:   '<path d="M19.32 9.97L21.89 10.49L21.89 13.51L19.32 14.03L18.61 15.75L20.06 17.93L17.93 20.06L15.75 18.61L14.03 19.32L13.51 21.89L10.49 21.89L9.97 19.32L8.25 18.61L6.07 20.06L3.94 17.93L5.39 15.75L4.68 14.03L2.11 13.51L2.11 10.49L4.68 9.97L5.39 8.25L3.94 6.07L6.07 3.94L8.25 5.39L9.97 4.68L10.49 2.11L13.51 2.11L14.03 4.68L15.75 5.39L17.93 3.94L20.06 6.07L18.61 8.25z"/><circle cx="12" cy="12" r="3"/>',
  /* Echo the phrase: call and response, two turning arrows */
  echo:   '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  /* Subdivision & timing: a metronome */
  metronome:'<path d="M10 3h4l4 18H6z"/><path d="M12 16l5-9"/><path d="M8.5 16h7"/>',
  mic:    '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',
  tuner:  '<path d="M9 2v8a3 3 0 0 0 6 0V2M12 13v9M9 22h6"/>',
  sliders:'<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  close:  '<path d="M6 6l12 12M18 6L6 18"/>',
  chev:   '<path d="M6 9l6 6 6-6"/>',
  play:   '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',
  today:  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  chords: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M6 8h12M6 14h12M10 2v20M14 2v20"/>',
  scales: '<path d="M3 18c3 0 3-4 6-4s3 4 6 4 3-8 6-8"/><circle cx="9" cy="14" r="1.2"/><circle cx="15" cy="18" r="1.2"/><circle cx="21" cy="10" r="1.2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  flame:  '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-2-1-4-2-6-2 3-4 6-4 11 0 5 3 8 7 8z"/>',
  check:  '<path d="M5 12.5l4.5 4.5L19 7"/>',
  clock:  '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ear:    '<path d="M6 9a6 6 0 1 1 12 0c0 3-2 4-3 5.5S14 18 12 19.5 8 20 8 18"/><path d="M10 9a2 2 0 1 1 4 0"/>',
  grid:   '<path d="M5 3v18M10 3v18M15 3v18M20 3v18M3 8h18M3 14h18"/>',
  rhythm: '<path d="M4 18V8M9 18V4M14 18v-7M19 18V9"/>',
  note:   '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>'
};
export function ico(name: string, cls?: string): string {
  return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICON_PATHS[name] || '') + '</svg>';
}
