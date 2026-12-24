export const FORMATION_OPTIONS = {
  7: [
    { id: '7-2-3-1', label: '2–3–1', defenders: 2, midfielders: 3, attackers: 1 },
    { id: '7-3-2-1', label: '3–2–1', defenders: 3, midfielders: 2, attackers: 1 },
    { id: '7-2-2-2', label: '2–2–2', defenders: 2, midfielders: 2, attackers: 2 },
    { id: '7-3-1-2', label: '3–1–2', defenders: 3, midfielders: 1, attackers: 2 },
    { id: '7-1-3-2', label: '1–3–2', defenders: 1, midfielders: 3, attackers: 2 },
    { id: '7-1-2-3', label: '1–2–3', defenders: 1, midfielders: 2, attackers: 3 },
  ],
  8: [
    { id: '8-3-2-2', label: '3–2–2', defenders: 3, midfielders: 2, attackers: 2 },
    { id: '8-2-3-2', label: '2–3–2', defenders: 2, midfielders: 3, attackers: 2 },
    { id: '8-4-2-1', label: '4–2–1', defenders: 4, midfielders: 2, attackers: 1 },
    { id: '8-3-3-1', label: '3–3–1', defenders: 3, midfielders: 3, attackers: 1 },
    { id: '8-2-4-1', label: '2–4–1', defenders: 2, midfielders: 4, attackers: 1 },
    { id: '8-2-2-3', label: '2–2–3', defenders: 2, midfielders: 2, attackers: 3 },
  ],
  9: [
    { id: '9-3-3-2', label: '3–3–2', defenders: 3, midfielders: 3, attackers: 2 },
    { id: '9-4-3-1', label: '4–3–1', defenders: 4, midfielders: 3, attackers: 1 },
    { id: '9-3-4-1', label: '3–4–1', defenders: 3, midfielders: 4, attackers: 1 },
    { id: '9-4-2-2', label: '4–2–2', defenders: 4, midfielders: 2, attackers: 2 },
    { id: '9-2-4-2', label: '2–4–2', defenders: 2, midfielders: 4, attackers: 2 },
    { id: '9-3-2-3', label: '3–2–3', defenders: 3, midfielders: 2, attackers: 3 },
  ],
  10: [
    { id: '10-4-3-2', label: '4–3–2', defenders: 4, midfielders: 3, attackers: 2 },
    { id: '10-3-4-2', label: '3–4–2', defenders: 3, midfielders: 4, attackers: 2 },
    { id: '10-4-2-3', label: '4–2–3', defenders: 4, midfielders: 2, attackers: 3 },
    { id: '10-3-3-3', label: '3–3–3', defenders: 3, midfielders: 3, attackers: 3 },
    { id: '10-5-3-1', label: '5–3–1', defenders: 5, midfielders: 3, attackers: 1 },
    { id: '10-3-5-1', label: '3–5–1', defenders: 3, midfielders: 5, attackers: 1 },
  ],
  11: [
    { id: '11-4-4-2', label: '4–4–2', defenders: 4, midfielders: 4, attackers: 2 },
    { id: '11-4-3-3', label: '4–3–3', defenders: 4, midfielders: 3, attackers: 3 },
    { id: '11-3-5-2', label: '3–5–2', defenders: 3, midfielders: 5, attackers: 2 },
    { id: '11-4-2-4', label: '4–2–4', defenders: 4, midfielders: 2, attackers: 4 },
    { id: '11-3-4-3', label: '3–4–3', defenders: 3, midfielders: 4, attackers: 3 },
    { id: '11-5-3-2', label: '5–3–2', defenders: 5, midfielders: 3, attackers: 2 },
    { id: '11-5-4-1', label: '5–4–1', defenders: 5, midfielders: 4, attackers: 1 },
    { id: '11-3-3-4', label: '3–3–4', defenders: 3, midfielders: 3, attackers: 4 },
  ],
};

export const DEFAULT_FORMATIONS = Object.fromEntries(
  Object.entries(FORMATION_OPTIONS).map(([count, formations]) => [count, formations[0].id]),
);
