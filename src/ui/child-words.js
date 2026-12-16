export const NAME_LIMIT = 24;

export function fitName(name) {
  if (typeof name !== 'string') return '';
  const clean = name.trim().replace(/\s+/g, ' ');
  return clean.length > NAME_LIMIT ? '' : clean;
}

export const childName = (profile) => fitName(typeof profile?.princessName === 'string' ? profile.princessName.trim().split(/\s+/)[0] : '');

export const possessive = (name) => `${name}'s`;

export function yourChild(name, { capital = false, owner = false } = {}) {
  const fit = fitName(name);
  if (fit) return owner ? possessive(fit) : fit;
  const words = owner ? "your child's" : 'your child';
  return capital ? `Y${words.slice(1)}` : words;
}

export function theStudent(name, { capital = false, owner = false } = {}) {
  const fit = fitName(name);
  if (fit) return owner ? possessive(fit) : fit;
  const words = owner ? "the student's" : 'the student';
  return capital ? `T${words.slice(1)}` : words;
}

const YOUR_CHILD = /\b([Yy])our child('s)?\b/g;
export const SHORT_LINE = 120;
const THE_STUDENT = /\b([Tt])he ([Ss])tudent('s)?\b/g;

export function childText(text, name, { always = false } = {}) {
  const fit = fitName(name);
  if (!fit || typeof text !== 'string') return text;
  if (!always && text.length > SHORT_LINE) return text;
  return text.replace(YOUR_CHILD, (_m, _y, owner) => (owner ? possessive(fit) : fit));
}

export function studentText(text, name) {
  const fit = fitName(name);
  if (!fit || typeof text !== 'string') return text;
  return text.replace(THE_STUDENT, (_m, _t, _s, owner) => (owner ? possessive(fit) : fit));
}

export const childWords = (ctx, options = {}) => (text) => childText(text, childName(ctx?.profile), options);

export const studentWords = (name) => (text) => studentText(text, name);
