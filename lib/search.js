// Flexible ("fuzzy") search used by the applications list.
// Text fields (name, guardian, reference ...) tolerate case, spacing,
// punctuation, word order, Bangla/English digits and small typos, and results
// are ranked best-first. Mobile, Serial/Tracking ID and Temporary ID stay exact
// (a mobile may match a partial run of 4+ digits, but never a typo).
import { normalizeText, toEnglishDigits, wordScore } from "./textUtils";

const isNumeric = (t) => /^\d+$/.test(t);

export function parseQuery(q) {
  const raw = toEnglishDigits(q).trim().toLowerCase();
  const tokens = normalizeText(q).split(" ").filter(Boolean);
  return { raw, tokens };
}

// Normalised, ready-to-score view of one application. Uses the pre-computed
// keys stored on the record when they exist, otherwise computes them.
export function buildEntry(d) {
  const nameKey = d.nameKey ?? normalizeText(d.name);
  const guardianKey = d.guardianKey ?? normalizeText(d.guardianName);
  const otherKey = normalizeText(
    [d.reference, d.through, d.remarks, d.subject, d.requirement].filter(Boolean).join(" ")
  );
  return {
    nameWords: nameKey ? nameKey.split(" ") : [],
    guardianWords: guardianKey ? guardianKey.split(" ") : [],
    otherWords: otherKey ? otherKey.split(" ") : [],
    metaWords: normalizeText([d.version, d.shift, d.category].filter(Boolean).join(" ")).split(" "),
    cls: normalizeText(d.class),
    phoneDigits: toEnglishDigits(d.phone).replace(/\D/g, ""),
    appSl: String(d.appSl || "").trim().toLowerCase(),
    tempId: String(d.tempId || "").trim().toLowerCase(),
    studentId: String(d.studentId || "").trim().toLowerCase(),
  };
}

function bestWord(token, words, weight) {
  let best = 0;
  for (const w of words) {
    const s = wordScore(token, w);
    if (s > best) best = s;
  }
  return best * weight;
}

function tokenScore(e, t) {
  if (isNumeric(t)) {
    if (t === e.appSl || t === e.tempId) return 20; // exact IDs
    if (t === e.studentId) return 8;
    if (t.length >= 4 && e.phoneDigits.includes(t)) return e.phoneDigits.endsWith(t) ? 10 : 8;
    return 0;
  }
  if (t === e.appSl || t === e.tempId) return 20;
  let best = 0;
  if (t === e.cls) best = 6;
  best = Math.max(best, bestWord(t, e.nameWords, 5));
  best = Math.max(best, bestWord(t, e.guardianWords, 3));
  best = Math.max(best, bestWord(t, e.otherWords, 1.5));
  if (e.metaWords.includes(t)) best = Math.max(best, 2);
  return best;
}

// 0 = no match; higher = closer. Every typed word must match something.
export function scoreEntry(e, qi) {
  if (!qi.tokens.length && !qi.raw) return 0;
  if (qi.raw && (qi.raw === e.appSl || qi.raw === e.tempId)) return 1000;
  let total = 0;
  for (const t of qi.tokens) {
    const s = tokenScore(e, t);
    if (!s) return 0;
    total += s;
  }
  return total;
}

// Split `text` into [{ t, hit }] so the UI can <mark> the matched words.
export function highlightSegments(text, q) {
  const str = String(text ?? "");
  const { tokens } = parseQuery(q);
  if (!str || !tokens.length) return [{ t: str, hit: false }];

  // phone-like text: highlight the matching run of digits
  if (/^[\d+\-\s]+$/.test(toEnglishDigits(str))) {
    const s = toEnglishDigits(str);
    for (const t of tokens.filter((x) => isNumeric(x) && x.length >= 4)) {
      const i = s.indexOf(t);
      if (i >= 0) {
        return [
          { t: s.slice(0, i), hit: false },
          { t: s.slice(i, i + t.length), hit: true },
          { t: s.slice(i + t.length), hit: false },
        ].filter((x) => x.t);
      }
    }
    return [{ t: str, hit: false }];
  }

  const textTokens = tokens.filter((t) => !isNumeric(t));
  return str.split(/(\s+)/).map((p) => {
    if (!/\S/.test(p)) return { t: p, hit: false };
    const np = normalizeText(p);
    return { t: p, hit: !!np && textTokens.some((t) => wordScore(t, np) >= 0.5) };
  });
}
