# Kaarya — say it on site, it goes in the register

Kaarya (ಕಾರ್ಯ / कार्य, "work") is a voice-first site log for construction workers and small contractors.
A worker presses their thumbprint and talks in **Kannada, Hindi or English**. While they speak, Kaarya
sorts each sentence into **work done, materials to order, jobs still left and problems**, and files it in
the contractor's **site register**, live on every other device. The contractor orders materials, resolves
problems and ticks off jobs, and the worker sees those stamps come back on their own updates.

No typing, no forms, no API keys.

![Kaarya home: the worker's tag and the site register](docs/screenshots/home.jpg)

## Run it

```sh
docker compose up --build
```

Open **http://localhost:8080** in Chrome or Edge. The app starts with sample entries so the register is
never empty. No `.env` file and no keys are needed.

- **Worker desk:** http://localhost:8080/?view=worker
- **Site register:** http://localhost:8080/?view=register

Open both in two windows (or a phone and a laptop on the same network) and send an update to watch it
arrive in the register.

## The worker's side

### Press your thumb and speak

The worker picks a language with a rubber stamp (ಕನ್ನಡ, हिन्दी or English) and enters their name once.
Kaarya draws them a thumbprint from their name: workers who sign the wage register with a thumb now press
it to speak. While they talk, the print ripples, a pen-line trace under it follows their voice, and a
timer runs. The words appear on ruled paper as they are recognised; unfinished words show in pencil.

![Worker desk mid-sentence in Kannada: thumbprint listening, voice trace, words appearing, slips sorted](docs/screenshots/worker-speaking.jpg)

### In Kannada, Hindi and English

The same moment in each language. Every label, prompt and box name follows the language the worker
picked, and quantities are read from their own words: _ಹತ್ತು ಚೀಲ_ (ten bags), _पंद्रह बोरी_
(fifteen sacks), _two loads_.

| ಕನ್ನಡ                                                           | हिन्दी                                                           | English                                                            |
| --------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Worker desk in Kannada](docs/screenshots/worker-speaking.jpg) | ![Worker desk in Hindi](docs/screenshots/worker-speaking-hi.jpg) | ![Worker desk in English](docs/screenshots/worker-speaking-en.jpg) |

### Sorted while they speak

Every finished phrase drops into a wooden pigeonhole rack as a paper slip, and a few ink motes drift from
the words into the box it was filed in. Kaarya reads quantities out of speech in all three languages:
"ಇನ್ನೂ ಹತ್ತು ಚೀಲ ಸಿಮೆಂಟ್ ಬೇಕು" becomes **Cement × 10 bags**. Anything it cannot place waits in
_Not sorted_. A wrong slip can be dragged to another box, or tapped to choose one.

![The sorting rack: done, materials, still to do, problems, not sorted](docs/screenshots/sorting-rack.jpg)

### Hear it, then stamp it

**Hear it** reads the sorted summary back aloud in the worker's language, for anyone who doesn't read
comfortably. Up to five photos can go with an update. The **Send** stamp comes down with a small ink splash,
and the slips lift out of the rack and fly up to the _Site register_ tab: the update has been posted.
With no signal, the update waits on the phone and goes when the network returns.

![The sent stamp on the worker's screen](docs/screenshots/sent-stamp.jpg)

### The whole screen speaks their language

The worker desk is fully in Kannada, Hindi or English, and works on a phone.
Earlier updates show what the contractor has done with them: "ಆರ್ಡರ್ ಆಗಿದೆ" / "ऑर्डर हो गया" (ordered),
"ಬಂದಿದೆ" (received), "ಸರಿಯಾಗಿದೆ" (fixed).

| Worker desk on a phone, in Hindi                                      | What came back from the contractor                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| ![Worker desk on a phone in Hindi](docs/screenshots/worker-phone.jpg) | ![Earlier updates with the contractor's stamps](docs/screenshots/worker-history.jpg) |

## The contractor's side

### The site register

Each day's entries are written into a ruled register: time, the worker's thumbprint and name, their own
words in their own script, and the sorted lines marked the way a site office marks paper. A green tick is
done, a carbon chit is a material, a highlighter is a job still to do, and red pen is a problem. Photos are
taped in and open full size. Any line can be refiled under another heading. An update that arrives while the
register is open writes itself in, left to right, under a fading highlighter.

![The site register: entries on the left, what needs action on the right](docs/screenshots/register.jpg)

![Ledger entries in three languages with sorted, marked lines](docs/screenshots/register-entries.jpg)

### Spoken in Hindi or Kannada, read in English

A contractor who reads English doesn't have to read Kannada or Devanagari script. With **Read in English**
on, each Kannada and Hindi line in the register gets a short English line, built on the device from the
same site vocabulary the sorter uses: _Done: brickwork — 2 rooms_, _Need 15 bags of cement_,
_Problem: scaffolding loose — third floor (danger)_. The worker's own sentence is always kept beside it,
and a line the vocabulary doesn't cover simply stays in the original language.

| The worker speaks…                                                             | …the contractor reads                                                                              |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| ![Worker desk in Hindi, mid-sentence](docs/screenshots/worker-speaking-hi.jpg) | ![The same Hindi update in the register with English lines](docs/screenshots/entry-hi-english.jpg) |
| ![Worker desk in Kannada, mid-sentence](docs/screenshots/worker-speaking.jpg)  | ![A Kannada update in the register with English lines](docs/screenshots/entry-kn-english.jpg)      |

![Open problems in English, with the worker's Hindi sentence underneath](docs/screenshots/issues-english.jpg)

### A day at a glance

Index tabs cover the last 14 days. A tape-measure timeline pins every update to the hour it came in;
hovering a pin shows who said what.

![Tape-measure timeline of the day's updates](docs/screenshots/timeline.jpg)

### What needs doing

- **Open problems** in red pen, urgent ones first (danger, injury, fire, ಅಪಾಯ, खतरा…), each with how long
  it has been open.
- **Materials to order** as carbon-copy requisition chits that add up requests across workers and
  languages. Four cement requests from three workers become one chit for 55 bags. Each chit is stamped
  **Ordered**, then **Received**.
- **Still to do** as a highlighted checklist.
- A tally for the day in hand-drawn strokes.
- The day's report goes out on **WhatsApp** in one tap, or prints or downloads.

| Action sheet after ordering cement                                                                                  | The register on a phone                                     |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| ![Tally, open problems, material chits stamped Ordered and Received, to-do list](docs/screenshots/action-sheet.jpg) | ![Register on a phone](docs/screenshots/register-phone.jpg) |

## How it works

| Part            | Where                                                                                | Notes                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Speech to text  | Browser Web Speech API (`kn-IN`, `hi-IN`, `en-IN`)                                   | Free, no key. Chrome and Edge, which send audio to their vendor's speech service.                                                                                                                              |
| Sorting         | [src/lib/classify.ts](src/lib/classify.ts), [src/lib/lexicon.ts](src/lib/lexicon.ts) | On the device, instantly. Weighted trilingual keywords, negation ("ಮುಗಿದಿಲ್ಲ", "पूरा नहीं हुआ"), "cement ran out" as a request, clause splitting for speech without punctuation, quantity and unit extraction. |
| Voice capture   | [src/lib/speech.ts](src/lib/speech.ts)                                               | Restarts after pauses, de-duplicates Android results, keeps unfinished words when you press Send.                                                                                                              |
| Read-back       | Browser `speechSynthesis`                                                            | Uses an installed Kannada/Hindi/English voice and says so when the device has none.                                                                                                                            |
| Site log        | [src/server/db.server.ts](src/server/db.server.ts)                                   | SQLite (`node:sqlite`); photos stored as blobs; every change logged with who and when.                                                                                                                         |
| Live sync       | [src/routes/api/events.ts](src/routes/api/events.ts)                                 | Server-sent events push a version number and boards refetch; polling takes over if the stream drops.                                                                                                           |
| Offline         | [src/lib/sync.tsx](src/lib/sync.tsx)                                                 | Outbox in IndexedDB; retried sends are recognised by id and stored once.                                                                                                                                       |
| Look and motion | [src/styles.css](src/styles.css), [src/components/kaarya](src/components/kaarya)     | Generated paper, concrete and wood textures; generated thumbprints; spring physics and a small ink-particle layer, all off under "reduce motion".                                                              |
| App             | TanStack Start (React 19, Vite), Tailwind v4, Motion                                 | One route: `/?view=worker` and `/?view=register`.                                                                                                                                                              |

The only third-party service at runtime is the browser's built-in speech recognition. No paid APIs.

### Environment variables

All optional; see [.env.example](.env.example).

| Variable           | Default                 | What it does                                                      |
| ------------------ | ----------------------- | ----------------------------------------------------------------- |
| `KAARYA_SITE_NAME` | `Demo site, Bengaluru`  | Site name on the register until someone renames it in the app.    |
| `KAARYA_SITE_CODE` | empty                   | When set, each browser must enter this code once to read or post. |
| `KAARYA_DATA_DIR`  | `/data` (Docker volume) | Where the SQLite site log and photos are stored.                  |

## Deploy a live link

The repository includes a [render.yaml](render.yaml) Blueprint that builds the same Docker image:
on render.com choose **New → Blueprint**, pick this repository and apply. The health check is
`/api/health`. On the free plan the service sleeps after a quiet spell; point an uptime monitor
(for example UptimeRobot) at `/api/health` every few minutes, or use a paid plan to keep it always on.

## Develop

```sh
bun install                  # or: npx bun install
bun run dev --port 8080      # dev server; data goes to ./.data
bunx vitest run              # tests: classifier, model, database, routing
bunx tsc --noEmit
bun run lint
```

## Limits and what's next

- Speech recognition depends on the browser: Chrome and Edge yes, Firefox no. Typing and the phone
  keyboard's own voice typing always work. From a phone over plain `http://<laptop-ip>:8080` the in-app
  microphone is blocked by the browser; the deployed HTTPS link does not have this limit.
- Sorting is keyword-based and covers common site vocabulary in three languages; what it cannot place goes
  to _Not sorted_ for the worker to file.
- The Kannada and Hindi interface text should be checked by native speakers from a site team.
- Next: self-hosted Indic speech recognition (no browser dependency), voice attendance (hajri), sending a
  material chit straight to the dealer, and more languages.
