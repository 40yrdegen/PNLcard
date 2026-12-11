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

export type ChainEndpoint = {
  chainId: number;
  rpc: string;
  weth: string[];
};

/** Public RPCs. Blockscout is used as well when BLOCKSCOUT_API_KEY is set. */
export const CHAIN_ENDPOINTS: Record<string, ChainEndpoint> = {
  ethereum: { chainId: 1, rpc: "https://ethereum.publicnode.com", weth: ["0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2"] },
  sepolia: { chainId: 11155111, rpc: "https://ethereum-sepolia-rpc.publicnode.com", weth: ["0xfff9976782d46cc05630d1f6ebab18b2324d6b14"] },
  robinhood: { chainId: 4663, rpc: "https://rpc.mainnet.chain.robinhood.com", weth: ["0x0bd7d308f8e1639fab988df18a8011f41eacad73"] },
  base: { chainId: 8453, rpc: "https://mainnet.base.org", weth: ["0x4200000000000000000000000000000000000006"] },
  optimism: { chainId: 10, rpc: "https://mainnet.optimism.io", weth: ["0x4200000000000000000000000000000000000006"] },
  arbitrum: { chainId: 42161, rpc: "https://arb1.arbitrum.io/rpc", weth: ["0x82af49447d8a07e3bd95bd0d56f35241523fbab1"] },
  polygon: { chainId: 137, rpc: "https://polygon-bor-rpc.publicnode.com", weth: ["0x7ceb23fd6bc0add59e62ac25578270cff1b9f619"] },
  avalanche: { chainId: 43114, rpc: "https://api.avax.network/ext/bc/C/rpc", weth: ["0x49d5c2bdffac6ce2bfdb6640f4f80f226bc10bab"] },
  blast: { chainId: 81457, rpc: "https://rpc.blast.io", weth: ["0x4300000000000000000000000000000000000004"] },
  zora: { chainId: 7777777, rpc: "https://rpc.zora.energy", weth: ["0x4200000000000000000000000000000000000006"] },
  ape_chain: { chainId: 33139, rpc: "https://rpc.apechain.com/http", weth: [] },
  abstract: { chainId: 2741, rpc: "https://api.mainnet.abs.xyz", weth: [] },
  berachain: { chainId: 80094, rpc: "https://rpc.berachain.com", weth: [] },
  bera_chain: { chainId: 80094, rpc: "https://rpc.berachain.com", weth: [] },
  unichain: { chainId: 130, rpc: "https://mainnet.unichain.org", weth: ["0x4200000000000000000000000000000000000006"] },
  soneium: { chainId: 1868, rpc: "https://rpc.soneium.org", weth: ["0x4200000000000000000000000000000000000006"] },
  shape: { chainId: 360, rpc: "https://mainnet.shape.network", weth: [] },
};

export function chainEndpoint(chain: string): ChainEndpoint | null {
  return CHAIN_ENDPOINTS[chain.toLowerCase()] ?? null;
}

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
