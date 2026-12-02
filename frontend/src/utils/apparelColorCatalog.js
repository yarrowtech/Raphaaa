// A deterministic apparel-oriented palette. These are digital swatches for the
// storefront; physical production should continue to use the supplier/Pantone
// references stored on the product variant.
const TONAL_LABELS = [
  "Whisper",
  "Pale",
  "Pastel",
  "Soft",
  "Light",
  "Dusty",
  "Classic",
  "Rich",
  "Deep",
  "Dark",
  "Midnight",
  "Ink",
];

const NEUTRAL_LABELS = {
  White: ["Pure White", "Snow White", "Porcelain", "Pearl White", "Milk White", "Chalk White", "Soft White", "Ivory White", "Cloud White", "Bone White", "Antique White", "Winter White"],
  Cream: ["Vanilla Cream", "Buttercream", "Custard Cream", "Oat Cream", "Ecru", "Champagne Cream", "Natural Cream", "Almond Cream", "Biscuit Cream", "Warm Cream", "Vintage Cream", "Deep Cream"],
  Beige: ["Bare Beige", "Nude Beige", "Sand Beige", "Blush Beige", "Natural Beige", "Mushroom Beige", "Classic Beige", "Camel Beige", "Caramel Beige", "Taupe Beige", "Dark Taupe", "Cocoa Beige"],
  Grey: ["Pearl Grey", "Silver Grey", "Mist Grey", "Dove Grey", "Ash Grey", "Stone Grey", "Classic Grey", "Slate Grey", "Graphite Grey", "Charcoal Grey", "Gunmetal Grey", "Carbon Grey"],
  Black: ["Washed Black", "Faded Black", "Soft Black", "Smoky Black", "Vintage Black", "Coal Black", "Classic Black", "Jet Black", "Pitch Black", "Onyx Black", "Raven Black", "Absolute Black"],
  Metallic: ["Pearl Metallic", "Platinum", "Silver", "Pewter", "Steel", "Gunmetal", "Rose Gold", "Copper", "Bronze", "Antique Gold", "Gold", "Champagne Gold"],
};

// Each family intentionally has 12 steps so the catalog remains predictable
// and searchable while still offering substantially more choice than CSS names.
const PALETTES = {
  White: ["#FFFFFF", "#FDFDFD", "#FAFAF8", "#F8F7F2", "#F6F3EB", "#F4F1E8", "#F2F0EA", "#EEECE4", "#EAE8E0", "#E5E2D8", "#DED9CC", "#D5D0C4"],
  Cream: ["#FFFDF5", "#FFF9E8", "#FFF4D6", "#FCEEC8", "#F8E7BD", "#F3DEAD", "#EFD49A", "#E7C887", "#DDBA72", "#CDA75E", "#B88E49", "#9C7435"],
  Beige: ["#FBF7F0", "#F5EBDD", "#EEDFCB", "#E6D2B8", "#DCC5A6", "#D0B493", "#C2A27E", "#B18E69", "#9D7856", "#866247", "#6E4D39", "#563A2C"],
  Yellow: ["#FFFDEB", "#FFF9C9", "#FFF3A3", "#FDEB7B", "#F7DF54", "#EFD12F", "#E3BC16", "#CCA30B", "#AD8505", "#8B6904", "#674B03", "#463102"],
  Mustard: ["#FFF8DF", "#FAEDBC", "#F4DF93", "#EACD68", "#DDB844", "#CDA329", "#B88B17", "#9F7410", "#855D0B", "#6B4808", "#513505", "#392303"],
  Orange: ["#FFF4E8", "#FFE4C8", "#FFD19E", "#FFB970", "#F99B45", "#ED7D24", "#DB6214", "#C24A0C", "#A33808", "#812A06", "#5F1E04", "#421302"],
  Peach: ["#FFF5EF", "#FFE8DA", "#FFD8C2", "#FFC4A5", "#F9AB87", "#EE906D", "#DD7455", "#C65B42", "#A94734", "#863529", "#62251E", "#431714"],
  Coral: ["#FFF0EE", "#FFDAD5", "#FFC1B9", "#FFA298", "#F78378", "#E9665D", "#D34E48", "#BB3938", "#9E2A2D", "#7E2025", "#5C171C", "#3F0E13"],
  Red: ["#FFF0F1", "#FFD8DC", "#FFB8C0", "#FA929E", "#ED6878", "#DB4357", "#C6283E", "#AE1931", "#8E1228", "#700D20", "#520817", "#35040E"],
  Burgundy: ["#FBEFF2", "#F1D8DF", "#E3B7C3", "#D18E9F", "#B9657D", "#9E425E", "#832846", "#6D1836", "#58102B", "#440A21", "#310617", "#21030F"],
  Pink: ["#FFF1F7", "#FFDCEB", "#FFC1DC", "#FA9FC9", "#F278B3", "#E6519A", "#D43182", "#B91D6A", "#981553", "#781040", "#570A2D", "#39051C"],
  Rose: ["#FFF1F3", "#FFDDE2", "#FFC2CB", "#F8A0AE", "#EC7B8E", "#D95873", "#C13A5A", "#A42648", "#871C3B", "#69142F", "#4B0D21", "#310715"],
  Purple: ["#F9F2FF", "#EEDFFF", "#DFC4FC", "#CFA3F3", "#B77DE5", "#9C57D2", "#8137B9", "#69249E", "#531A81", "#401361", "#2E0D45", "#1D072D"],
  Lavender: ["#FAF5FF", "#F0E5FC", "#E4D2F5", "#D5B9EB", "#C29CDE", "#AA7BCB", "#915EB3", "#774596", "#603478", "#49275B", "#351B41", "#24112C"],
  Blue: ["#EFF7FF", "#D9EBFF", "#B8D9FF", "#8FC1FA", "#62A4EF", "#3985DC", "#2468C0", "#194F9F", "#133D7D", "#0E2D5D", "#091E40", "#051329"],
  Navy: ["#EEF3FA", "#D5E0F0", "#B1C5DF", "#87A5C9", "#607FAE", "#435F91", "#304875", "#22375F", "#192B4E", "#12213D", "#0C172C", "#070E1C"],
  Cyan: ["#ECFEFF", "#CFF9FC", "#A5EEF4", "#75DFE8", "#45CAD7", "#24ADBD", "#168D9E", "#116F7D", "#0E5864", "#0B424C", "#072F37", "#041E24"],
  Teal: ["#ECFBF8", "#D0F3EC", "#A8E7DC", "#79D5C8", "#4CBFAF", "#2AA395", "#19857A", "#126A62", "#0E544E", "#0A3F3B", "#072D2A", "#041C1A"],
  Green: ["#F0FAF2", "#D9F1DE", "#B8E3C2", "#8FD0A0", "#63B97C", "#3E9D5D", "#278047", "#1B6637", "#154F2C", "#103C22", "#0B2A18", "#061B0F"],
  Olive: ["#F7F8EC", "#ECEFCF", "#DCE2A8", "#C8D07D", "#AEB756", "#929A38", "#767D26", "#5E641C", "#4A4F17", "#383C12", "#282B0D", "#1A1C08"],
  Brown: ["#FBF5F0", "#F1E2D7", "#E2C9B8", "#CFAB94", "#B8876C", "#9C664D", "#804B37", "#673928", "#512C20", "#3E2118", "#2B1711", "#1C0E0A"],
  Grey: ["#F7F7F6", "#EDEDEB", "#DDDDDA", "#C9CAC6", "#ADB0AB", "#90948E", "#747873", "#5B5F5B", "#474A47", "#343735", "#232524", "#151716"],
  Black: ["#5A5A58", "#4D4D4B", "#41413F", "#363634", "#2C2C2A", "#242422", "#1C1C1B", "#161615", "#10100F", "#0B0B0A", "#060606", "#000000"],
  Metallic: ["#F3F0E8", "#D9DADD", "#BEC2C7", "#9DA3AA", "#7F858B", "#62676D", "#B76E79", "#B87333", "#967444", "#A67C00", "#D4AF37", "#D8C39A"],
};

export const COLOR_FAMILIES = Object.keys(PALETTES);

export const APPAREL_COLOR_OPTIONS = Object.entries(PALETTES).flatMap(([family, colors]) =>
  colors.map((value, index) => ({
    value,
    family,
    label: NEUTRAL_LABELS[family]?.[index] || `${TONAL_LABELS[index]} ${family}`,
    source: "apparel",
  }))
);

