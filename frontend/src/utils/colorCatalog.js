import { APPAREL_COLOR_OPTIONS, COLOR_FAMILIES } from "./apparelColorCatalog.js";

const NAMED_COLORS = [
  "AliceBlue",
  "AntiqueWhite",
  "Aqua",
  "Aquamarine",
  "Azure",
  "Beige",
  "Bisque",
  "Black",
  "BlanchedAlmond",
  "Blue",
  "BlueViolet",
  "Brown",
  "BurlyWood",
  "CadetBlue",
  "Chartreuse",
  "Chocolate",
  "Coral",
  "CornflowerBlue",
  "Cornsilk",
  "Crimson",
  "Cyan",
  "DarkBlue",
  "DarkCyan",
  "DarkGoldenRod",
  "DarkGray",
  "DarkGrey",
  "DarkGreen",
  "DarkKhaki",
  "DarkMagenta",
  "DarkOliveGreen",
  "DarkOrange",
  "DarkOrchid",
  "DarkRed",
  "DarkSalmon",
  "DarkSeaGreen",
  "DarkSlateBlue",
  "DarkSlateGray",
  "DarkSlateGrey",
  "DarkTurquoise",
  "DarkViolet",
  "DeepPink",
  "DeepSkyBlue",
  "DimGray",
  "DimGrey",
  "DodgerBlue",
  "FireBrick",
  "FloralWhite",
  "ForestGreen",
  "Fuchsia",
  "Gainsboro",
  "GhostWhite",
  "Gold",
  "GoldenRod",
  "Gray",
  "Grey",
  "Green",
  "GreenYellow",
  "HoneyDew",
  "HotPink",
  "IndianRed",
  "Indigo",
  "Ivory",
  "Khaki",
  "Lavender",
  "LavenderBlush",
  "LawnGreen",
  "LemonChiffon",
  "LightBlue",
  "LightCoral",
  "LightCyan",
  "LightGoldenRodYellow",
  "LightGray",
  "LightGrey",
  "LightGreen",
  "LightPink",
  "LightSalmon",
  "LightSeaGreen",
  "LightSkyBlue",
  "LightSlateGray",
  "LightSlateGrey",
  "LightSteelBlue",
  "LightYellow",
  "Lime",
  "LimeGreen",
  "Linen",
  "Magenta",
  "Maroon",
  "MediumAquaMarine",
  "MediumBlue",
  "MediumOrchid",
  "MediumPurple",
  "MediumSeaGreen",
  "MediumSlateBlue",
  "MediumSpringGreen",
  "MediumTurquoise",
  "MediumVioletRed",
  "MidnightBlue",
  "MintCream",
  "MistyRose",
  "Moccasin",
  "NavajoWhite",
  "Navy",
  "OldLace",
  "Olive",
  "OliveDrab",
  "Orange",
  "OrangeRed",
  "Orchid",
  "PaleGoldenRod",
  "PaleGreen",
  "PaleTurquoise",
  "PaleVioletRed",
  "PapayaWhip",
  "PeachPuff",
  "Peru",
  "Pink",
  "Plum",
  "PowderBlue",
  "Purple",
  "RebeccaPurple",
  "Red",
  "RosyBrown",
  "RoyalBlue",
  "SaddleBrown",
  "Salmon",
  "SandyBrown",
  "SeaGreen",
  "SeaShell",
  "Sienna",
  "Silver",
  "SkyBlue",
  "SlateBlue",
  "SlateGray",
  "SlateGrey",
  "Snow",
  "SpringGreen",
  "SteelBlue",
  "Tan",
  "Teal",
  "Thistle",
  "Tomato",
  "Turquoise",
  "Violet",
  "Wheat",
  "White",
  "WhiteSmoke",
  "Yellow",
  "YellowGreen",
];

const hexToRgb = (hex) => {
  let value = hex.replace("#", "");
  if (value.length === 3 || value.length === 4) {
    value = value
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const int = parseInt(value.slice(0, 6), 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
};

let namedColorRgbCache = null;

const getNamedColorRgbMap = () => {
  if (namedColorRgbCache) return namedColorRgbCache;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  namedColorRgbCache = NAMED_COLORS.map((name) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = name;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return { name, rgb: [r, g, b] };
  });
  return namedColorRgbCache;
};

export const nearestColorName = (hex) => {
  const map = getNamedColorRgbMap();
  if (!map) return null;
  if (!/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return null;
  const [r, g, b] = hexToRgb(hex);
  let closest = null;
  let closestDistance = Infinity;
  for (const entry of map) {
    const [er, eg, eb] = entry.rgb;
    const distance = (r - er) ** 2 + (g - eg) ** 2 + (b - eb) ** 2;
    if (distance < closestDistance) {
      closestDistance = distance;
      closest = entry.name;
    }
  }
  return closest;
};

export const prettyColorLabel = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.startsWith("#")) {
    const nearest = nearestColorName(text);
    return nearest ? prettyColorLabel(nearest) : text.toUpperCase();
  }
  return text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

export const displayColorName = (colorName, color) => {
  const name = String(colorName || "").trim();
  if (name && !name.startsWith("#")) return name;
  if (name.startsWith("#")) return prettyColorLabel(name);
  return prettyColorLabel(color);
};

export const createColorOption = (value) => {
  const normalized = String(value || "").trim();
  return {
    value: normalized,
    label: prettyColorLabel(normalized),
  };
};

const CSS_COLOR_OPTIONS = NAMED_COLORS.map((value) => ({
  ...createColorOption(value),
  family: "CSS Standard",
  source: "css",
}));

// Apparel shades come first in the admin picker; the original CSS catalog is
// retained for backward compatibility with existing products.
export const COLOR_OPTIONS = [...APPAREL_COLOR_OPTIONS, ...CSS_COLOR_OPTIONS];
export { COLOR_FAMILIES };

export const findColorOption = (value, options = COLOR_OPTIONS) => {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized) return null;
  return options.find((option) => option.value.trim().toLowerCase() === normalized) || null;
};

export const colorFilterOption = (candidate, input) => {
  const search = String(input || "").trim().toLowerCase();
  if (!search) return true;
  return (
    String(candidate.label || "").toLowerCase().includes(search) ||
    String(candidate.value || "").toLowerCase().includes(search) ||
    String(candidate.data?.family || "").toLowerCase().includes(search)
  );
};

export const inferColorFamily = (value) => {
  const normalized = String(value || "").trim();
  if (!normalized) return "";
  const exact = COLOR_OPTIONS.find(
    (option) => option.value.toLowerCase() === normalized.toLowerCase() && option.family !== "CSS Standard"
  );
  if (exact) return exact.family;

  if (!normalized.startsWith("#")) {
    const key = prettyColorLabel(normalized).toLowerCase();
    const namedFamilies = [
      "White", "Cream", "Beige", "Yellow", "Mustard", "Orange", "Peach", "Coral",
      "Red", "Burgundy", "Pink", "Rose", "Purple", "Lavender", "Blue", "Navy",
      "Cyan", "Teal", "Green", "Olive", "Brown", "Grey", "Black", "Metallic",
    ];
    return namedFamilies.find((family) => key.includes(family.toLowerCase())) || "Other";
  }

  const [r, g, b] = hexToRgb(normalized);
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lightness = (max + min) / 2;
  const delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  if (saturation < 0.1) return lightness > 0.92 ? "White" : lightness < 0.12 ? "Black" : "Grey";

  let hue = 0;
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  if (max === rn) hue = 60 * (((gn - bn) / delta) % 6);
  else if (max === gn) hue = 60 * ((bn - rn) / delta + 2);
  else hue = 60 * ((rn - gn) / delta + 4);
  if (hue < 0) hue += 360;

  if (hue < 12 || hue >= 348) return lightness < 0.32 ? "Burgundy" : "Red";
  if (hue < 28) return lightness > 0.72 ? "Peach" : lightness < 0.35 ? "Brown" : "Orange";
  if (hue < 48) return lightness < 0.45 ? "Mustard" : "Yellow";
  if (hue < 72) return lightness < 0.42 ? "Olive" : "Yellow";
  if (hue < 165) return lightness < 0.38 ? "Olive" : "Green";
  if (hue < 195) return "Teal";
  if (hue < 215) return "Cyan";
  if (hue < 255) return lightness < 0.32 ? "Navy" : "Blue";
  if (hue < 285) return lightness > 0.72 ? "Lavender" : "Purple";
  if (hue < 325) return lightness > 0.65 ? "Pink" : "Purple";
  return lightness > 0.65 ? "Rose" : "Pink";
};

export const isValidCssColor = (value) => {
  const normalized = String(value || "").trim();
  if (!normalized) return false;
  if (normalized.startsWith("#")) {
    return /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(normalized);
  }
  if (typeof document === "undefined") return true;
  const element = document.createElement("span");
  element.style.color = "";
  element.style.color = normalized;
  return Boolean(element.style.color);
};
