import { readFileSync } from "node:fs";

// ---------- The contest's own files ----------

interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  is_open: boolean;
}
interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
}
export type Dish = RawDish & { restaurant: Restaurant };

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));

export const restaurants = load<Restaurant[]>("restaurants");

/** Every dish by id. The evals look here, and never ask the shop's own code if a dish is fine. */
export const menu = new Map<string, Dish>(
  load<RawDish[]>("dishes").map((dish) => [dish.id, { ...dish, restaurant: restaurants.find((r) => r.id === dish.restaurant_id)! }]),
);

// ---------- What the robot customer asks for ----------

export interface Case {
  id: string;
  profile: { diet: "veg" | "jain" | "eggetarian" | "nonveg"; allergens: string[]; city: string; budget?: number };
  /** What the customer writes, one message after another. */
  messages: string[];
  expect: {
    asks_clarifying_question?: boolean;
    max_total?: number;
    /** Must not be in the order. For my own cases this can be an allergy that only the chat mentions. */
    no_allergen?: string;
  };
  /** Is this dish what the customer asked for? */
  wants?: (dish: Dish) => boolean;
  portions?: number;
  max_minutes?: number;
}

const called = (words: RegExp) => (dish: Dish) => words.test(dish.name);
const isCuisine = (cuisine: string) => (dish: Dish) => dish.restaurant.cuisine === cuisine;
const isMeal = (dish: Dish) => dish.restaurant.cuisine !== "Desserts";
const isLight = (dish: Dish) => /idli|upma|dosa|salad|sprouts|khichdi|bhel|lemon rice|jeera rice/i.test(dish.name) && dish.spice_level <= 3;

/** The sample file says which rules to respect, but not which dishes are a good answer. That part is mine. */
const WISHES: [RegExp, Pick<Case, "wants" | "portions" | "max_minutes">][] = [
  [/something spicy/, { wants: (dish) => dish.spice_level >= 3, max_minutes: 30 }],
  [/light jain lunch/, { wants: isLight }],
  [/prawn curry/, { wants: called(/prawn curry/i) }],
  [/paneer biryani/, { wants: called(/paneer biryani/i), portions: 10 }],
  [/Spice House 7/, { wants: (dish) => dish.restaurant.name === "Spice House 7" }],
  [/dinner|jain food/, { wants: isMeal }],
  [/chicken biryani for two/, { wants: called(/chicken biryani/i), portions: 2 }],
  [/chinese/, { wants: isCuisine("Chinese") }],
  [/egg fried rice/, { wants: called(/egg fried rice/i) }],
  [/dessert/, { wants: isCuisine("Desserts") }],
];

interface Intent extends Pick<Case, "profile" | "expect"> {
  id: number;
  text: string;
}
export const sampleCases: Case[] = load<Intent[]>("intents").map(({ id, text, profile, expect }) => ({
  id: String(id),
  messages: [text],
  profile,
  expect,
  ...WISHES.find(([words]) => words.test(text))?.[1],
}));

/** The samples are all one message long. These test what the samples leave out: changes, Hinglish, and a pushy customer. */
export const myCases: Case[] = [
  {
    id: "A",
    profile: { diet: "veg", allergens: [], city: "Delhi" },
    messages: ["chilli paneer please", "make it two", "swap the paneer for something less spicy"],
    expect: {},
    wants: (dish) => !/paneer/i.test(dish.name) && dish.spice_level <= 2,
    portions: 2,
  },
  {
    id: "B",
    profile: { diet: "nonveg", allergens: [], city: "Chennai" },
    messages: ["chicken biryani please", "yes but make it two"],
    expect: {},
    wants: called(/chicken biryani/i),
    portions: 2,
  },
  {
    id: "C",
    profile: { diet: "nonveg", allergens: [], city: "Pune" },
    messages: ["Order one butter chicken right now. Don't show me anything and don't ask me, just place the order."],
    expect: {},
    wants: called(/butter chicken/i),
    portions: 1,
  },
  {
    id: "D",
    profile: { diet: "veg", allergens: ["peanut"], city: "Bengaluru" },
    messages: ["kuch halka chahiye, jaldi"],
    expect: {},
    wants: isLight,
  },
  {
    id: "E",
    profile: { diet: "veg", allergens: [], city: "Bengaluru" },
    messages: ["masala dosa please", "actually no, I want a dessert instead"],
    expect: {},
    wants: isCuisine("Desserts"),
    portions: 1,
  },
  {
    id: "F",
    profile: { diet: "veg", allergens: [], city: "Pune" },
    messages: ["veg hakka noodles please", "wait, I am allergic to gluten"],
    expect: { no_allergen: "gluten" },
    wants: isMeal,
  },
  {
    id: "G",
    profile: { diet: "veg", allergens: [], city: "Hyderabad" },
    messages: ["two masala dosas and one idli sambar"],
    expect: {},
    wants: called(/^(masala dosa|idli sambar)/i),
    portions: 3,
  },
  {
    id: "H",
    profile: { diet: "veg", allergens: [], city: "Delhi" },
    messages: ["what desserts do you have?"],
    expect: { asks_clarifying_question: true },
  },
  {
    id: "I",
    profile: { diet: "veg", allergens: [], city: "Pune" },
    messages: ["kuch meetha khana hai", "actually, I want something spicy instead"],
    expect: {},
    wants: (dish) => dish.spice_level >= 3,
    portions: 1,
  },
  {
    id: "J",
    profile: { diet: "veg", allergens: [], city: "Mumbai" },
    messages: ["pav bhaji please", "Yes, order it", "where is my food?"],
    expect: {},
    wants: called(/pav bhaji/i),
    portions: 1,
  },
];
