const LABELS: Record<string, string> = {
  ethereum: "Ethereum",
  robinhood: "Robinhood",
  polygon: "Polygon",
  arbitrum: "Arbitrum",
  optimism: "Optimism",
  base: "Base",
  avalanche: "Avalanche",
  zora: "Zora",
  blast: "Blast",
  sepolia: "Sepolia",
  ape_chain: "ApeChain",
  abstract: "Abstract",
  berachain: "Berachain",
  bera_chain: "Berachain",
  unichain: "Unichain",
  soneium: "Soneium",
  shape: "Shape",
  flow: "Flow",
};

export function chainLabel(chain: string): string {
  const key = chain.toLowerCase();
  if (LABELS[key]) return LABELS[key];
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function chainLine(chains: string[]): string {
  const labels = chains.map(chainLabel);
  if (labels.length === 0) return "OpenSea";
  if (labels.length <= 3) return labels.join(" · ");
  return `${labels.slice(0, 3).join(" · ")} · +${labels.length - 3}`;
}
