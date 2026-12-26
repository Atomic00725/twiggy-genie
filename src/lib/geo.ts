/** Cities Twiggy serves, with a few areas to choose from. Coordinates are approximate area centres. */
export const CITIES = {
  Bengaluru: {
    centre: [12.9716, 77.5946],
    areas: {
      "MG Road": [12.9756, 77.6068],
      Koramangala: [12.9352, 77.6245],
      Indiranagar: [12.9784, 77.6408],
      Jayanagar: [12.9299, 77.5826],
      Malleshwaram: [13.0031, 77.5643],
    },
  },
  Mumbai: {
    centre: [19.076, 72.8777],
    areas: {
      "Bandra West": [19.0596, 72.8295],
      Dadar: [19.0178, 72.8478],
      "Andheri East": [19.1155, 72.8727],
      Powai: [19.1176, 72.906],
    },
  },
  Delhi: {
    centre: [28.6139, 77.209],
    areas: {
      "Connaught Place": [28.6315, 77.2167],
      "Karol Bagh": [28.6514, 77.1907],
      "Hauz Khas": [28.5494, 77.2001],
      "Lajpat Nagar": [28.5677, 77.2433],
    },
  },
  Hyderabad: {
    centre: [17.385, 78.4867],
    areas: {
      "Banjara Hills": [17.4156, 78.4347],
      Ameerpet: [17.4375, 78.4483],
      Secunderabad: [17.4399, 78.4983],
      Charminar: [17.3616, 78.4747],
    },
  },
  Chennai: {
    centre: [13.0827, 80.2707],
    areas: {
      "T. Nagar": [13.0418, 80.2341],
      Mylapore: [13.0368, 80.2676],
      Adyar: [13.0067, 80.2573],
      Egmore: [13.0732, 80.2609],
    },
  },
  Pune: {
    centre: [18.5204, 73.8567],
    areas: {
      Shivajinagar: [18.5314, 73.8446],
      "Koregaon Park": [18.5362, 73.894],
      Kothrud: [18.5074, 73.8077],
      "Viman Nagar": [18.5679, 73.9143],
    },
  },
} satisfies Record<string, { centre: [number, number]; areas: Record<string, [number, number]> }>;

export type City = keyof typeof CITIES;

const OLD_CITY_NAMES = new Map<string, City>([
  ["bangalore", "Bengaluru"],
  ["bombay", "Mumbai"],
  ["madras", "Chennai"],
  ["new delhi", "Delhi"],
]);

/** "bangalore" and "BENGALURU" both become "Bengaluru". Unknown cities return undefined. */
export function findCity(text: string): City | undefined {
  const wanted = text.trim().toLowerCase();
  return OLD_CITY_NAMES.get(wanted) ?? (Object.keys(CITIES) as City[]).find((city) => city.toLowerCase() === wanted);
}

/** Where a delivery goes: the chosen area, or the city centre when there is no area. */
export function locate(city: City, area?: string): Point | undefined {
  const areas = new Map<string, number[]>(Object.entries(CITIES[city].areas));
  const point = area ? areas.get(area) : CITIES[city].centre;
  return point && { lat: point[0], lng: point[1] };
}

export interface Point {
  lat: number;
  lng: number;
}

/** Straight-line distance over the Earth's surface (the haversine formula). */
export function distanceKm(from: Point, to: Point): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(to.lat - from.lat);
  const dLng = radians(to.lng - from.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const RIDER_SPEED_KMH = 25;

/** Travel time, always rounded up so we never promise a delivery that is too fast. */
export function travelMinutes(from: Point, to: Point): number {
  return Math.ceil((distanceKm(from, to) / RIDER_SPEED_KMH) * 60);
}
