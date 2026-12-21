// Shared (browser + server) text helpers: normalising names, Bangladeshi mobile
// numbers, and small-typo ("fuzzy") comparison. No dependencies.

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

// Bangla digits (০-৯) -> English digits (0-9)
export function toEnglishDigits(s) {
  return String(s ?? "").replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
}

// lower-case, Bangla digits -> English, punctuation -> space, collapse spaces
export function normalizeText(s) {
  return toEnglishDigits(s)
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Levenshtein distance with an early exit: returns max+1 as soon as the
// distance is known to exceed `max`.
export function editDistance(a, b, max = Infinity) {
  const A = Array.from(a);
  const B = Array.from(b);
  if (Math.abs(A.length - B.length) > max) return max + 1;
  if (A.length === 0) return B.length;
  if (B.length === 0) return A.length;
  let prev = Array.from({ length: B.length + 1 }, (_, i) => i);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= B.length; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[B.length];
}

// How many typos we forgive for a word of this length
export function tolerance(len) {
  if (len <= 3) return 0;
  if (len <= 7) return 1;
  return 2;
}

// Score (0..1) of how well the typed `token` matches one normalised `word`.
export function wordScore(token, word) {
  if (!token || !word) return 0;
  if (token === word) return 1;
  if (token.length >= 2 && word.startsWith(token)) return 0.9;
  if (token.length >= 3 && word.includes(token)) return 0.7;
  const tol = tolerance(token.length);
  if (tol > 0) {
    const d = editDistance(token, word, tol);
    if (d <= tol) return 1 - 0.25 * d;
    if (word.length > token.length) {
      const dp = editDistance(token, word.slice(0, token.length), tol);
      if (dp <= tol) return 0.8 - 0.2 * dp;
    }
  }
  return 0;
}

// Name equality that forgives small typos and word-order differences
export function sameName(a, b) {
  const A = normalizeText(a).split(" ").filter(Boolean).sort();
  const B = normalizeText(b).split(" ").filter(Boolean).sort();
  if (!A.length || !B.length) return false;
  if (A.join(" ") === B.join(" ")) return true;
  if (A.length !== B.length) return false;
  const used = new Set();
  let total = 0;
  for (const t of A) {
    let found = -1;
    let foundD = 0;
    for (let i = 0; i < B.length; i++) {
      if (used.has(i)) continue;
      const tol = tolerance(Math.max(t.length, B[i].length));
      const d = editDistance(t, B[i], tol);
      if (d <= tol) {
        found = i;
        foundD = d;
        break;
      }
    }
    if (found < 0) return false;
    used.add(found);
    total += foundD;
  }
  return total <= 2;
}

// ---------------------------------------------------------------------------
// Bangladeshi mobile numbers: valid form is 01XXXXXXXXX (11 digits, operator
// code 013-019). Input is normalised first: Bangla digits -> English, spaces /
// dashes / brackets removed, +880 / 880 -> 0.
// ---------------------------------------------------------------------------
export function normalizeMobile(raw) {
  const input = toEnglishDigits(raw).trim();
  if (!input) {
    return { input: "", value: "", digits: "", key: "", valid: false, empty: true, reason: "Mobile number is required" };
  }
  const stripped = input.replace(/[\s\-.()[\]{}]/g, "");
  let digits = stripped.replace(/^\+/, "");

  let reason = "";
  if (/\p{L}/u.test(digits)) reason = "Contains letters";
  else if (/\D/.test(digits)) reason = "Contains invalid characters (digits only)";

  if (!reason) {
    if (digits.startsWith("00880")) digits = digits.slice(2);
    if (digits.startsWith("880") && digits.length === 13) digits = "0" + digits.slice(3);

    const len = digits.length;
    if (len === 10 && digits.startsWith("1")) reason = "10 digits only — the leading 0 is missing";
    else if (len < 11) reason = `Only ${len} digit${len === 1 ? "" : "s"} — need 11 (01XXXXXXXXX)`;
    else if (len > 11) reason = `${len} digits — more than 11`;
    else if (!digits.startsWith("01")) reason = "Must start with 01";
    else if (!/^01[3-9]/.test(digits)) reason = "Operator code must be 013 to 019";
  }

  const valid = !reason;
  const onlyDigits = digits.replace(/\D/g, "");
  return {
    input,
    digits,
    value: valid ? digits : input, // what we store
    key: onlyDigits.length >= 10 ? onlyDigits.slice(-10) : onlyDigits, // for duplicate check / search
    valid,
    empty: false,
    reason,
  };
}
