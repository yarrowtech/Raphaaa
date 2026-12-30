/**
 * Demo product with sample reviews and photos, for checking the product page.
 * It is unpublished: it stays out of every list, search and the sitemap, and
 * opens only through its direct link.
 *
 *   node scripts/demoProduct.js            # dry run (shows what exists)
 *   node scripts/demoProduct.js --apply    # create it
 *   node scripts/demoProduct.js --remove   # delete the product, its reviews, the demo user and the photo copies
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const crypto = require("crypto");
const mongoose = require("mongoose");
const cloudinary = require("../config/cloudinary");
const Product = require("../models/Product");
const Review = require("../models/Review");
const User = require("../models/User");

const SKU = "DEMO-TEE-001";
const USER_NAME = "Demo Reviewer (sample)";
const FOLDER = "demo-product";
const CDN = "https://res.cloudinary.com/dqj64anbj/image/upload/";
const PHOTOS = {
  White: ["v1780470031/products/b1qq67y3w3qginowqlfp.jpg", "v1780470045/products/r3bg00ezvb08aj9mkreh.jpg", "v1780470049/products/lu7lmhl8xi3upr3pvzdh.jpg"],
  Black: ["v1780470616/products/lav1wdtaxkhxtvjlilge.jpg", "v1780470621/products/i2ql5j6xqag6j1kufzxg.jpg", "v1780470627/products/jcsjtxsngmzk0y2uppbg.jpg"],
};
const VIEWS = ["front", "side", "back"];
const STOCK = { White: { S: 5, M: 8, L: 12, XL: 4 }, Black: { S: 6, M: 10, L: 3, XL: 0 } };

// Copies, so removing the demo never touches the real product's photos.
const copyPhotos = (color) =>
  Promise.all(
    PHOTOS[color].map(async (path, i) => {
      const { secure_url } = await cloudinary.uploader.upload(CDN + path, { folder: FOLDER, public_id: `${color.toLowerCase()}-${VIEWS[i]}`, overwrite: true });
      return { url: secure_url, altText: `Demo T-shirt, ${color.toLowerCase()}, ${VIEWS[i]} view` };
    })
  );

const buildProduct = (userId, white, black) => {
  const variant = (color, images, n) => ({
    color, colorName: color, colorFamily: color, supplierColorCode: `DEMO-${color.toUpperCase()}`,
    pantoneCode: color === "White" ? "11-0601 TCX" : "19-0303 TCX",
    images,
    sizes: Object.entries(STOCK[color]).map(([size, countInStock]) => ({ size, sku: `DEMO-TEE-${n}-${size}`, countInStock })),
  });
  const colorVariants = [variant("White", white, "WHT"), variant("Black", black, "BLK")];
  return {
    name: "Demo Graphic T-Shirt",
    description: "This is a demo product for testing the product page; it is not for sale. A classic crew-neck graphic T-shirt in soft, breathable cotton with a regular fit and half sleeves. It shows how the description, colours, sizes, stock, offers, delivery details, size chart and customer reviews appear when every field is filled in.",
    price: 999, mrp: 999, discountPrice: 499, offerPercentage: 50, baseDiscountPrice: 499, baseOfferPercentage: 50,
    sku: SKU, category: "T-Shirt", brand: "RAPHAAA", collections: "Summer", gender: "Men",
    material: "Cotton", materialComposition: "100% Cotton, 180 GSM",
    washCare: "Machine wash cold with similar colours. Do not bleach. Dry in shade. Do not iron on the print.",
    sizes: ["S", "M", "L", "XL"], colors: ["White", "Black"], colorFamilies: ["White", "Black"],
    colorVariants, images: [...white, ...black],
    countInStock: colorVariants.flatMap((v) => v.sizes).reduce((sum, s) => sum + s.countInStock, 0),
    sizeChart: {
      templateId: "6a21504f869c98c2ef90cd7f",
      imageUrl: `${CDN}v1780568059/products/tb2ljcqg9qkaslsjk3xm.png`,
      measureImageUrl: `${CDN}v1780568140/products/k4fs6w4upsbqcsd5jdxv.jpg`,
      title: "T-Shirt", audience: "Men",
    },
    isFeatured: false, isPublished: false,
    tags: ["demo", "t-shirt", "graphic"],
    externalOffers: [{ provider: "Other", url: "https://www.raphaaa.com", label: "Demo link" }],
    deliveryPromise: { text: "Usually ships in 1 to 3 days (demo text)", shipsInDaysMin: 1, shipsInDaysMax: 3 },
    returnPolicy: { eligible: true, days: 7, text: "Unused items with tags can be returned within 7 days (demo text)." },
    trustBadges: ["Secure Payments", "Easy Returns", "COD Available"],
    metaTitle: "Demo Graphic T-Shirt | Raphaaa", metaDescription: "Demo product for testing the product page.", metaKeywords: "demo, t-shirt",
    dimensions: { length: 30, width: 25, height: 3 }, weight: 250,
    freeShipping: false, extraShippingCharge: 0,
    countryOfOrigin: "India", netQuantity: "1 Piece", manufacturerInfo: "Demo Manufacturer, Kolkata, West Bengal, India",
    user: userId,
  };
};

const buildReviews = (white, black) => [
  { rating: 5, daysAgo: 2, comment: "Sample review: soft fabric, neat print and a true-to-size fit.", image: [white[0].url, white[1].url] },
  { rating: 4, daysAgo: 6, comment: "Sample review: comfortable for daily wear. The black one looks great too.", image: [black[0].url] },
  { rating: 5, daysAgo: 11, comment: "Sample review: the print still looks new after a few washes.", image: [] },
  { rating: 3, daysAgo: 19, comment: "Sample review: good T-shirt, but I would pick one size larger for a loose fit.", image: [black[2].url] },
];

(async () => {
  const [apply, remove] = ["--apply", "--remove"].map((flag) => process.argv.includes(flag));
  await mongoose.connect(process.env.MONGO_URI);
  const product = await Product.findOne({ sku: SKU });
  const user = await User.findOne({ name: USER_NAME });
  console.log(`Demo product: ${product ? product._id : "none"} | demo user: ${user ? user._id : "none"}`);

  if (remove) {
    if (product) {
      console.log("Reviews removed:", (await Review.deleteMany({ product: product._id })).deletedCount);
      await product.deleteOne();
    }
    if (user) await User.deleteOne({ _id: user._id });
    await cloudinary.api.delete_resources_by_prefix(`${FOLDER}/`);
    console.log("Demo data removed.");
  } else if (apply && product) {
    console.log("Already created; nothing changed.");
  } else if (apply) {
    const [white, black] = await Promise.all([copyPhotos("White"), copyPhotos("Black")]);
    // No email or mobile and a random password, so nobody can log in with it.
    const reviewer = user || (await User.create({ name: USER_NAME, password: crypto.randomBytes(24).toString("hex") }));
    const reviews = buildReviews(white, black);
    const created = await Product.create({
      ...buildProduct(reviewer._id, white, black),
      numReviews: reviews.length,
      rating: reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length,
    });
    await Review.insertMany(
      reviews.map(({ daysAgo, ...r }) => ({ ...r, product: created._id, user: reviewer._id, isVerifiedPurchase: false, createdAt: new Date(Date.now() - daysAgo * 86400000) }))
    );
    console.log(`Created: /product/demo-graphic-t-shirt/p/${created._id}`);
  } else console.log("Dry run only. Use --apply or --remove.");
  await mongoose.disconnect();
})().catch((err) => { console.error(err.message); process.exit(1); });
