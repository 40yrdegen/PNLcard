export type SaleLeg = {
  token: string;
  qty: bigint;
  side: "buy" | "sell";
  paymentWei: bigint | null;
  orderHash: string | null;
  tx: string;
  ts: number;
  symbol: string;
  weth: boolean;
};

export type TransferLeg = {
  token: string;
  qty: bigint;
  direction: "in" | "out";
  mint: boolean;
  mintCostWei: bigint | null;
  /** Paid in a token we will not guess a price for. Cost stays unknown. */
  mintCostUnknown?: boolean;
  tx: string;
  ts: number;
};

export type EthCurrency = {
  address: string;
  symbol: string;
  decimals: number;
  ethPerTokenWei: bigint;
};

export type RawPayment = {
  quantity?: string | number;
  token_address?: string;
  decimals?: number;
  symbol?: string;
};

export type RawEvent = {
  event_type?: string;
  event_timestamp?: number;
  transaction?: string;
  order_hash?: string | null;
  chain?: string;
  payment?: RawPayment | null;
  seller?: string;
  buyer?: string;
  quantity?: number | string;
  transfer_type?: string;
  from_address?: string;
  to_address?: string;
  nft?: {
    identifier?: string | number;
    contract?: string;
    collection?: string;
  } | null;
};

export type PnlCard = {
  collection: {
    name: string;
    slug: string;
    imageUrl: string | null;
    openseaUrl: string;
    chains: string[];
  };
  wallet: {
    address: string;
    short: string;
    count: number;
    shorts: string[];
  };
  floor: {
    wei: string;
    symbol: string;
    source: "stats" | "best_ask";
  } | null;
  bought: {
    count: string;
    spentWei: string;
    avgWei: string | null;
  };
  sold: {
    count: string;
    receivedWei: string;
  };
  held: {
    count: string;
    valueWei: string | null;
  };
  realizedWei: string;
  unrealizedWei: string | null;
  totalWei: string | null;
  roiPct: string | null;
  notes: string[];
  cardNote: string | null;
  partial: boolean;
};
