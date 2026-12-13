// levels.js — the five depths of Lantern Deep and how each one escalates.
// Every level is bigger, thirstier and more haunted than the last; from
// level 2 the exit gate is locked and its brass key hides in a dead end,
// so the route bends: find the key first, then run for the light.

export const LEVELS = [
  {
    name: 'The Shallows',
    cols: 13, rows: 10,
    keysNeeded: 0, wraiths: 0, wraithSpeed: 0,
    oilDrainPerSecond: 0.55, oilFlasks: 2, gems: 5, coins: 8,
    parSeconds: 45, braidChance: 0.18,
    hint: 'Follow the cyan light. Your lantern is your map.',
  },
  {
    name: 'The Locked Gate',
    cols: 16, rows: 12,
    keysNeeded: 1, wraiths: 1, wraithSpeed: 1.9,
    oilDrainPerSecond: 0.75, oilFlasks: 3, gems: 6, coins: 10,
    parSeconds: 75, braidChance: 0.15,
    hint: 'The gate is locked. The brass key hides in a dead end.',
  },
  {
    name: 'Wraith Hollow',
    cols: 19, rows: 14,
    keysNeeded: 1, wraiths: 2, wraithSpeed: 2.2,
    oilDrainPerSecond: 0.95, oilFlasks: 4, gems: 8, coins: 12,
    parSeconds: 105, braidChance: 0.13,
    hint: 'Wraiths hunt by lantern-light. A touch costs a heart and 10 seconds.',
  },
  {
    name: 'The Thirsty Dark',
    cols: 22, rows: 16,
    keysNeeded: 2, wraiths: 3, wraithSpeed: 2.5,
    oilDrainPerSecond: 1.2, oilFlasks: 5, gems: 10, coins: 14,
    parSeconds: 140, braidChance: 0.11,
    hint: 'Two keys, three wraiths, and the oil burns faster down here.',
  },
  {
    name: 'Heart of the Deep',
    cols: 25, rows: 18,
    keysNeeded: 2, wraiths: 4, wraithSpeed: 2.8,
    oilDrainPerSecond: 1.45, oilFlasks: 6, gems: 12, coins: 16,
    parSeconds: 180, braidChance: 0.1,
    hint: 'The last gate. Keep the flame alive and do not stop moving.',
  },
];

export function levelConfig(index) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}

export const SCORE_VALUES = { coin: 25, gem: 100, oil: 40, key: 150 };

export function itemScatterSpec(config) {
  return [
    { type: 'key', count: config.keysNeeded, minDist: 8, deadEndsFirst: true },
    { type: 'oil', count: config.oilFlasks, minDist: 5 },
    { type: 'gem', count: config.gems, minDist: 4 },
    { type: 'coin', count: config.coins, minDist: 2 },
  ];
}
