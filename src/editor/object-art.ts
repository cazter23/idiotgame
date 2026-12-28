import type { CustomItemKind } from '../sim/custom-level';

const INK = '#1e2433';

/** Hand-drawn Heaven HR diorama thumbnails, one bespoke illustration per object kind. */
const OBJECT_ART: Record<CustomItemKind, string> = {
  pond: `
    <ellipse cx="32" cy="47" rx="27" ry="11" fill="#d6eef4"/>
    <path d="M6 44c3-9 12-10 17-5 5-8 17-8 22-2 5-4 11-1 13 5-4 9-47 10-52 2Z" fill="#2b9cd8"/>
    <path d="M9 46c8 5 38 5 47 0" fill="none" stroke="#8adcf2" stroke-width="2"/>
    <path d="M19 43c-2-7 2-13 8-13 5 0 8 4 8 8l5-3-1 6 3 3-7-1c-2 4-7 5-11 3" fill="#f5a623"/>
    <circle cx="29" cy="34" r="1.4" fill="${INK}" stroke="none"/>
    <path d="M13 45c0-3 3-5 6-5s6 2 6 5-3 4-6 4-6-1-6-4Z" fill="#5cb86a"/>
    <path d="M19 40v8M15 45h9" fill="none" stroke="#2f7a44" stroke-width="1.4"/>
    <path d="M44 39c4-3 8-2 9 2-4 2-7 1-9-2Z" fill="#e85d75"/>
    <path d="M11 40v-8M15 41v-9" fill="none" stroke="#3a8a4d" stroke-width="1.8"/>
  `,
  chasm: `
    <path d="M4 39c7-5 15-6 19 0v15c-8 3-15 2-19-3Z" fill="#9c7a55"/>
    <path d="M60 39c-7-5-15-6-19 0v15c8 3 15 2 19-3Z" fill="#9c7a55"/>
    <path d="M22 41c6-3 14-3 20 0l3 15H19Z" fill="#2f3444"/>
    <path d="m24 56 4-11 4 11ZM32 56l4-12 4 12Z" fill="#cbd5e1"/>
    <path d="M25 43h14" fill="none" stroke="#8f6e54" stroke-width="5"/>
    <path d="M16 35c8-2 24-2 32 0" fill="none" stroke="#c08a4e" stroke-width="4"/>
    <path d="M22 33v12M32 33v12M42 33v12" fill="none" stroke="#7a4f28" stroke-width="2"/>
    <path d="M35 35c5 4 3 9-1 12" fill="none" stroke="#7a4f28" stroke-width="2"/>
    <circle cx="31" cy="49" r="4" fill="#f2b84b"/>
    <circle cx="31" cy="49" r="1.5" fill="#fff2b8" stroke="none"/>
  `,
  lavaPit: `
    <path d="M5 40c4-9 15-11 27-11s23 2 27 11c-3 11-15 15-27 15S8 51 5 40Z" fill="#5b3a34"/>
    <path d="M10 40c5-7 13-8 22-8s17 1 22 8c-3 7-12 10-22 10S13 47 10 40Z" fill="#e8512c"/>
    <path d="M17 41c4-4 9-4 13-1 4-4 11-3 15 1-4 4-9 6-15 6-5 0-10-2-13-6Z" fill="#f59e0b"/>
    <circle cx="23" cy="39" r="3.2" fill="#ffcf4a"/>
    <circle cx="39" cy="42" r="2.4" fill="#ffcf4a"/>
    <circle cx="32" cy="35" r="2" fill="#fff0a8"/>
    <path d="M13 29c-3-4 1-8 5-6M48 27c4-3 8 0 6 4" fill="none" stroke="#f3b48f" stroke-width="2.2"/>
    <path d="m16 52 4-3M47 51l-4-3" fill="none" stroke="#2f1d1a" stroke-width="2.2"/>
  `,
  quicksand: `
    <path d="M5 43c2-10 13-15 27-15s25 5 27 15c-2 8-14 12-27 12S7 51 5 43Z" fill="#d49d43"/>
    <path d="M13 43c3-5 9-7 15-6 9-1 17 2 22 6-5 4-15 6-23 6-6 0-11-2-14-6Z" fill="#e9be6a"/>
    <path d="M20 43c5-4 16-4 23 0M26 38c5 3 11 3 16 0" fill="none" stroke="#a8762c" stroke-width="2"/>
    <path d="M30 29c-2-5 4-9 9-7" fill="none" stroke="#7a5a2e" stroke-width="2.4"/>
    <ellipse cx="35" cy="22" rx="11" ry="4.5" transform="rotate(-12 35 22)" fill="#a8762c"/>
    <path d="M28 22c2-7 11-7 13 0" fill="#c08a4e"/>
    <path d="M15 33v-5M18 34v-6" fill="none" stroke="#8d7a3a" stroke-width="1.8"/>
    <path d="M45 46c2-3 5-4 8-2" fill="none" stroke="#fff0c2" stroke-width="2"/>
  `,
  bear: `
    <circle cx="18" cy="21" r="8" fill="#8c5328"/>
    <circle cx="46" cy="21" r="8" fill="#8c5328"/>
    <circle cx="18" cy="21" r="3.5" fill="#c48a5d" stroke="none"/>
    <circle cx="46" cy="21" r="3.5" fill="#c48a5d" stroke="none"/>
    <path d="M32 14c-12 0-21 9-21 21 0 12 8 20 21 20s21-8 21-20c0-12-9-21-21-21Z" fill="#8c5328"/>
    <ellipse cx="32" cy="39" rx="11" ry="9" fill="#d6a273"/>
    <ellipse cx="32" cy="34" rx="4.5" ry="3.2" fill="${INK}"/>
    <path d="M32 37v4M26 41c2 2 4 2 6 0M38 41c-2 2-4 2-6 0" fill="none" stroke="${INK}" stroke-width="2"/>
    <circle cx="23" cy="27" r="2.2" fill="${INK}" stroke="none"/>
    <circle cx="41" cy="27" r="2.2" fill="${INK}" stroke="none"/>
    <path d="m18 22 7 3M46 22l-7 3" fill="none" stroke="${INK}" stroke-width="2.4"/>
    <path d="M11 50c-4 2-6 5-5 8h10M53 50c4 2 6 5 5 8h-10" fill="#8c5328"/>
  `,
  goat: `
    <path d="M14 56c0-12 5-19 13-21h12c6 2 10 8 10 16v5Z" fill="#f4ead8"/>
    <path d="M20 35c-2-9 1-16 5-18 1 5 0 11-2 16" fill="#d8c7a8"/>
    <path d="M40 34c1-8 5-12 10-13-2 5-4 10-6 13" fill="#d8c7a8"/>
    <path d="M31 26c-6-10-12-12-18-9 4 1 7 4 9 9" fill="#cbb792"/>
    <path d="M40 26c5-9 11-11 16-9-4 2-7 5-9 10" fill="#cbb792"/>
    <path d="M28 35c1 9 6 14 12 14s11-5 12-14Z" fill="#f8f0e0"/>
    <circle cx="33" cy="37" r="1.8" fill="${INK}" stroke="none"/>
    <circle cx="43" cy="37" r="1.8" fill="${INK}" stroke="none"/>
    <path d="M36 43c2 2 4 2 6 0" fill="none" stroke="${INK}" stroke-width="2"/>
    <path d="M37 49c0 5-2 8-4 9M41 49c1 5 3 7 5 8" fill="none" stroke="#cbb792" stroke-width="2.4"/>
    <circle cx="42" cy="51" r="3" fill="#f2b84b"/>
    <path d="M22 56v-6M46 56v-6" fill="none" stroke="${INK}" stroke-width="3"/>
  `,
  beehive: `
    <path d="M8 12c10 2 20 1 28-4" fill="none" stroke="#7a4f28" stroke-width="4"/>
    <path d="M37 8c1 5 0 8-2 11" fill="none" stroke="#7a4f28" stroke-width="3"/>
    <path d="M35 19c-9 0-15 6-15 14 0 9 5 18 15 18s15-9 15-18c0-8-6-14-15-14Z" fill="#e5a922"/>
    <path d="M22 30h26M21 39h28M24 48h22" fill="none" stroke="#9c6a12" stroke-width="2.2"/>
    <ellipse cx="35" cy="43" rx="5" ry="6" fill="#4a2e0c"/>
    <circle cx="19" cy="25" r="3.4" fill="#f2b84b"/>
    <path d="M14 21c2-3 5-3 7 0M23 28l-4 2" fill="none" stroke="#f2b84b" stroke-width="2"/>
    <ellipse cx="14" cy="18" rx="4" ry="2" fill="#d7f5ef" transform="rotate(-25 14 18)"/>
    <ellipse cx="50" cy="31" rx="4" ry="2" fill="#d7f5ef" transform="rotate(20 50 31)"/>
    <circle cx="50" cy="33" r="3" fill="#f2b84b"/>
    <path d="M50 28v-3M54 30l2-2M46 30l-2-2" fill="none" stroke="${INK}" stroke-width="1.6"/>
  `,
  chomper: `
    <path d="M32 58c0-10-6-16-10-22" fill="none" stroke="#2f7a44" stroke-width="6"/>
    <path d="M17 49c-4-7 0-13 6-12 2-6 10-6 12 0 5-1 8 4 5 9-1 8-6 11-12 11-5 0-9-3-11-8Z" fill="#349949"/>
    <path d="M16 30c1-9 7-15 16-15s15 6 16 15c-4 4-9 4-13 1-3 3-7 4-11 1-3 3-6 2-8-2Z" fill="#45b05c"/>
    <path d="M20 30c7 5 17 5 24 0" fill="none" stroke="#7a1f3d" stroke-width="2.4"/>
    <path d="m23 29 2 4 3-4M30 31l2 4 3-4M37 30l2 3 3-3" fill="#fff7e6" stroke-width="1.8"/>
    <path d="M32 15v-8" fill="none" stroke="#2f7a44" stroke-width="2"/>
    <circle cx="32" cy="13" r="5" fill="#e85d75"/>
    <circle cx="30" cy="11" r="1.4" fill="#ffd0d8" stroke="none"/>
    <path d="M11 52c3-2 6-2 9 1M44 52c3-3 6-3 9-1" fill="none" stroke="#2f7a44" stroke-width="2.4"/>
  `,
  boulderZone: `
    <path d="M6 55 22 36h16l20 19Z" fill="#8b7d6a"/>
    <path d="M6 55c9-4 38-4 52 0" fill="none" stroke="#5f5648" stroke-width="2.4"/>
    <circle cx="34" cy="35" r="15" fill="#7c6f64"/>
    <path d="M25 29c4-5 12-6 17-2M30 23l-4 10 7 4-3 10M40 30l5 6" fill="none" stroke="#4f463e" stroke-width="2.2"/>
    <path d="M12 30h9M9 25h8M44 17h9M47 12h7" fill="none" stroke="#5f5648" stroke-width="2"/>
    <circle cx="19" cy="22" r="4" fill="#d9c5a0"/>
    <circle cx="12" cy="19" r="2.6" fill="#e8d8b8"/>
    <path d="M46 41h9v8h-9z" fill="#f2b84b"/>
    <path d="M50 43v4" fill="none" stroke="#7a4f28" stroke-width="2"/>
  `,
  snowballZone: `
    <path d="M5 53 35 20l24 33Z" fill="#dff1f7"/>
    <path d="M5 53 35 20l4 5-22 28Z" fill="#bfe3ee"/>
    <circle cx="36" cy="35" r="15" fill="#f8fdff"/>
    <path d="M24 33c3-7 10-10 16-8 6 2 9 8 7 14-2 5-7 8-13 8" fill="none" stroke="#9fd2e4" stroke-width="2.4"/>
    <path d="M31 28c3-2 7-2 10 1M29 39c4 2 8 2 12 0" fill="none" stroke="#bfe3ee" stroke-width="2"/>
    <path d="M11 40h10M8 46h8M47 25h9" fill="none" stroke="#6aa9c2" stroke-width="2"/>
    <path d="M50 16v4M48 18h4M14 16v4M12 18h4" fill="none" stroke="#59b7d6" stroke-width="1.8"/>
  `,
  fallingTree: `
    <path d="M17 56c3-11 9-19 17-27" fill="none" stroke="#7a4f28" stroke-width="9"/>
    <path d="M17 56c4-7 7-11 11-15" fill="none" stroke="#a8753e" stroke-width="4"/>
    <path d="M32 29c2-3 5-3 7 0M28 35c3 1 5 3 5 6" fill="none" stroke="#7a4f28" stroke-width="3"/>
    <path d="M36 15c8-4 15 0 16 7-5 1-9 0-12-3-2 4-6 6-10 6-2-4-1-8 6-10Z" fill="#5a7f3b"/>
    <path d="M43 17c-3 3-5 7-5 11M47 20c-3 2-5 4-6 7" fill="none" stroke="#3e5f29" stroke-width="2"/>
    <path d="M11 56c6-3 12-3 18 0" fill="none" stroke="#5f5648" stroke-width="2.4"/>
    <path d="m10 31 8 6-8 5M14 23l5 4" fill="none" stroke="#b5946d" stroke-width="2.4"/>
    <path d="m30 47 4-4-5-3M37 42l4-3" fill="none" stroke="#d9c5a0" stroke-width="2"/>
  `,
  avalanche: `
    <path d="M4 54 24 13l15 24 8-11 13 28Z" fill="#7297b5"/>
    <path d="M24 13 19 35l7 4-5 10 8-3 5-14Z" fill="#b9d7e8"/>
    <path d="M16 54c5-1 9-4 11-8 2 3 7 3 10 0 2-4 7-6 11-5 4 1 8 4 12 6-9 5-32 7-44 7Z" fill="#f8fdff"/>
    <path d="M20 45c4-1 7 0 10 2M34 43c4-1 7-2 10 0M43 38c3-2 6-2 9 0" fill="none" stroke="#bfe3ee" stroke-width="2.2"/>
    <path d="M8 32h9M6 39h7M46 18h8" fill="none" stroke="#4f7a99" stroke-width="2"/>
    <circle cx="42" cy="30" r="4" fill="#e8f6fb"/>
    <circle cx="49" cy="43" r="4.5" fill="#f8fdff"/>
  `,
  snowballPatch: `
    <path d="M5 53c6-12 17-14 27-14s21 3 27 14Z" fill="#e8f6fb"/>
    <path d="M14 52c7-8 29-8 37 0" fill="none" stroke="#bfe3ee" stroke-width="2.4"/>
    <circle cx="21" cy="42" r="10" fill="#f8fdff"/>
    <circle cx="43" cy="40" r="12" fill="#f8fdff"/>
    <path d="M36 36c3-4 9-5 13-2M38 44c4 2 9 2 12-1" fill="none" stroke="#9fd2e4" stroke-width="2.2"/>
    <path d="M16 39c2-2 5-3 8-2M12 47h6M47 47h7" fill="none" stroke="#bfe3ee" stroke-width="1.8"/>
    <path d="M47 18v5M44.5 20.5h5M12 22v5M9.5 24.5h5" fill="none" stroke="#59b7d6" stroke-width="1.8"/>
  `,
  crumbleBridge: `
    <path d="M8 55V30h10v25ZM46 55V30h10v25Z" fill="#8f6e54"/>
    <path d="M8 30h10M46 30h10" fill="none" stroke="#d9c5a0" stroke-width="3"/>
    <path d="M17 33c10 5 20 5 30 0" fill="none" stroke="#c08a4e" stroke-width="5"/>
    <path d="M19 33v11M29 35v11M39 35v11" fill="none" stroke="#7a4f28" stroke-width="2.2"/>
    <path d="m22 40 4 1-2 4M33 37l5 2" fill="none" stroke="#7a4f28" stroke-width="2"/>
    <path d="m30 48 8-2 4 5-7 4-7-2Z" fill="#c08a4e" transform="rotate(18 36 50)"/>
    <path d="M12 38c9 4 20 4 30 0" fill="none" stroke="#5f5648" stroke-width="1.8" stroke-dasharray="3 3"/>
  `,
  platform: `
    <path d="M10 31h44l5 7-7 10-37 1-7-10Z" fill="#8f7a5d"/>
    <path d="M10 31h44l3 5H13Z" fill="#8cc96a"/>
    <path d="M16 45c5 3 10 3 15 0 4 3 9 3 14 0" fill="none" stroke="#6f5a41" stroke-width="2.2"/>
    <path d="M18 28v-5M31 28v-7M44 28v-5" fill="none" stroke="#5cb86a" stroke-width="2.4"/>
    <circle cx="18" cy="22" r="2.4" fill="#e85d75"/>
    <circle cx="44" cy="22" r="2.4" fill="#f2b84b"/>
    <path d="M22 52h20" fill="none" stroke="#5f5648" stroke-width="2.4"/>
  `,
  movingPlatform: `
    <path d="M32 5v8" fill="none" stroke="#5f5648" stroke-width="3"/>
    <circle cx="32" cy="16" r="5" fill="#cbd5e1"/>
    <path d="M20 24c2 8 6 12 12 12s10-4 12-12" fill="none" stroke="#7a4f28" stroke-width="2.2" stroke-dasharray="3 3"/>
    <path d="M11 38h42l4 6-6 8H13l-6-8Z" fill="#6c7c92"/>
    <path d="M11 38h42l3 4H8Z" fill="#9fb0c7"/>
    <path d="M17 46h8M29 46h8M41 46h6" fill="none" stroke="#4a5568" stroke-width="2"/>
    <path d="M6 30c4-2 8-2 11 0M47 30c3-2 7-2 11 0" fill="none" stroke="#2f9e95" stroke-width="2.2"/>
    <path d="m6 30 4-4M58 30l-4-4" fill="none" stroke="#2f9e95" stroke-width="2.2"/>
    <path d="M32 22v8M28 27l4 4 4-4" fill="none" stroke="#5c6bc0" stroke-width="2"/>
  `,
  rotatingSlab: `
    <path d="M13 29 49 19l3 7-36 10Z" fill="#8e6c9e"/>
    <path d="M14 29 17 35M25 26l3 6M38 22l3 6" fill="none" stroke="#5f496b" stroke-width="2"/>
    <circle cx="32" cy="36" r="8" fill="#f2b84b"/>
    <circle cx="32" cy="36" r="3" fill="${INK}"/>
    <path d="M32 44v11M21 55h22" fill="none" stroke="${INK}" stroke-width="3"/>
    <path d="M45 39c4 5 3 12-2 16" fill="none" stroke="#2f9e95" stroke-width="2.4"/>
    <path d="m43 53 3 3 4-3" fill="none" stroke="#2f9e95" stroke-width="2.4"/>
    <path d="M15 47c-2-4 0-8 3-10" fill="none" stroke="#8e6c9e" stroke-width="2.2"/>
  `,
  mushroom: `
    <path d="M24 56c3-3 3-8 2-12m14 12c-3-3-3-8-2-12" fill="none" stroke="#f0d7b5" stroke-width="7"/>
    <path d="M27 43c3 2 7 2 10 0M26 48c4 2 8 2 12 0" fill="none" stroke="#b5946d" stroke-width="2"/>
    <path d="M8 32c2-13 11-21 24-21s22 8 24 21c-6 6-42 6-48 0Z" fill="#d94862"/>
    <ellipse cx="20" cy="23" rx="5" ry="4" fill="#fff7e6"/>
    <ellipse cx="38" cy="19" rx="6" ry="4.5" fill="#fff7e6"/>
    <ellipse cx="46" cy="30" rx="4" ry="3" fill="#fff7e6"/>
    <ellipse cx="28" cy="31" rx="3.5" ry="2.6" fill="#fff7e6"/>
    <path d="M10 52c6-3 12-3 17 0 4-3 9-3 13-1 3-2 7-2 11 1" fill="none" stroke="#5cb86a" stroke-width="3"/>
  `,
  cornice: `
    <path d="M4 12h12v44H4Z" fill="#9fb8cb"/>
    <path d="M16 18c14 1 27 3 40 8-6 5-16 8-25 7-6-1-11-3-15-6Z" fill="#f8fdff"/>
    <path d="M16 27c8 6 19 9 31 8 4 0 7-1 9-2-6 6-17 8-27 6-6-1-10-4-13-7Z" fill="#bfe3ee"/>
    <path d="M26 20c4 4 5 9 3 14M38 21c4 4 4 9 1 13" fill="none" stroke="#8fbdd1" stroke-width="2"/>
    <path d="M11 19h5M9 30h6M11 42h5" fill="none" stroke="#6d8ea3" stroke-width="2"/>
    <path d="M45 18v4M43 20h4M52 34v4M50 36h4" fill="none" stroke="#59b7d6" stroke-width="1.8"/>
  `,
  soulTube: `
    <path d="M49 9H30c-8 0-13 5-13 13v7c0 9 6 15 15 17l4 9" fill="none" stroke="#7c6cf0" stroke-width="9"/>
    <path d="M49 9H30c-8 0-13 5-13 13v7c0 9 6 15 15 17l4 9" fill="none" stroke="#b5aaf9" stroke-width="3"/>
    <ellipse cx="49" cy="9" rx="6" ry="4" fill="#3c2f8f"/>
    <path d="M54 20c5-1 6 4 2 6M56 28c5-1 6 4 2 6" fill="none" stroke="#2f9e95" stroke-width="2"/>
    <path d="M8 12h13v9H8z" fill="#fff7e6" transform="rotate(-12 14 16)"/>
    <path d="M11 15h7M11 18h5" fill="none" stroke="#7c6cf0" stroke-width="1.6"/>
    <circle cx="36" cy="36" r="4" fill="#f2b84b"/>
    <path d="M36 32v8M32 36h8" fill="none" stroke="#7a4f28" stroke-width="1.6"/>
  `,
  geyser: `
    <path d="M14 55c-3-8 1-15 8-18h20c7 3 11 10 8 18Z" fill="#468b8d"/>
    <path d="M20 43c3-2 7-2 10 0M37 45c3-2 6-2 8 0" fill="none" stroke="#2f6668" stroke-width="2"/>
    <ellipse cx="32" cy="37" rx="9" ry="4" fill="#17484a"/>
    <path d="M32 38c-2-10 2-19 0-30 5 5 7 12 5 17 4-2 8 1 7 5-3 2-6 1-8-1 1 5-1 8-4 9Z" fill="#d7f5ef"/>
    <path d="M27 34c-5-5-5-12-2-17M37 34c4-5 5-11 2-16" fill="none" stroke="#8fd8d2" stroke-width="2.4"/>
    <circle cx="20" cy="29" r="3" fill="#d7f5ef"/>
    <circle cx="44" cy="27" r="2.4" fill="#d7f5ef"/>
    <path d="M12 55h40" fill="none" stroke="#2f6668" stroke-width="3"/>
  `,
  blowhole: `
    <path d="M8 55 24 28h16l16 27Z" fill="#b4532a"/>
    <path d="M21 34 32 55l9-21" fill="#8d3b1d"/>
    <ellipse cx="32" cy="27" rx="10" ry="4" fill="#3c1d12"/>
    <path d="M32 26c-4-8-1-16 2-21 2 4 4 8 3 12 4-2 7 0 6 4-3 2-5 1-7-1-1 3-2 5-4 6Z" fill="#fb923c"/>
    <path d="M32 24c-1-6 0-11 2-14 1 4 1 8 0 12Z" fill="#ffd36e" stroke="none"/>
    <circle cx="22" cy="18" r="2.4" fill="#fb923c"/>
    <circle cx="44" cy="14" r="2" fill="#f2b84b"/>
    <path d="M7 55h50" fill="none" stroke="#5f2a14" stroke-width="3"/>
  `,
  lavaVent: `
    <path d="M8 54c8-3 14-7 18-13l8 5c-3 9-8 15-14 18Z" fill="#5f4a4a"/>
    <path d="M25 34c5-3 11-2 14 3l-7 8c-3-3-7-4-10-3Z" fill="#8d3b2c"/>
    <ellipse cx="34" cy="36" rx="5" ry="3" fill="#2f1d1a" transform="rotate(-35 34 36)"/>
    <circle cx="44" cy="20" r="8" fill="#e8512c"/>
    <path d="M40 17c2-3 6-4 9-2" fill="none" stroke="#ffcf4a" stroke-width="2.4"/>
    <path d="M38 34c8-2 14-8 17-15" fill="none" stroke="#fb923c" stroke-width="2.4" stroke-dasharray="3 4"/>
    <circle cx="51" cy="9" r="2.6" fill="#ffcf4a"/>
    <path d="M18 50c4 2 8 2 12 0" fill="none" stroke="#3c2b2b" stroke-width="2.2"/>
  `,
  updraft: `
    <path d="M32 57c-8-5-5-12 2-15 7-3 12-7 9-13-1-3-5-4-8-2-3 2-3 5-1 7" fill="none" stroke="#38b2ac" stroke-width="5"/>
    <path d="M32 57c-8-5-5-12 2-15 7-3 12-7 9-13-1-3-5-4-8-2-3 2-3 5-1 7" fill="none" stroke="#b8f1ed" stroke-width="1.8"/>
    <path d="M17 46c-4-5-2-11 3-13M47 38c4 4 4 10 0 14" fill="none" stroke="#2f9e95" stroke-width="2.4"/>
    <path d="m33 8 5 4-6 3" fill="none" stroke="#2f9e95" stroke-width="2.4"/>
    <path d="M48 19c3-2 6-2 8 0l-4 6Z" fill="#8cc96a"/>
    <path d="M16 25c3-1 6 0 8 2" fill="none" stroke="#38b2ac" stroke-width="2"/>
  `,
  storm: `
    <path d="M14 31c-6 0-10-5-9-10 1-5 6-8 11-7 2-7 9-10 16-8 6 2 10 7 10 13 6-2 12 1 13 7 1 5-3 9-8 9H14Z" fill="#6366f1"/>
    <path d="M17 25c3-3 7-3 10 0M38 24c3-2 6-2 9 0" fill="none" stroke="#e0e7ff" stroke-width="2.2"/>
    <path d="m33 31-7 12h6l-3 11 11-15h-6l4-8Z" fill="#ffcf4a"/>
    <path d="M12 42v6M21 45v7M45 42v6M53 39v6" fill="none" stroke="#59b7d6" stroke-width="2.4"/>
    <path d="M7 19c-3-2-3-6 0-8M56 24c3-2 3-6 0-8" fill="none" stroke="#a5b4fc" stroke-width="2"/>
  `,
  iceZone: `
    <path d="M5 46c3-8 14-12 27-12s24 4 27 12c-3 7-14 10-27 10S8 53 5 46Z" fill="#a5e4f5"/>
    <path d="M11 46c6-5 14-7 21-7s16 2 21 7c-5 4-13 6-21 6s-15-2-21-6Z" fill="#d9f6fc"/>
    <path d="M18 44c5-4 11-5 17-4M34 47c5-1 10-1 14-3" fill="none" stroke="#59b7d6" stroke-width="2.4"/>
    <path d="M32 19v18M22 24l20 9M42 24l-20 9M32 19l4 3M32 19l-4 3" fill="none" stroke="#e8fbff" stroke-width="2.4"/>
    <path d="M32 20v16M24 24l16 8M40 24l-16 8" fill="none" stroke="#6ed2eb" stroke-width="1.4"/>
    <path d="M12 34c4-3 8-4 12-4" fill="none" stroke="#e8fbff" stroke-width="2"/>
  `,
  windZone: `
    <path d="M7 25h27c6 0 8-6 4-9-3-2-7-1-8 2" fill="none" stroke="#2dd4bf" stroke-width="4.5"/>
    <path d="M7 25h27c6 0 8-6 4-9-3-2-7-1-8 2" fill="none" stroke="#c7f7ef" stroke-width="1.8"/>
    <path d="M10 38h23c6 0 8 6 4 9-3 2-7 1-8-2" fill="none" stroke="#2dd4bf" stroke-width="4.5"/>
    <path d="M10 38h23c6 0 8 6 4 9-3 2-7 1-8-2" fill="none" stroke="#c7f7ef" stroke-width="1.8"/>
    <path d="M16 50h19c5 0 6 5 2 7" fill="none" stroke="#2dd4bf" stroke-width="3"/>
    <path d="M48 14c3-2 7-2 10 0l-4 6Z" fill="#8cc96a"/>
    <path d="M45 33c4 1 6 4 5 8" fill="none" stroke="#2dd4bf" stroke-width="2"/>
  `,
  powderZone: `
    <path d="M5 51c4-11 13-18 23-18 9 0 17 4 22 10 3 2 6 5 8 8Z" fill="#eef8fc"/>
    <path d="M12 51c5-8 11-12 19-12 6 0 12 3 16 8" fill="none" stroke="#c3e6f2" stroke-width="2.4"/>
    <path d="M25 36c4-5 11-6 16-3 4 2 6 6 5 10-2 6-10 8-16 5-4-2-7-7-5-12Z" fill="#ffffff"/>
    <path d="M29 38c3-3 7-3 10-1M30 44c4 2 8 2 11 0" fill="none" stroke="#c3e6f2" stroke-width="2"/>
    <path d="M14 28v5M11.5 30.5h5M49 20v5M46.5 22.5h5" fill="none" stroke="#8fd2e5" stroke-width="2"/>
    <path d="M9 54c10-3 33-3 46 0" fill="none" stroke="#9fd2e4" stroke-width="2.2"/>
  `,
  screeZone: `
    <path d="M5 55 31 24l28 31Z" fill="#b5aa98"/>
    <path d="M11 55c6-7 11-10 17-10 7 0 12 3 17 10Z" fill="#a89f91"/>
    <circle cx="22" cy="43" r="6" fill="#8f8779"/>
    <circle cx="36" cy="38" r="5" fill="#c7b9a2"/>
    <circle cx="45" cy="47" r="4" fill="#928575"/>
    <circle cx="29" cy="50" r="4" fill="#d6c8b2"/>
    <circle cx="49" cy="36" r="3.2" fill="#a89f91"/>
    <path d="M15 30h8M14 25h6M44 20l6-2" fill="none" stroke="#7d7466" stroke-width="2"/>
    <circle cx="50" cy="24" r="2.4" fill="#c7b9a2"/>
  `,
  dustDevil: `
    <path d="M22 10c11-3 21 2 19 9-2 6-12 7-15 12-2 4 2 8 9 8 3 0 5-1 8-3-1 6-7 10-14 10-10 0-17-6-17-15 0-7 5-11 11-15 4-2 3-4-1-6Z" fill="#d99142"/>
    <path d="M43 12c-4 2-8 4-8 7M28 25c-4 3-7 6-7 10M18 46c4 5 13 7 21 4" fill="none" stroke="#9c6324" stroke-width="2.2"/>
    <path d="M13 50c-3 2-4 5-3 7M49 42c4 2 6 5 5 8M20 24c-3-2-4-5-2-8" fill="none" stroke="#e9be6a" stroke-width="2.2"/>
    <circle cx="44" cy="53" r="2.6" fill="#a89f91"/>
    <circle cx="12" cy="35" r="2.4" fill="#a89f91"/>
    <path d="M38 29c3-2 6-2 8 0" fill="none" stroke="#fff0c2" stroke-width="2"/>
  `,
  sunPendulum: `
    <path d="M10 9h44" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M32 9v15" fill="none" stroke="#7a4f28" stroke-width="4"/>
    <circle cx="32" cy="26" r="4" fill="#f2b84b"/>
    <path d="M32 30 43 45" fill="none" stroke="#7a4f28" stroke-width="4"/>
    <circle cx="45" cy="48" r="11" fill="#ffcf4a"/>
    <path d="M45 41v14M38 48h14M40 43l10 10M50 43 40 53" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
    <circle cx="45" cy="48" r="4.5" fill="#fff2b8"/>
    <path d="M12 22c10 5 23 9 36 13" fill="none" stroke="#b5946d" stroke-width="2" stroke-dasharray="3 4"/>
    <path d="M14 21c1-3 4-4 6-3M56 45c2 1 3 4 2 6" fill="none" stroke="#f2b84b" stroke-width="2"/>
  `,
  solarPrism: `
    <path d="M32 14 50 44H14Z" fill="#c4b5fd"/>
    <path d="M32 14 41 44H14Z" fill="#a78bfa"/>
    <path d="M32 14v30M18 44h28" fill="none" stroke="#7c5ce0" stroke-width="2"/>
    <path d="M6 49h52" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M32 55v5M22 55v4M42 55v4" fill="none" stroke="#5f5648" stroke-width="3"/>
    <path d="M36 25 57 15M39 33l20 2M35 39l18 12" fill="none" stroke="#fbbf24" stroke-width="3"/>
    <path d="M42 23 57 16M46 34l13 1M42 41l12 8" fill="none" stroke="#fff2b8" stroke-width="1.4"/>
    <path d="m8 16 1.5 4 4 1.5-4 1.5L8 27l-1.5-4-4-1.5 4-1.5Z" fill="#ffcf4a"/>
  `,
  starlightDome: `
    <path d="M8 48c0-16 10-30 24-30s24 14 24 30Z" fill="#818cf8" fill-opacity="0.72"/>
    <path d="M13 46c1-12 9-23 19-23s18 11 19 23" fill="none" stroke="#e0e7ff" stroke-width="3"/>
    <path d="M8 48h48l4 7H4Z" fill="#6d5bd0"/>
    <path d="m24 28 1.6 4.2L30 34l-4.4 1.6L24 40l-1.6-4.4L18 34l4.4-1.8Z" fill="#fff2b8"/>
    <path d="m42 32 1.2 3 3 1.2-3 1.2L42 41l-1.2-3.6-3-1.2 3-1.2Z" fill="#fff7e6"/>
    <circle cx="33" cy="22" r="2.4" fill="#fff7e6"/>
    <path d="M18 42c4-2 9-2 13 0M36 42c3-2 7-2 10 0" fill="none" stroke="#c7d2fe" stroke-width="2"/>
  `,
  sunFlare: `
    <path d="M23 55h18l4-8H19Z" fill="#8f6e54"/>
    <path d="M27 47c0-12 1-25 5-34 4 9 5 22 5 34Z" fill="#fb923c"/>
    <path d="M29 46c0-9 1-19 3-26 2 7 3 17 3 26Z" fill="#fff2b8"/>
    <path d="M32 13v-6M22 22l-5-3M42 22l5-3M18 38h-6M46 38h6" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
    <path d="M10 53h44" fill="none" stroke="${INK}" stroke-width="3"/>
    <circle cx="16" cy="26" r="2.4" fill="#fb923c"/>
    <circle cx="49" cy="30" r="2" fill="#ffcf4a"/>
  `,
  rubberStamp: `
    <path d="M22 10c0-4 4-7 8-7h4c4 0 8 3 8 7v10H22Z" fill="#be123c"/>
    <path d="M27 20h10" fill="none" stroke="#7a1f3d" stroke-width="3"/>
    <path d="M14 28h36v13H14Z" fill="#e85d75"/>
    <path d="M18 41h28l3 7H15Z" fill="#be123c"/>
    <path d="M10 52h44v7H10Z" fill="#fff7e6"/>
    <path d="M15 56h34" fill="none" stroke="#be123c" stroke-width="3" stroke-dasharray="6 3"/>
    <text x="32" y="57.2" text-anchor="middle" font-size="6.4" font-weight="900" fill="#be123c" stroke="none" font-family="Nunito, system-ui, sans-serif">DENIED</text>
  `,
  hallMonitor: `
    <path d="M9 27c-4-6-4-12-3-17 5 3 8 8 9 14M55 27c4-6 4-12 3-17-5 3-8 8-9 14" fill="#c7d2fe"/>
    <rect x="18" y="16" width="28" height="36" rx="6" fill="#6366f1"/>
    <rect x="22" y="21" width="20" height="24" rx="2" fill="#fff7e6"/>
    <path d="M26 26h12M26 30h9M26 34h11M26 38h7" fill="none" stroke="#8b93b5" stroke-width="1.8"/>
    <circle cx="27" cy="14" r="7" fill="#fff7e6"/>
    <circle cx="41" cy="14" r="7" fill="#fff7e6"/>
    <circle cx="29" cy="14" r="2" fill="${INK}" stroke="none"/>
    <circle cx="39" cy="14" r="2" fill="${INK}" stroke="none"/>
    <path d="M23 44h18v5H23Z" fill="#f2b84b"/>
    <path d="M32 16v30" fill="none" stroke="#6366f1" stroke-width="1.6"/>
    <path d="M25 50v5M39 50v5" fill="none" stroke="${INK}" stroke-width="2.4"/>
  `,
  sign: `
    <path d="M30 24v34" fill="none" stroke="#7a4f28" stroke-width="6"/>
    <path d="M13 15h37l6 7-6 7H13Z" fill="#d9a15c"/>
    <path d="M51 34H17l-6 6 6 6h34Z" fill="#b7793a"/>
    <path d="M19 22h22M14 19h18M23 40h16" fill="none" stroke="#fff7e6" stroke-width="2.4"/>
    <path d="M23 58c4-3 10-3 14 0" fill="none" stroke="#5cb86a" stroke-width="3"/>
    <path d="M15 54c3-3 7-4 10-3M42 55c3-2 6-2 8 0" fill="none" stroke="#8cc96a" stroke-width="2.2"/>
  `,
  split: `
    <path d="M12 54V22M52 54V22" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M12 24h40v7H12Z" fill="#eab308"/>
    <path d="M12 24h8v7h-8zM28 24h8v7h-8zM44 24h8v7h-8z" fill="${INK}"/>
    <path d="M12 38h40v6H12Z" fill="#fff7e6"/>
    <circle cx="32" cy="39" r="8" fill="#f2b84b"/>
    <circle cx="32" cy="39" r="5.5" fill="#fff7e6"/>
    <path d="M32 35v4l3 2" fill="none" stroke="${INK}" stroke-width="2"/>
    <path d="M8 54h48" fill="none" stroke="${INK}" stroke-width="3"/>
    <path d="M32 24v-6" fill="none" stroke="${INK}" stroke-width="2.4"/>
    <path d="M32 18 42 21l-10 3Z" fill="#e85d75"/>
  `,
  checkpoint: `
    <path d="M20 55V12" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M21 14c10-4 18 3 27-1v19c-9 4-17-3-27 1Z" fill="#10b981"/>
    <path d="M29 20c2-3 5-3 7 0M29 27c2 2 5 2 7 0" fill="none" stroke="#d7f5ef" stroke-width="2"/>
    <path d="M12 55h22" fill="none" stroke="#5f5648" stroke-width="3"/>
    <circle cx="20" cy="8" r="3.5" fill="#f2b84b"/>
    <path d="M43 44c4-2 7-1 9 2M42 51c4-1 8 0 11 3" fill="none" stroke="#5cb86a" stroke-width="2.2"/>
  `,
  quipTrigger: `
    <path d="M10 16c0-5 5-9 22-9s22 4 22 9v13c0 5-6 9-15 9l-8 9v-9c-11-1-21-5-21-9Z" fill="#fff7e6"/>
    <path d="M19 24h26M19 30h17" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
    <path d="M28 37c0-2 2-3 4-3s4 1 4 3-2 3-4 3-4-1-4-3Z" fill="#f59e0b"/>
    <path d="M8 50c4-2 8-2 11 1M53 50c-4-2-8-2-11 1" fill="none" stroke="#d99b1e" stroke-width="2.2"/>
  `,
  gravityZone: `
    <rect x="8" y="12" width="48" height="40" rx="8" fill="#7dd3fc" fill-opacity="0.35" stroke-dasharray="5 4"/>
    <path d="M20 42c0-9 3-14 12-14s12 5 12 14" fill="none" stroke="#8b5cf6" stroke-width="3"/>
    <circle cx="32" cy="28" r="5" fill="#fff7e6"/>
    <path d="M32 38v8M26 41l6-3 6 3" fill="none" stroke="#8b5cf6" stroke-width="2.8"/>
    <path d="M13 18v4M11 20h4M48 46v4M46 48h4" fill="none" stroke="#fbbf24" stroke-width="2"/>
  `,
  triggerPad: `
    <path d="M8 45h48l4 9H4Z" fill="#8f6e54"/>
    <path d="M13 36h38l5 9H8Z" fill="#ec4899"/>
    <path d="M17 36h30l2 4H15Z" fill="#f9a8d4"/>
    <path d="M24 20v14M24 34l-6-6M24 34l6-6" fill="none" stroke="#f2b84b" stroke-width="4"/>
    <circle cx="47" cy="24" r="4" fill="#f2b84b"/>
    <path d="M43 24h8M47 20v8" fill="none" stroke="#7a4f28" stroke-width="1.6"/>
    <path d="M22 43h4M30 43h4M38 43h4" fill="none" stroke="#7a1f3d" stroke-width="2"/>
    <path d="M8 31c4-2 7-1 9 1M55 31c-4-2-7-1-9 1" fill="none" stroke="#ec4899" stroke-width="2"/>
  `,
  prop: `
    <ellipse cx="32" cy="55" rx="24" ry="5" fill="#d9c5a0" stroke="none"/>
    <path d="M20 53c0-6 3-9 7-9s7 3 7 9Z" fill="#8f8779"/>
    <path d="M23 42c0-6 3-9 6-9 4 0 7 3 7 9Z" fill="#b5aa98"/>
    <path d="M26 31c0-5 2-7 5-7 2 0 4 2 4 7Z" fill="#d6c8b2"/>
    <path d="M40 53c0-7 3-12 7-12 3 0 5 3 5 7v5Z" fill="#5cb86a"/>
    <path d="M45 41c-1-6 1-11 3-13 2 2 3 7 2 13" fill="#8cc96a"/>
    <path d="M12 38v10M12 38l7 2-7 3" fill="none" stroke="#7a4f28" stroke-width="2.4"/>
    <circle cx="18" cy="28" r="2.2" fill="#e85d75"/>
    <path d="M8 53c5-2 11-2 16 0" fill="none" stroke="#8cc96a" stroke-width="2.4"/>
  `,
};

export function objectArtSvg(kind: CustomItemKind, className = ''): string {
  const cls = className ? `ed-object-svg ${className}` : 'ed-object-svg';
  return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${OBJECT_ART[kind]}</svg>`;
}

export function objectArtCount(): number {
  return Object.keys(OBJECT_ART).length;
}
