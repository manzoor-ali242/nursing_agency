export async function readAgency<T>(section: string, signal?: AbortSignal, params?: URLSearchParams) {
  const query = new URLSearchParams(params);
  query.set("section", section);
  const response = await fetch("/api/agency?" + query, { cache: "no-store", signal });
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "The portal could not be loaded.");
  return data;
}

export async function saveAgency<T = { ok: true }>(body: Record<string, unknown>) {
  const response = await fetch("/api/agency", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Changes could not be saved.");
  return data;
}
