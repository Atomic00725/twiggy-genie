export const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type Stage = (typeof STAGES)[number];

/** The simulated kitchen and rider run 10 times faster than real life: a 36-minute order arrives in 3.6 minutes. */
const SPEED = Number(process.env.SIM_SPEED ?? 10);

export interface Trip {
  placed_at: Date;
  prep_minutes: number;
  travel_minutes: number;
}

/**
 * Works out where an order is from how long ago it was placed.
 *
 * Nothing runs in the background. A free serverless host stops our code between requests,
 * so a timer that moves orders along would die. A calculation gives the right answer whenever we ask.
 */
export function simulate(trip: Trip, now = new Date()) {
  // Minutes after placing the order when each stage begins. The shortest cooking time in the data is 10.
  const startsAt: Record<Stage, number> = {
    PLACED: 0,
    ACCEPTED: 1,
    PREPARING: 3,
    OUT_FOR_DELIVERY: trip.prep_minutes,
    DELIVERED: trip.prep_minutes + trip.travel_minutes,
  };
  const minutesPassed = ((now.getTime() - trip.placed_at.getTime()) / 60_000) * SPEED;

  return {
    status: STAGES.findLast((stage) => minutesPassed >= startsAt[stage]) ?? "PLACED",
    minutes_left: Math.max(0, Math.ceil(startsAt.DELIVERED - minutesPassed)),
  };
}
