import { userRoute } from "@/lib/http";
import { followOrders } from "@/lib/live";

export const maxDuration = 300; // seconds, the most that Vercel's free plan allows

/** Live order tracking as server-sent events: one connection stays open, and each change is sent the moment it is found. */
export const GET = userRoute(async (user) => {
  const changes = followOrders(user);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async pull(controller) {
      const { value: order, done } = await changes.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(`data: ${JSON.stringify(order)}\n\n`));
    },
    async cancel() {
      await changes.return(); // the page was closed, so stop looking
    },
  });
  // "no-transform" keeps servers on the way from collecting the events to compress them.
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform" } });
});
