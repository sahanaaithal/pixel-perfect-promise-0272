# Kaarya

Kaarya is a voice-first construction site log for workers, small contractors and site supervisors. The prototype supports Kannada, Hindi and English, with a worker update flow and a contractor dashboard.

## Run with Docker Compose

Install Docker Desktop or Docker Engine with the Compose plugin, then run:

```sh
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). Stop the app with `Ctrl+C`; run `docker compose down` to remove its container.

## Run without Docker

Install Bun, then run:

```sh
bun install
bun run dev --host 0.0.0.0 --port 8080
```

Open [http://localhost:8080](http://localhost:8080).

## Features

- Select Kannada, Hindi or English before speaking.
- Use actual browser speech recognition where available; the app asks for microphone access and reports denied permission, missing microphones and unsupported browsers.
- Edit a transcript or use keyboard/system dictation when speech recognition is unavailable. There is no Wispr Flow API integration.
- Categorize updates locally into completed work, materials required, pending tasks and site issues.
- Attach up to five photos to each worker update. Images are resized and compressed before saving.
- Review chronological updates, filter by date and category, and print or download a daily report.
- Start with multilingual demonstration updates and restore them with **Reset demo data**.

## Data and browser support

Updates and photo attachments are stored in the browser's local storage on the device running Kaarya. They remain after a refresh, but are not synchronized to other devices. Resetting the demonstration data replaces all saved updates on that browser with the original sample set.

Speech recognition depends on browser support and may need an internet connection. Microphone access requires HTTPS or `localhost`. The app uses no paid AI or speech service and needs no API keys.

## Checks

```sh
bunx vitest run src/test/kaarya.test.ts src/test/app-routing.test.tsx
```