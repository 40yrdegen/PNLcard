# 40yrdegen PnL

Shareable profit-and-loss card for one wallet inside one OpenSea collection.

Enter an EVM address (`0x…`) and an OpenSea collection URL or slug. The app loads buys, sells, mints, transfers, current holdings, and the collection floor from the OpenSea API, then renders a dark 1200×675 card you can download as a PNG or share as a link.

## Local development

```bash
npm install
cp .env.example .env.local
```

Set `OPENSEA_API_KEY` in `.env.local`, then:

```bash
npm run dev
```

Open http://localhost:3000.

## Environment

`OPENSEA_API_KEY` is a server-side OpenSea API key. The browser never receives it. On Vercel, add the same variable for Production and Preview.

`BLOCKSCOUT_API_KEY` is optional. When it is set, mint transactions are read from Blockscout. Without it, the app uses public chain RPCs. No other configuration is required.

## Data notes

- Buys and sells come from OpenSea sale events. WETH is counted 1:1 with ETH. Other tokens are included only when OpenSea prices them in ETH.
- Mints use the ETH or WETH paid in the mint transaction, split across the tokens that wallet minted in that same transaction. Gas is not included. A free mint costs 0. A mint paid in another token is left unknown.
- NFTs transferred in without a mint or a purchase have an unknown cost. They still count as held at the floor, and they are left out of PnL.
- Holdings are marked at the current collection floor.
- If account history is rejected, the app scans collection sales instead when the collection is small enough to scan, and it says so. It does not invent numbers.
