// Backend counterpart of frontend/src/utils/colorCatalog.js — used to canonicalize
// product color values (named colors or hex codes) so that near-duplicate values
// (different hex codes, inconsistent casing, etc.) are grouped as the same color
// everywhere colors are faceted or filtered.

const NAMED_COLOR_HEX = {
  aliceblue: "#F0F8FF", antiquewhite: "#FAEBD7", aqua: "#00FFFF", aquamarine: "#7FFFD4",
  azure: "#F0FFFF", beige: "#F5F5DC", bisque: "#FFE4C4", black: "#000000",
  blanchedalmond: "#FFEBCD", blue: "#0000FF", blueviolet: "#8A2BE2", brown: "#A52A2A",
  burlywood: "#DEB887", cadetblue: "#5F9EA0", chartreuse: "#7FFF00", chocolate: "#D2691E",
  coral: "#FF7F50", cornflowerblue: "#6495ED", cornsilk: "#FFF8DC", crimson: "#DC143C",
  cyan: "#00FFFF", darkblue: "#00008B", darkcyan: "#008B8B", darkgoldenrod: "#B8860B",
  darkgray: "#A9A9A9", darkgrey: "#A9A9A9", darkgreen: "#006400", darkkhaki: "#BDB76B",
  darkmagenta: "#8B008B", darkolivegreen: "#556B2F", darkorange: "#FF8C00", darkorchid: "#9932CC",
  darkred: "#8B0000", darksalmon: "#E9967A", darkseagreen: "#8FBC8F", darkslateblue: "#483D8B",
  darkslategray: "#2F4F4F", darkslategrey: "#2F4F4F", darkturquoise: "#00CED1", darkviolet: "#9400D3",
  deeppink: "#FF1493", deepskyblue: "#00BFFF", dimgray: "#696969", dimgrey: "#696969",
  dodgerblue: "#1E90FF", firebrick: "#B22222", floralwhite: "#FFFAF0", forestgreen: "#228B22",
  fuchsia: "#FF00FF", gainsboro: "#DCDCDC", ghostwhite: "#F8F8FF", gold: "#FFD700",
  goldenrod: "#DAA520", gray: "#808080", grey: "#808080", green: "#008000",
  greenyellow: "#ADFF2F", honeydew: "#F0FFF0", hotpink: "#FF69B4", indianred: "#CD5C5C",
  indigo: "#4B0082", ivory: "#FFFFF0", khaki: "#F0E68C", lavender: "#E6E6FA",
  lavenderblush: "#FFF0F5", lawngreen: "#7CFC00", lemonchiffon: "#FFFACD", lightblue: "#ADD8E6",
  lightcoral: "#F08080", lightcyan: "#E0FFFF", lightgoldenrodyellow: "#FAFAD2", lightgray: "#D3D3D3",
  lightgrey: "#D3D3D3", lightgreen: "#90EE90", lightpink: "#FFB6C1", lightsalmon: "#FFA07A",
  lightseagreen: "#20B2AA", lightskyblue: "#87CEFA", lightslategray: "#778899", lightslategrey: "#778899",
  lightsteelblue: "#B0C4DE", lightyellow: "#FFFFE0", lime: "#00FF00", limegreen: "#32CD32",
  linen: "#FAF0E6", magenta: "#FF00FF", maroon: "#800000", mediumaquamarine: "#66CDAA",
  mediumblue: "#0000CD", mediumorchid: "#BA55D3", mediumpurple: "#9370DB", mediumseagreen: "#3CB371",
  mediumslateblue: "#7B68EE", mediumspringgreen: "#00FA9A", mediumturquoise: "#48D1CC", mediumvioletred: "#C71585",
  midnightblue: "#191970", mintcream: "#F5FFFA", mistyrose: "#FFE4E1", moccasin: "#FFE4B5",
  navajowhite: "#FFDEAD", navy: "#000080", oldlace: "#FDF5E6", olive: "#808000",
  olivedrab: "#6B8E23", orange: "#FFA500", orangered: "#FF4500", orchid: "#DA70D6",
  palegoldenrod: "#EEE8AA", palegreen: "#98FB98", paleturquoise: "#AFEEEE", palevioletred: "#DB7093",
  papayawhip: "#FFEFD5", peachpuff: "#FFDAB9", peru: "#CD853F", pink: "#FFC0CB",
  plum: "#DDA0DD", powderblue: "#B0E0E6", purple: "#800080", rebeccapurple: "#663399",
  red: "#FF0000", rosybrown: "#BC8F8F", royalblue: "#4169E1", saddlebrown: "#8B4513",
  salmon: "#FA8072", sandybrown: "#F4A460", seagreen: "#2E8B57", seashell: "#FFF5EE",
  sienna: "#A0522D", silver: "#C0C0C0", skyblue: "#87CEEB", slateblue: "#6A5ACD",
  slategray: "#708090", slategrey: "#708090", snow: "#FFFAFA", springgreen: "#00FF7F",
  steelblue: "#4682B4", tan: "#D2B48C", teal: "#008080", thistle: "#D8BFD8",
  tomato: "#FF6347", turquoise: "#40E0D0", violet: "#EE82EE", wheat: "#F5DEB3",
  white: "#FFFFFF", whitesmoke: "#F5F5F5", yellow: "#FFFF00", yellowgreen: "#9ACD32",
};

// Canonical display casing, keyed by lowercase name — kept in sync with
// frontend/src/utils/colorCatalog.js's NAMED_COLORS list.
const CANONICAL_CASING = Object.keys(NAMED_COLOR_HEX).reduce((acc, lower) => {
  acc[lower] = lower.replace(/^[a-z]/, (c) => c.toUpperCase());
  return acc;
}, {});
// A few names have internal capitals (e.g. "DarkGoldenRod") — fix those explicitly.
Object.assign(CANONICAL_CASING, {
  blanchedalmond: "BlanchedAlmond", blueviolet: "BlueViolet", burlywood: "BurlyWood",
  cadetblue: "CadetBlue", cornflowerblue: "CornflowerBlue", darkblue: "DarkBlue",
  darkcyan: "DarkCyan", darkgoldenrod: "DarkGoldenRod", darkgray: "DarkGray", darkgrey: "DarkGrey",
  darkgreen: "DarkGreen", darkkhaki: "DarkKhaki", darkmagenta: "DarkMagenta",
  darkolivegreen: "DarkOliveGreen", darkorange: "DarkOrange", darkorchid: "DarkOrchid",
  darkred: "DarkRed", darksalmon: "DarkSalmon", darkseagreen: "DarkSeaGreen",
  darkslateblue: "DarkSlateBlue", darkslategray: "DarkSlateGray", darkslategrey: "DarkSlateGrey",
  darkturquoise: "DarkTurquoise", darkviolet: "DarkViolet", deeppink: "DeepPink",
  deepskyblue: "DeepSkyBlue", dimgray: "DimGray", dimgrey: "DimGrey", dodgerblue: "DodgerBlue",
  firebrick: "FireBrick", floralwhite: "FloralWhite", forestgreen: "ForestGreen",
  ghostwhite: "GhostWhite", goldenrod: "GoldenRod", greenyellow: "GreenYellow",
  honeydew: "HoneyDew", hotpink: "HotPink", indianred: "IndianRed", lavenderblush: "LavenderBlush",
  lawngreen: "LawnGreen", lemonchiffon: "LemonChiffon", lightblue: "LightBlue",
  lightcoral: "LightCoral", lightcyan: "LightCyan", lightgoldenrodyellow: "LightGoldenRodYellow",
  lightgray: "LightGray", lightgrey: "LightGrey", lightgreen: "LightGreen", lightpink: "LightPink",
  lightsalmon: "LightSalmon", lightseagreen: "LightSeaGreen", lightskyblue: "LightSkyBlue",
  lightslategray: "LightSlateGray", lightslategrey: "LightSlateGrey", lightsteelblue: "LightSteelBlue",
  lightyellow: "LightYellow", limegreen: "LimeGreen", mediumaquamarine: "MediumAquaMarine",
  mediumblue: "MediumBlue", mediumorchid: "MediumOrchid", mediumpurple: "MediumPurple",
  mediumseagreen: "MediumSeaGreen", mediumslateblue: "MediumSlateBlue", mediumspringgreen: "MediumSpringGreen",
  mediumturquoise: "MediumTurquoise", mediumvioletred: "MediumVioletRed", midnightblue: "MidnightBlue",
  mintcream: "MintCream", mistyrose: "MistyRose", navajowhite: "NavajoWhite", oldlace: "OldLace",
  olivedrab: "OliveDrab", orangered: "OrangeRed", palegoldenrod: "PaleGoldenRod",
  palegreen: "PaleGreen", paleturquoise: "PaleTurquoise", palevioletred: "PaleVioletRed",
  papayawhip: "PapayaWhip", peachpuff: "PeachPuff", powderblue: "PowderBlue",
  rebeccapurple: "RebeccaPurple", rosybrown: "RosyBrown", royalblue: "RoyalBlue",
  saddlebrown: "SaddleBrown", sandybrown: "SandyBrown", seagreen: "SeaGreen", seashell: "SeaShell",
  skyblue: "SkyBlue", slateblue: "SlateBlue", slategray: "SlateGray", slategrey: "SlateGrey",
  springgreen: "SpringGreen", steelblue: "SteelBlue", whitesmoke: "WhiteSmoke",
  yellowgreen: "YellowGreen",
});

const hexToRgb = (hex) => {
  let value = hex.replace("#", "");
  if (value.length === 3 || value.length === 4) {
    value = value.split("").map((c) => c + c).join("");
  }
  const int = parseInt(value.slice(0, 6), 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
};

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const nearestColorName = (hex) => {
  if (!HEX_RE.test(hex)) return null;
  const [r, g, b] = hexToRgb(hex);
  let closest = null;
  let closestDistance = Infinity;
  for (const [lower, namedHex] of Object.entries(NAMED_COLOR_HEX)) {
    const [nr, ng, nb] = hexToRgb(namedHex);
    const distance = (r - nr) ** 2 + (g - ng) ** 2 + (b - nb) ** 2;
    if (distance < closestDistance) {
      closestDistance = distance;
      closest = lower;
    }
  }
  return closest ? CANONICAL_CASING[closest] : null;
};

// Collapses a raw stored color value (hex code or named color, any casing) down
// to the canonical name used for grouping/display. Unknown, non-hex values are
// trimmed but otherwise left as-is.
const canonicalColorName = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.startsWith("#")) {
    return nearestColorName(text) || text.toUpperCase();
  }
  const lower = text.toLowerCase();
  return CANONICAL_CASING[lower] || text;
};

module.exports = { canonicalColorName, nearestColorName };
