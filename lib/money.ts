export function decimalToWei(value: string): bigint {
  const trimmed = value.trim();
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  if (!/^\d+(\.\d+)?$/.test(unsigned)) {
    throw new Error("Invalid decimal");
  }
  const [whole, fraction = ""] = unsigned.split(".");
  const padded = `${fraction}${"0".repeat(18)}`.slice(0, 18);
  const wei = BigInt(whole) * 10n ** 18n + BigInt(padded);
  return negative ? -wei : wei;
}

export function numberToWei(value: number): bigint {
  if (!Number.isFinite(value)) {
    throw new Error("Invalid number");
  }
  const printed = JSON.stringify(value);
  if (!/[eE]/.test(printed)) {
    return decimalToWei(printed);
  }
  return decimalToWei(value.toFixed(8));
}

export function toWei18(amount: bigint, decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
    throw new Error("Invalid decimals");
  }
  if (decimals === 18) return amount;
  if (decimals < 18) return amount * 10n ** BigInt(18 - decimals);
  return amount / 10n ** BigInt(decimals - 18);
}

export function formatEth(wei: bigint, digits = 4): string {
  const negative = wei < 0n;
  const absolute = negative ? -wei : wei;
  const scale = 10n ** BigInt(18 - digits);
  const rounded = (absolute + scale / 2n) / scale;
  const factor = 10n ** BigInt(digits);
  const whole = rounded / factor;
  const fraction = (rounded % factor).toString().padStart(digits, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

export function formatSignedEth(wei: bigint, digits = 4): string {
  if (wei === 0n) return formatEth(0n, digits);
  const sign = wei > 0n ? "+" : "−";
  const absolute = wei > 0n ? wei : -wei;
  return `${sign}${formatEth(absolute, digits)}`;
}

export function formatCount(qty: string | bigint): string {
  const value = typeof qty === "bigint" ? qty : BigInt(qty);
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatPct(pct: string | null): string {
  if (pct == null) return "—";
  if (pct === "0.00" || pct === "-0.00") return "0.00%";
  const negative = pct.startsWith("-");
  const absolute = negative ? pct.slice(1) : pct;
  return `${negative ? "−" : "+"}${absolute}%`;
}

export function formatUsdFromWei(wei: bigint, ethUsd: number): string {
  const negative = wei < 0n;
  const absolute = negative ? -wei : wei;
  const usd = (Number(absolute) / 1e18) * ethUsd;
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(usd);
  if (wei > 0n) return `+${formatted}`;
  if (negative) return `−${formatted}`;
  return formatted;
}

export function roiPercent(total: bigint, capital: bigint): string | null {
  if (capital <= 0n) return null;
  const negative = total < 0n;
  const absolute = negative ? -total : total;
  const hundredths = (absolute * 10000n + capital / 2n) / capital;
  const whole = hundredths / 100n;
  const fraction = (hundredths % 100n).toString().padStart(2, "0");
  const text = `${whole.toString()}.${fraction}`;
  return negative ? `-${text}` : text;
}
