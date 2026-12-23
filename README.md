# PinHeat for Google Maps

A free Chrome extension for local SEO: it numbers every Google Maps result by its rank, and puts each business's **Place ID**, **CID** and **review link** one click away.

![Google Maps with PinHeat: a rank beside each result, and a card for the open business](docs/business.jpg)

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/pinheat-google-maps-rank/pioohaggcjoijnpjohbcmfimohiohaga), or [load it from source](#build-and-load-from-source). Page: [pinheat.com/chrome-extension](https://pinheat.com/chrome-extension?utm_source=github&utm_medium=readme&utm_campaign=chrome-extension)

## What it adds to Google Maps

- **Rank on every result.** A number beside each business: its position among the organic results. Sponsored listings never shift the count.
- **Place ID and CID, one click.** Under each result and on any business you open. No page source, no API key.
- **Review link and QR code.** The link that opens Google's review form for that business.
- **Gap to the top 3.** The top 3's average reviews and rating next to the business's own.
- **Categories, on request.** Click Show categories to see every business's main and extra Google categories.
- **Profile check.** Whether the listing shows a website, phone and hours, and whether it is unclaimed (Google's own "Claim this business" link).
- **Export.** Download the list as CSV, or copy it straight into Google Sheets or Excel: rank, name, rating, reviews, category, address, phone, website, Place ID, CID, coordinates, Maps and review links.

![A Google Maps search with PinHeat ranks and the top-3 card](docs/results.jpg)

## Privacy

It reads the Google Maps page you have open, in your browser. It sends nothing unless you click **Show categories**: then the search words and the map spot go to pinheat.com, which runs that one Google Maps search and returns each business's categories. No cookies are sent with it and no account is needed. pinheat.com keeps the search words and a hashed IP, to cap use; there is no analytics. Storage: only whether you minimised its card in that tab (sessionStorage). It runs only on Google Maps pages. Read [content.js](content.js): it's one file.

## How the IDs are worked out

Every Google Maps place URL carries a feature ID, `!1s0x<a>:0x<b>`. Both IDs come from it, with no request to Google:

- **CID** = `b` as a decimal number.
- **Place ID** = URL-safe base64 of the bytes `0a 12 09`, `a` as 8 little-endian bytes, `11`, `b` as 8 little-endian bytes.

```js
function ids(a, b) {
  const le = (x) => { const o = []; for (let i = 0; i < 8; i++) { o.push(Number(x & 0xffn)); x >>= 8n; } return o; };
  const A = BigInt(a), B = BigInt(b);
  const bytes = [0x0a, 0x12, 0x09, ...le(A), 0x11, ...le(B)];
  const placeId = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { placeId, cid: B.toString() };
}
ids("0x872ba7f550d4fc09", "0xd010b3c1ba5d1ff5");
// { placeId: "ChIJCfzUUPWnK4cR9R9dusGzENA", cid: "14992680804153106421" }
```

The review link is `https://search.google.com/local/writereview?placeid=<Place ID>`.

## One list is one spot

Google Maps ranks by distance from the searcher, so the list you see is ranked from where your map is. Each business card links to a free 3×3 geo-grid check on [PinHeat](https://pinheat.com/?utm_source=github&utm_medium=readme&utm_campaign=chrome-extension), which runs the same search from a grid of points around the business.

## Build and load from source

```sh
./build.sh          # writes dist/ and pinheat-extension-<version>.zip
```

Then open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick `dist/`. Works in Chrome, Edge and Brave.

## About PinHeat

PinHeat is a Google Maps rank tracker (geo-grid) for agencies and local businesses: https://pinheat.com

- **White-label reports on every account, the free one included.** Your agency's name and logo go on the PDF and PNG of
  any scan and on the live page your client opens, in place of PinHeat's. That page's address stays pinheat.com.
  [White-label reports](https://pinheat.com/white-label-reports)
- **One-time packs, no subscription.** From $9 for 2,000 points, and points never expire. A 7×7 scan costs $0.14 to
  $0.22, depending on the pack. [Pricing](https://pinheat.com/pricing)
- **The same features on every pack:** grids from 3×3 to 15×15, ranks checked to #100, scheduled scans, CSV export,
  share links, API and MCP server.
- **Prospects:** up to 100 businesses in an area, with what each listing lacks, such as a website or reviews.
- **AI answers:** whether ChatGPT, Gemini and Google AI Mode name the business.
- **Free check without signup:** a 3×3 grid, 3 a day. [Free rank checker](https://pinheat.com/free-google-maps-rank-checker)

## License

MIT
