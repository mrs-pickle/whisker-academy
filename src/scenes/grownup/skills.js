import { redirectOld } from './gate.js';

export function answerSets(profile) {
  const placements = Array.isArray(profile?.placements) ? profile.placements : [];
  const checks = Array.isArray(profile?.checks) ? profile.checks : [];
  const sets = [];
  placements.forEach(( p, i) => {
    if (!Number.isFinite(p?.day) || !p?.detail) return;
    sets.push({ key: `assessment:${i}`, label: i === 0 ? 'Assessment (the baseline)' : `Assessment ${i + 1}`, day: p.day, params: { assessment: String(i) } });
  });
  if (sets.length === 0 && Number.isFinite(profile?.baseline?.day)) sets.push({ key: 'first', label: 'Entrance Quest (the baseline)', day: profile.baseline.day, params: {} });
  checks.forEach(( c, i) => {
    if (Number.isFinite(c?.day)) sets.push({ key: `check:${i}`, label: `Monthly check ${i + 1}`, day: c.day, params: { check: String(i) } });
  });
  return sets.sort((a, b) => a.day - b.day);
}

export function mount(el, ctx, params = {}) {
  return redirectOld('skills', ctx, params);
}
