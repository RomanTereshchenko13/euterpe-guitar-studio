/* Ambient types for the type check (tsconfig.json). Dev-only: nothing here reaches the
   built app, and build.js does not read this folder.

   What lives here: browser APIs that lib.dom does not know yet, the test hook the
   jsdom harness reads, and the parts of the vendored libraries that our code calls
   (src/js/vendor/ is excluded from the check, so it is declared here instead). */

/* ---- browser APIs missing from lib.dom ---- */

/** Safari's Audio Session API (iOS 17+): decides whether audio follows the mute switch. */
interface AudioSession {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
}
interface Navigator {
  readonly audioSession?: AudioSession;
}

/** Chromium's install prompt (not in lib.dom): the PWA offers its own Install button. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}
interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent;
}

interface Window {
  /** Old Safari prefix for AudioContext. */
  webkitAudioContext?: typeof AudioContext;
  webkitOfflineAudioContext?: typeof OfflineAudioContext;
  /** Set by the test harness before load; builds window.__GS_TEST__ (src/js/ui/15-8-init.js). */
  __GS_ALLOW_TEST__?: boolean;
  /** Test-only introspection hook. Never present in production. */
  __GS_TEST__?: Record<string, unknown>;
}

/* ---- vendored pitchy 4.1.0 (src/js/vendor/00-vendor-pitchy.js) ---- */

declare class PitchDetector {
  static forFloat32Array(inputLength: number): PitchDetector;
  /** Readings quieter than this RMS level count as silence. */
  minVolumeAbsolute: number;
  /** Readings quieter than this level in dB count as silence. */
  minVolumeDecibels: number;
  /** [pitch in Hz, clarity 0..1]. */
  findPitch(input: ArrayLike<number>, sampleRate: number): [number, number];
}

/* ---- one widening of lib.es5 ----
   The app fills its strings with t('key').replace('{n}', count). String.prototype.replace
   turns a non-function replacement into a string (ES spec: ToString), so a number there
   is well defined; lib.es5 only declares string. */
interface String {
  replace(searchValue: string | RegExp, replaceValue: string | number): string;
}
