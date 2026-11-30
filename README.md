# Kaarya — say it on site, it goes in the register

Kaarya (ಕಾರ್ಯ / कार्य, "work") is a voice-first site log for construction workers and small contractors.
A worker presses their thumb on the screen and talks in **Kannada, Hindi or English**. While they speak,
Kaarya sorts each sentence into **work done, materials to order, jobs still left and problems**, and files
it in the contractor's **site register** on another device, live. The contractor orders materials,
resolves problems and ticks off jobs; the worker sees those stamps come back on their own updates.

No typing, no forms, no API keys.

## Run it

```sh
docker compose up --build
```

Open **http://localhost:8080** in Chrome or Edge (their built-in speech recognition is what listens).
The app starts with sample entries so the register is never empty. No `.env` file and no keys are needed.

- **Worker desk:** http://localhost:8080/?view=worker
- **Site register:** http://localhost:8080/?view=register

To try the live sync, open the worker desk and the register in two windows (or a phone and a laptop on
the same network) and send an update.

The microphone needs `localhost` or HTTPS. From a phone on the same Wi-Fi over plain `http://<laptop-ip>:8080`,
the in-app mic is blocked by the browser, but the keyboard's own voice typing (Gboard, iOS dictation) works
in the text box and is sorted the same way.

### Environment variables

All optional; see [.env.example](.env.example).

| Variable           | Default                 | What it does                                                      |
| ------------------ | ----------------------- | ----------------------------------------------------------------- |
| `KAARYA_SITE_NAME` | `Demo site, Bengaluru`  | Site name on the register until someone renames it in the app.    |
| `KAARYA_SITE_CODE` | empty                   | When set, each browser must enter this code once to read or post. |
| `KAARYA_DATA_DIR`  | `/data` (Docker volume) | Where the SQLite site log and photos are stored.                  |

## What the worker does

1. Picks a language (rubber stamps: ಕನ್ನಡ / हिन्दी / English) and enters a name once.
2. Presses the thumbprint and speaks. The print ripples with their voice level.
3. Watches each sentence drop into a wooden sorting rack as a paper slip: _Done_, _Materials needed_,
   _Still to do_, _Problems_, or _Not sorted_. Quantities are read out of speech in all three languages
   ("ಹತ್ತು ಚೀಲ ಸಿಮೆಂಟ್" → Cement × 10 bags, "दो हज़ार ईंट" → Bricks × 2,000).
4. Drags a slip to another box, or taps it, if it landed in the wrong place.
5. Presses **Hear it** to have the sorted summary read back aloud in their language.
6. Adds up to five photos and presses the **Send** stamp. With no signal, the update waits on the phone and
   goes when the network returns.

The whole worker interface is in the worker's chosen language.

## What the contractor sees

- An open **site register**: each day's entries on ruled pages, with the worker's own words in their script,
  time-stamped, with taped-in photos.
- Index tabs for the last 14 days and a tape-measure timeline of when updates came in.
- **Materials to order** as carbon-copy requisition chits that add up repeat requests across languages
  (three workers asking for 15 bags each → one chit for 45 bags), stamped _Ordered_ and then _Received_.
- **Open problems** in red pen, urgent ones first (danger, injury, fire, ಅಪಾಯ, खतरा…).
- **Still to do** as a highlighted checklist.
- A daily report to **send on WhatsApp**, print, or download.

## How it works

| Part           | Where                                                                                | Notes                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Speech to text | Browser Web Speech API (`kn-IN`, `hi-IN`, `en-IN`)                                   | Free, no key. Runs in Chrome and Edge, which send audio to their vendor's speech service.                                                                                                                           |
| Sorting        | [src/lib/classify.ts](src/lib/classify.ts), [src/lib/lexicon.ts](src/lib/lexicon.ts) | Runs on the device, instantly. Weighted trilingual keywords, negation ("ಮುಗಿದಿಲ್ಲ", "पूरा नहीं हुआ"), "cement ran out" as a request, clause splitting for speech without punctuation, quantity and unit extraction. |
| Read-back      | Browser `speechSynthesis`                                                            | Uses an installed Kannada/Hindi/English voice; says so if the device has none.                                                                                                                                      |
| Site log       | [src/server/db.server.ts](src/server/db.server.ts)                                   | SQLite (`node:sqlite`), photos stored as blobs, every change logged with who and when.                                                                                                                              |
| Live sync      | [src/routes/api/events.ts](src/routes/api/events.ts)                                 | Server-Sent Events push a version number; boards refetch. Falls back to polling.                                                                                                                                    |
| Offline        | [src/lib/sync.tsx](src/lib/sync.tsx)                                                 | Outbox in IndexedDB; retries are idempotent on the server.                                                                                                                                                          |
| App            | TanStack Start (React 19, Vite), Tailwind v4, Motion                                 | One route (`/?view=worker                                                                                                                                                                                           | register`). |

Third-party services at runtime: only the browser's built-in speech recognition. There are no paid APIs.

## Develop

```sh
bun install                  # or: npx bun install
bun run dev --port 8080      # dev server; data goes to ./.data
bunx vitest run              # tests: classifier, model, database, routing
bunx tsc --noEmit
bun run lint
```

## Limits of this prototype

- Speech recognition depends on the browser: Chrome/Edge yes, Firefox no. Typing and keyboard dictation always work.
- Sorting is keyword-based. It handles the common site vocabulary in three languages; anything it cannot place
  goes to _Not sorted_ for the worker to file by hand.
- The Kannada and Hindi interface text was written for this prototype and should be checked by native speakers
  from the site team.
- One server per site; there are no user accounts beyond the optional shared site code.
