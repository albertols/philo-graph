// Small pieces that the landing page and the explorer share.

import { initials, type Lang, type Thinker } from "./data.ts";
import { era } from "./minigraph.tsx";

/** A portrait from Wikimedia Commons, or the initials when no free image exists. */
export function Portrait({ thinker, lang }: { thinker: Thinker; lang: Lang }) {
  return (
    <span className={`portrait era-${era(thinker.born)}`}>
      {thinker.image !== undefined ? (
        <img src={thinker.image.src} alt="" loading="lazy" />
      ) : (
        <span className="monogram">{initials(thinker.name[lang])}</span>
      )}
    </span>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M7 20 14 7l8 11M7 20h15" />
      <circle cx="14" cy="7" r="3.2" />
      <circle cx="7" cy="20" r="3.2" />
      <circle cx="22" cy="19" r="3.2" />
    </svg>
  );
}

const WAY_PATHS = {
  network: (
    <>
      <path d="M8 24 20 9l12 13M8 24h24" />
      <circle cx="20" cy="9" r="4" />
      <circle cx="8" cy="24" r="4" />
      <circle cx="32" cy="23" r="4" />
    </>
  ),
  timeline: (
    <>
      <path d="M4 20h32" />
      <path d="M10 20v-8M19 20V8M29 20v-6" />
      <circle cx="10" cy="11" r="3" />
      <circle cx="19" cy="7" r="3" />
      <circle cx="29" cy="13" r="3" />
      <path d="M6 28h10M20 28h14" />
    </>
  ),
  schools: (
    <>
      <path d="M20 7v8M20 15H9v7M20 15h11v7M20 15v7" />
      <rect x="16" y="3" width="8" height="6" rx="1.5" />
      <rect x="5" y="22" width="8" height="6" rx="1.5" />
      <rect x="16" y="22" width="8" height="6" rx="1.5" />
      <rect x="27" y="22" width="8" height="6" rx="1.5" />
    </>
  ),
  tours: (
    <>
      <path d="M7 29c0-9 9-6 9-13s11-4 11-11" strokeDasharray="3 3.5" />
      <circle cx="7" cy="29" r="3.5" />
      <circle cx="16" cy="17" r="3" />
      <path d="M27 3v9l6-3z" />
    </>
  ),
} as const;

export function WayIcon({ name }: { name: keyof typeof WAY_PATHS }) {
  return (
    <svg className="way-icon" viewBox="0 0 40 34" aria-hidden="true">
      {WAY_PATHS[name]}
    </svg>
  );
}
