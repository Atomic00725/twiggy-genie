/** Calls our own API. If something goes wrong, it throws the clear message that the server sent. */
export async function api<Result>(method: string, path: string, body?: object): Promise<Result> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    body: body && JSON.stringify(body),
  }).catch(() => {
    throw new Error("Can’t reach Twiggy. Check your internet connection.");
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error.message);
  return data;
}
