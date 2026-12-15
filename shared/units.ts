export type UnitSystem = "original" | "imperial" | "metric";

const UNICODE_FRACTIONS: Record<string, number> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅐": 1 / 7,
  "⅑": 1 / 9,
  "⅒": 0.1,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅕": 0.2,
  "⅖": 0.4,
  "⅗": 0.6,
  "⅘": 0.8,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};

const FRACTION_DISPLAY: Array<[number, string]> = [
  [0.125, "⅛"],
  [0.2, "⅕"],
  [0.25, "¼"],
  [1 / 3, "⅓"],
  [0.375, "⅜"],
  [0.4, "⅖"],
  [0.5, "½"],
  [0.6, "⅗"],
  [0.625, "⅝"],
  [2 / 3, "⅔"],
  [0.75, "¾"],
  [0.8, "⅘"],
  [0.875, "⅞"],
];

interface UnitConversion {
  system: "imperial" | "metric";
  kind: "volume" | "weight" | "temp";
  toBase: number;
  targetUnit: string;
  targetFactor: number; // divide base by this to get targetUnit
}

// Base units: volume -> ml, weight -> g
const UNIT_MAP: Record<string, UnitConversion> = {
  tsp: { system: "imperial", kind: "volume", toBase: 4.92892, targetUnit: "ml", targetFactor: 1 },
  teaspoon: { system: "imperial", kind: "volume", toBase: 4.92892, targetUnit: "ml", targetFactor: 1 },
  teaspoons: { system: "imperial", kind: "volume", toBase: 4.92892, targetUnit: "ml", targetFactor: 1 },
  tbsp: { system: "imperial", kind: "volume", toBase: 14.7868, targetUnit: "ml", targetFactor: 1 },
  tablespoon: { system: "imperial", kind: "volume", toBase: 14.7868, targetUnit: "ml", targetFactor: 1 },
  tablespoons: { system: "imperial", kind: "volume", toBase: 14.7868, targetUnit: "ml", targetFactor: 1 },
  cup: { system: "imperial", kind: "volume", toBase: 236.588, targetUnit: "ml", targetFactor: 1 },
  cups: { system: "imperial", kind: "volume", toBase: 236.588, targetUnit: "ml", targetFactor: 1 },
  "fl oz": { system: "imperial", kind: "volume", toBase: 29.5735, targetUnit: "ml", targetFactor: 1 },
  pint: { system: "imperial", kind: "volume", toBase: 473.176, targetUnit: "ml", targetFactor: 1 },
  pints: { system: "imperial", kind: "volume", toBase: 473.176, targetUnit: "ml", targetFactor: 1 },
  quart: { system: "imperial", kind: "volume", toBase: 946.353, targetUnit: "l", targetFactor: 1000 },
  quarts: { system: "imperial", kind: "volume", toBase: 946.353, targetUnit: "l", targetFactor: 1000 },
  gallon: { system: "imperial", kind: "volume", toBase: 3785.41, targetUnit: "l", targetFactor: 1000 },
  gallons: { system: "imperial", kind: "volume", toBase: 3785.41, targetUnit: "l", targetFactor: 1000 },
  oz: { system: "imperial", kind: "weight", toBase: 28.3495, targetUnit: "g", targetFactor: 1 },
  ounce: { system: "imperial", kind: "weight", toBase: 28.3495, targetUnit: "g", targetFactor: 1 },
  ounces: { system: "imperial", kind: "weight", toBase: 28.3495, targetUnit: "g", targetFactor: 1 },
  lb: { system: "imperial", kind: "weight", toBase: 453.592, targetUnit: "g", targetFactor: 1 },
  lbs: { system: "imperial", kind: "weight", toBase: 453.592, targetUnit: "g", targetFactor: 1 },
  pound: { system: "imperial", kind: "weight", toBase: 453.592, targetUnit: "g", targetFactor: 1 },
  pounds: { system: "imperial", kind: "weight", toBase: 453.592, targetUnit: "g", targetFactor: 1 },

  ml: { system: "metric", kind: "volume", toBase: 1, targetUnit: "tbsp", targetFactor: 14.7868 },
  milliliter: { system: "metric", kind: "volume", toBase: 1, targetUnit: "tbsp", targetFactor: 14.7868 },
  milliliters: { system: "metric", kind: "volume", toBase: 1, targetUnit: "tbsp", targetFactor: 14.7868 },
  l: { system: "metric", kind: "volume", toBase: 1000, targetUnit: "cups", targetFactor: 236.588 },
  liter: { system: "metric", kind: "volume", toBase: 1000, targetUnit: "cups", targetFactor: 236.588 },
  liters: { system: "metric", kind: "volume", toBase: 1000, targetUnit: "cups", targetFactor: 236.588 },
  g: { system: "metric", kind: "weight", toBase: 1, targetUnit: "oz", targetFactor: 28.3495 },
  gram: { system: "metric", kind: "weight", toBase: 1, targetUnit: "oz", targetFactor: 28.3495 },
  grams: { system: "metric", kind: "weight", toBase: 1, targetUnit: "oz", targetFactor: 28.3495 },
  kg: { system: "metric", kind: "weight", toBase: 1000, targetUnit: "lbs", targetFactor: 453.592 },
  kilogram: { system: "metric", kind: "weight", toBase: 1000, targetUnit: "lbs", targetFactor: 453.592 },
  kilograms: { system: "metric", kind: "weight", toBase: 1000, targetUnit: "lbs", targetFactor: 453.592 },
};

export function parseNumericToken(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;
  for (const [glyph, val] of Object.entries(UNICODE_FRACTIONS)) {
    if (s.includes(glyph)) {
      const prefix = s.replace(glyph, "").trim();
      const whole = prefix ? Number(prefix) : 0;
      return Number.isFinite(whole) ? whole + val : null;
    }
  }
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const denom = Number(mixed[3]);
    return denom ? Number(mixed[1]) + Number(mixed[2]) / denom : null;
  }
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) {
    const denom = Number(frac[2]);
    return denom ? Number(frac[1]) / denom : null;
  }
  const num = Number(s);
  return Number.isFinite(num) ? num : null;
}

export function formatQuantity(val: number, preferFractions = true): string {
  if (!Number.isFinite(val)) return "";
  if (val <= 0) return "0";
  if (!preferFractions) {
    return Number(val.toFixed(2)).toString();
  }
  const whole = Math.floor(val);
  const rem = val - whole;
  if (rem < 0.04) return String(whole);
  if (rem > 0.96) return String(whole + 1);

  for (const [fracVal, glyph] of FRACTION_DISPLAY) {
    if (Math.abs(rem - fracVal) < 0.04) {
      return whole > 0 ? `${whole} ${glyph}` : glyph;
    }
  }
  return Number(val.toFixed(2)).toString();
}

function convertMeasurement(
  qty: number,
  unitRaw: string,
  targetSystem: UnitSystem
): { qty: number; unit: string } {
  if (targetSystem === "original") return { qty, unit: unitRaw };
  const key = unitRaw.toLowerCase();
  const info = UNIT_MAP[key];
  if (!info || info.system === targetSystem) {
    return { qty, unit: unitRaw };
  }
  const baseVal = qty * info.toBase;
  if (targetSystem === "metric") {
    if (info.kind === "volume") {
      return baseVal >= 1000
        ? { qty: baseVal / 1000, unit: "L" }
        : { qty: Math.round(baseVal), unit: "ml" };
    }
    return baseVal >= 1000
      ? { qty: baseVal / 1000, unit: "kg" }
      : { qty: Math.round(baseVal), unit: "g" };
  } else {
    // imperial
    if (info.kind === "volume") {
      return baseVal >= 200
        ? { qty: baseVal / 236.588, unit: "cups" }
        : { qty: baseVal / 14.7868, unit: "tbsp" };
    }
    return baseVal >= 450
      ? { qty: baseVal / 453.592, unit: "lbs" }
      : { qty: baseVal / 28.3495, unit: "oz" };
  }
}

export function scaleAndConvertIngredientLine(
  line: string,
  scale: number,
  unitSystem: UnitSystem,
  preferFractions = true
): string {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("[") || trimmed.startsWith("#")) return line;

  const qtyPattern =
    /^((?:\d+\s+\d+\/\d+)|(?:\d+\/\d+)|(?:\d+(?:\.\d+)?[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]?)|[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])(?:\s*[-–to]+\s*((?:\d+\s+\d+\/\d+)|(?:\d+\/\d+)|(?:\d+(?:\.\d+)?[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]?)|[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]))?\s*(.*)$/;

  const match = trimmed.match(qtyPattern);
  if (!match) return line;

  const q1 = parseNumericToken(match[1]);
  if (q1 === null) return line;
  const q2 = match[2] ? parseNumericToken(match[2]) : null;
  let rest = match[3] || "";

  const unitMatch = rest.match(
    /^(fl oz|teaspoons?|tablespoons?|cups?|pints?|quarts?|gallons?|ounces?|pounds?|milliliters?|liters?|kilograms?|grams?|tbsp|tsp|oz|lbs?|ml|kg|g|l)\b\.?\s*(.*)$/i
  );

  let unit = unitMatch ? unitMatch[1] : "";
  if (unitMatch) rest = unitMatch[2] || "";

  const s1 = q1 * scale;
  const s2 = q2 !== null ? q2 * scale : null;

  if (unit && unitSystem !== "original") {
    const c1 = convertMeasurement(s1, unit, unitSystem);
    const c2 = s2 !== null ? convertMeasurement(s2, unit, unitSystem) : null;
    const formattedQty =
      c2 !== null
        ? `${formatQuantity(c1.qty, unitSystem === "imperial" && preferFractions)}-${formatQuantity(c2.qty, unitSystem === "imperial" && preferFractions)}`
        : formatQuantity(c1.qty, unitSystem === "imperial" && preferFractions);
    return `${formattedQty} ${c1.unit}${rest ? " " + rest : ""}`;
  }

  const formattedQty =
    s2 !== null
      ? `${formatQuantity(s1, preferFractions)}-${formatQuantity(s2, preferFractions)}`
      : formatQuantity(s1, preferFractions);
  return `${formattedQty}${unit ? " " + unit : ""}${rest ? " " + rest : ""}`;
}

export function convertInstructionTemperatures(
  text: string,
  unitSystem: UnitSystem
): string {
  if (unitSystem === "original") return text;
  if (unitSystem === "metric") {
    return text.replace(/(\d{2,3})\s*°?\s*(?:F|fahrenheit)\b/gi, (_, f) => {
      const c = Math.round(((Number(f) - 32) * 5) / 9 / 5) * 5;
      return `${c}°C`;
    });
  }
  return text.replace(/(\d{2,3})\s*°?\s*(?:C|celsius)\b/gi, (_, c) => {
    const f = Math.round(((Number(c) * 9) / 5 + 32) / 5) * 5;
    return `${f}°F`;
  });
}

export interface DetectedTimer {
  label: string;
  seconds: number;
}

export function extractTimersFromText(text: string): DetectedTimer[] {
  const timers: DetectedTimer[] = [];
  const regex = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    let seconds = 0;
    if (unit.startsWith("h")) seconds = Math.round(val * 3600);
    else if (unit.startsWith("m")) seconds = Math.round(val * 60);
    else seconds = Math.round(val);
    if (seconds > 0) {
      timers.push({ label: m[0], seconds });
    }
  }
  return timers;
}

export function parseIngredientLines(ingredientsText: string): Array<{
  raw: string;
  isHeader: boolean;
  name: string;
  quantityText: string;
}> {
  return ingredientsText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((raw) => {
      if ((raw.startsWith("[") && raw.endsWith("]")) || raw.startsWith("#")) {
        return {
          raw,
          isHeader: true,
          name: raw.replace(/^\[|\]$/g, "").replace(/^#+\s*/, "").trim(),
          quantityText: "",
        };
      }
      const m = raw.match(
        /^((?:(?:\d+\s+\d+\/\d+)|(?:\d+\/\d+)|(?:\d+(?:\.\d+)?)|[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])(?:\s*[-–to]+\s*(?:\d+(?:\.\d+)?|\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞]))?\s*(?:fl oz|teaspoons?|tablespoons?|cups?|pints?|quarts?|gallons?|ounces?|pounds?|milliliters?|liters?|kilograms?|grams?|tbsp|tsp|oz|lbs?|ml|kg|g|l|cloves?|cans?|packages?|slices?|pinch(?:es)?|dash(?:es)?|bunches?|heads?|sprigs?|stalks?)?\.?)\s+(.+)$/i
      );
      if (m) {
        return {
          raw,
          isHeader: false,
          quantityText: m[1].trim(),
          name: cleanIngredientName(m[2]),
        };
      }
      return {
        raw,
        isHeader: false,
        quantityText: "",
        name: cleanIngredientName(raw),
      };
    });
}

export function cleanIngredientName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "")
    .split(",")[0]
    .replace(/\b(chopped|diced|minced|sliced|grated|shredded|fresh|optional|to taste|finely|roughly|melted|softened|divided)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}
