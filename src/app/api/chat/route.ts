import { z } from "zod";
import { clearChat, loadSteps, toEvents, type ChatEvent } from "@/lib/chat";
import { publicError } from "@/lib/errors";
import { runGenie } from "@/lib/genie";
import { readJson, userRoute } from "@/lib/http";

export const maxDuration = 120; // seconds; several rounds with a slow model can take a while

const chatInput = z.object({ message: z.string().trim().min(1).max(500) });

/** Sends one message to Genie. The answer is a stream with one JSON event per line, so the page can show each step at once. */
export const POST = userRoute(async (user, req) => {
  const { message } = chatInput.parse(await readJson(req));
  const encoder = new TextEncoder();
  let connected = true;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: ChatEvent) => {
        if (connected) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        await runGenie(user, message, send);
      } catch (error) {
        send({ type: "error", message: publicError(error).message });
      }
      if (connected) controller.close();
    },
    cancel() {
      connected = false; // the page was closed: Genie finishes and saves this answer, but nobody is listening
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
});

/** The saved chat, as the same events the page would have seen live. */
export const GET = userRoute(async (user) => ({ events: toEvents(await loadSteps(user)) }));

/** Starts a new chat. The cart and orders stay. */
export const DELETE = userRoute(async (user) => {
  await clearChat(user);
  return { ok: true };
});
