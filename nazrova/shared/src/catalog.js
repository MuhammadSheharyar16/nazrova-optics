// Store-wide lists used by the backend, the website and the admin dashboard.

export const CATEGORIES = [
  { id: "eyeglasses", label: "Eyeglasses", blurb: "Everyday frames with your prescription" },
  { id: "sunglasses", label: "Sunglasses", blurb: "UV400 protection, made for Pakistani summers" },
  { id: "computer",   label: "Computer Glasses", blurb: "Blue-cut lenses for screen time" },
  { id: "kids",       label: "Kids", blurb: "Flexible, tough, fun colours" },
];

export const GENDERS = [
  { id: "unisex", label: "Unisex" },
  { id: "men", label: "Men" },
  { id: "women", label: "Women" },
  { id: "kids", label: "Kids" },
];

export const MATERIALS = [
  { id: "acetate", label: "Acetate" },
  { id: "metal", label: "Metal" },
  { id: "tr90", label: "TR90 (flexible)" },
];

export const RIMS = [
  { id: "full", label: "Full rim" },
  { id: "half", label: "Half rim" },
  { id: "rimless", label: "Rimless" },
];

// Lens packages. `for` lists the categories where the package can be picked.
// `tint` (optional) is the lens look shown on the 3D viewer / try-on when the package is picked.
export const LENS_PACKAGES = [
  { id: "frame-only", label: "Frame only", price: 0, power: false, tint: "clear", for: ["eyeglasses", "computer", "kids"],
    desc: "Demo lenses. Fit your own lenses later." },
  { id: "zero-bluecut", label: "Zero power blue-cut", price: 1500, power: false, tint: "bluecut", for: ["eyeglasses", "computer", "kids"],
    desc: "No power. Filters screen blue light, anti-glare." },
  { id: "single-vision", label: "Single vision", price: 2500, power: true, tint: "clear", for: ["eyeglasses", "computer", "kids"],
    desc: "For near OR far sight. Anti-glare, scratch resistant." },
  { id: "sv-bluecut", label: "Single vision + blue-cut", price: 3500, power: true, tint: "bluecut", for: ["eyeglasses", "computer", "kids"],
    desc: "Your power plus blue-light filter. Best for office work." },
  { id: "progressive", label: "Progressive", price: 8500, power: true, tint: "clear", for: ["eyeglasses"],
    desc: "Near, middle and far in one lens. No visible line." },
  { id: "non-rx-sun", label: "Standard sun lens", price: 0, power: false, for: ["sunglasses"],
    desc: "UV400 lenses that come with the frame." },
  { id: "rx-sun", label: "Prescription sun lens", price: 3000, power: true, for: ["sunglasses"],
    desc: "Tinted UV400 lenses made with your power." },
];

export const lensPackagesFor = (category) => LENS_PACKAGES.filter((p) => p.for.includes(category));

export const ORDER_STATUSES = [
  { id: "pending", label: "Pending", color: "#B7791F" },
  { id: "confirmed", label: "Confirmed", color: "#6B3FA0" },
  { id: "processing", label: "Lens fitting", color: "#3867D6" },
  { id: "shipped", label: "Shipped", color: "#0E7C86" },
  { id: "delivered", label: "Delivered", color: "#2F855A" },
  { id: "cancelled", label: "Cancelled", color: "#C53030" },
];

export const PAYMENT_METHODS = [
  { id: "cod", label: "Cash on Delivery" },
  { id: "jazzcash", label: "JazzCash" },
  { id: "easypaisa", label: "Easypaisa" },
  { id: "card", label: "Debit / Credit card" },
];

// Face shape → frame shapes that usually suit it (approximate style guide)
export const FACE_SHAPES = {
  oval:   { label: "Oval",   tip: "Balanced proportions, so most styles suit you.", picks: ["wayfarer", "aviator", "geometric", "square"] },
  round:  { label: "Round",  tip: "Angular, wider frames add definition.", picks: ["rectangle", "wayfarer", "square", "hexagon"] },
  square: { label: "Square", tip: "Curved frames soften a strong jaw.", picks: ["round", "oval", "aviator", "cateye"] },
  heart:  { label: "Heart",  tip: "Light or bottom-heavy frames balance a wider forehead.", picks: ["aviator", "round", "oval", "clubmaster"] },
  long:   { label: "Long",   tip: "Deep, bold frames shorten the face.", picks: ["square", "clubmaster", "wayfarer", "round"] },
};

export const formatPrice = (n) => "Rs " + Math.round(Number(n) || 0).toLocaleString("en-PK");
