import { CLASSES } from "@/lib/constants";
import { toEnglishDigits } from "@/lib/textUtils";

const ROMAN = ["KG", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const WORDS = {
  kindergarten: "KG", kg: "KG",
  one: "I", two: "II", three: "III", four: "IV", five: "V", six: "VI",
  seven: "VII", eight: "VIII", nine: "IX", ten: "X", eleven: "XI", twelve: "XII",
};

// Turns whatever a source file / old record holds for "class" into one of the
// CLASSES options ("kG", "Class 6", "six", "6th", "০৬", "viii" ...). Returns ""
// when it cannot be matched so the form can show a "Class not found" state.
export function normalizeClass(raw) {
  let s = toEnglishDigits(raw).trim().toLowerCase();
  if (!s) return "";
  s = s.replace(/\b(class|std|standard|grade|cls)\b\.?/g, "").replace(/[\s._-]+/g, "").replace(/(st|nd|rd|th)$/, "");
  if (!s) return "";
  const direct = CLASSES.find((c) => c.toLowerCase() === s);
  if (direct) return direct;
  if (WORDS[s]) return WORDS[s];
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    if (n >= 1 && n <= 12) return ROMAN[n];
  }
  return "";
}
