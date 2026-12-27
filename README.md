# AirDeck Arcade

An independent, browser-based multiplayer party arcade prototype inspired by the idea of using phones as controllers for a shared TV or desktop screen. It is not affiliated with AirConsole and does not reuse AirConsole game assets or source code.

## Included

- TV / desktop host lobby with six-character room codes and QR join link.
- Phone controller view that opens in a mobile browser.
- Peer-to-peer controller signaling and WebRTC data channels through PeerJS.
- Four original mini-games: Neon Rally, Cosmic Dodge, Paddle Arena, and Quiz Clash.
- Responsive interface, 16:9 HD canvas rendering, keyboard fallback for host testing, PWA manifest, and basic offline shell caching.

## Run locally

Because the project uses browser APIs and a service worker, serve the folder over HTTP instead of opening `index.html` directly.

```bash
python -m http.server 4173
```

Then open `http://localhost:4173` on the host screen. Open the same site on phones, or scan the QR code shown in the host lobby.

## Deploy to Vercel

Import this folder as a static project or connect the repository to Vercel. No build command is required; the project root is the output directory.

## Important networking note

Room discovery/signaling uses the public PeerJS cloud service and game inputs travel over WebRTC data channels. It requires an internet connection, compatible browser permissions/network behavior, and availability of that third-party signaling service. It is a prototype, not a managed production multiplayer backend. For production scale, replace the public signaling service with a controlled signaling service and add authoritative server-side game state, room expiry, abuse controls, and automated browser/device tests.

## Verification

The source should be syntax-checked with `node --check app.js`. Multiplayer across separate devices still needs a real two-device test on the deployed URL; that test cannot be inferred from a successful static build.
