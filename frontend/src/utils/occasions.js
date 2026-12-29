/* "Shop by Occasion": products carry no occasion, so each one is a set of
   categories. `cover` picks the category whose newest photo is shown. */
export const OCCASIONS = [
  { label: "Casual Wear", cover: "Casual Digital Printed Shirt", categories: ["T-Shirt", "Casual Shirt", "Casual Digital Printed Shirt", "Casual Printed Shirt", "Boxy Digital Printed Shirt", "Boxy Printed Shirt", "Casual Frill Shirt", "Crop Top", "Crop Shirt"] },
  { label: "Party Wear", cover: "Dress", categories: ["Dress", "Short sleeve dress", "Top", "Short Sleeve Top"] },
  { label: "Festive Wear", cover: "Mens Ethnics", categories: ["Mens Ethnics", "Long Kurti", "Short Kurti", "Tunic", "Full Sleeve Tunic"] },
  { label: "Office Wear", cover: "Shirt", categories: ["Shirt", "Full Sleeve Shirt"] },
];

// What "View All" opens: every occasion together.
export const ALL_OCCASIONS = { label: "Shop by Occasion", categories: OCCASIONS.flatMap((o) => o.categories) };

export const occasionCategories = ({ categories }) => categories.join(",");

export const occasionUrl = (occasion) => `/collections/all?category=${encodeURIComponent(occasionCategories(occasion))}`;

// "Party Wear" for that occasion's category filter, else undefined.
export const occasionLabel = (category) => [ALL_OCCASIONS, ...OCCASIONS].find((o) => occasionCategories(o) === category)?.label;
