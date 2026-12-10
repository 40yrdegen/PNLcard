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

`OPENSEA_API_KEY` is a server-side OpenSea API key. The browser never receives it. On Vercel, add the same variable for Production and Preview. No other configuration is required.

## Data notes

- Buys and sells come from OpenSea sale events. WETH is counted 1:1 with ETH. Other tokens are included only when OpenSea prices them in ETH.
- Mints use a mint price when the event includes one. Otherwise the cost is 0 and the card says so.
- NFTs transferred in without a sale count as held and are valued at the floor, and they are left out of PnL.
- Holdings are marked at the current collection floor.
- If account history is rejected, the app scans collection sales instead when the collection is small enough to scan, and it says so. It does not invent numbers.
