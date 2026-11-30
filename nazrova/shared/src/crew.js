// "The Nazrova Crew": original characters for the website. Each wears one of our frames.
// Plain data (no three.js), so pages can list them without loading 3D code.
export const CREW = [
  {
    id: "zara", name: "Zara", role: "Architecture student",
    quote: "Sharp lines, sharper ideas.",
    skin: "#C98E6B", hair: "long", hairColor: "#24140E", top: "#F5A623", brow: "#24140E",
    frame: { model: { shape: "cateye", material: "acetate" }, color: "#6B3FA0" },
    productSlug: "noor-cat-eye",
  },
  {
    id: "rayan", name: "Rayan", role: "Software developer",
    quote: "Twelve hours of screens. Zero headaches.",
    skin: "#A86F4C", hair: "short", hairColor: "#16100C", beard: "#16100C", top: "#3A1D4A", brow: "#16100C",
    frame: { model: { shape: "rectangle", material: "acetate", tint: "bluecut" }, color: "#141018" },
    productSlug: "sukoon-blue-cut",
  },
  {
    id: "amna", name: "Amna", role: "Doctor",
    quote: "Light frames for long shifts.",
    skin: "#D9A47F", hair: "hijab", hairColor: "#B9A2DA", top: "#FBF8F3", brow: "#2B1A12",
    frame: { model: { shape: "round", material: "metal" }, color: "#C9A54C" },
    productSlug: "mehr-round",
  },
  {
    id: "dadaji", name: "Dada Ji", role: "Retired professor",
    quote: "Seventy years young. Still reading everything.",
    skin: "#B97E5B", hair: "sides", hairColor: "#E8E4DE", beard: "#F2EFEA", top: "#7A4E2D", brow: "#E8E4DE",
    frame: { model: { shape: "clubmaster", material: "acetate" }, color: "tortoise" },
    productSlug: "raunaq-clubmaster",
  },
  {
    id: "mini", name: "Mini", role: "Class 3, future astronaut",
    quote: "My glasses bend and don't break!",
    skin: "#E0AE8A", hair: "buns", hairColor: "#3B2214", top: "#FF6B5B", brow: "#3B2214", kid: true,
    frame: { model: { shape: "round", material: "tr90", rimThickness: 0.05 }, color: "#FF6B5B" },
    productSlug: "dhanak-kids",
  },
];
