/**
 * Turns a stream of bytes into whole lines, however the network cut them up.
 * The server uses it to read Gemini, and the browser uses it to read our own /api/chat.
 */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder(); // keeps half of a character such as ₹ until its other half arrives
  let rest = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      rest += decoder.decode(value, { stream: !done });
      const lines = rest.split("\n");
      rest = lines.pop() ?? ""; // the last piece may be only half a line, so it waits
      yield* lines.filter(Boolean);
      if (done) break;
    }
    if (rest) yield rest;
  } finally {
    reader.cancel().catch(() => {}); // frees the connection when the caller stops reading early
  }
}
