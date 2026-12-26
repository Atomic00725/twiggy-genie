import { searchInput, searchRestaurants } from "@/lib/catalog";
import { userRoute } from "@/lib/http";

/** Example: /api/restaurants?query=paneer&max_price=300&max_eta_minutes=40 */
export const GET = userRoute(async (user, req) => {
  const params = new URL(req.url).searchParams;
  const text = (name: string) => params.get(name) || undefined;
  const number = (name: string) => (params.has(name) ? Number(params.get(name)) : undefined);

  const filters = searchInput.parse({
    query: text("query"),
    cuisine: text("cuisine"),
    veg_only: params.get("veg_only") === "true",
    max_price: number("max_price"),
    min_rating: number("min_rating"),
    max_eta_minutes: number("max_eta_minutes"),
    min_spice: number("min_spice"),
    max_spice: number("max_spice"),
    avoid_allergens: text("avoid_allergens")?.split(","),
    sort_by: text("sort_by"),
    limit: number("limit"),
  });
  return searchRestaurants(user, filters);
});
