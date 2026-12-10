export async function fetchEthUsd(): Promise<number | null> {
  const coinbase = await readPrice("https://api.coinbase.com/v2/prices/ETH-USD/spot", (body) => {
    const amount = numberAt(body, ["data", "amount"]);
    return amount;
  });
  if (coinbase != null) return coinbase;

  return readPrice(
    "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
    (body) => numberAt(body, ["ethereum", "usd"]),
  );
}

async function readPrice(
  url: string,
  pick: (body: unknown) => number | null,
): Promise<number | null> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const amount = pick(body);
    if (amount != null && Number.isFinite(amount) && amount > 0) return amount;
  } catch {
    return null;
  }
  return null;
}

function numberAt(body: unknown, path: string[]): number | null {
  let current: unknown = body;
  for (const key of path) {
    if (!current || typeof current !== "object" || !(key in current)) return null;
    current = (current as Record<string, unknown>)[key];
  }
  const amount = typeof current === "number" ? current : Number(current);
  return Number.isFinite(amount) ? amount : null;
}
