# study-english backend

NestJS API for pronunciation assessment and vocabulary. Architecture, environment variables and conventions:
[docs/architecture/floor-plan.md](../docs/architecture/floor-plan.md). Deployment: [deploy/README.md](../deploy/README.md).

## Run locally
Needs Node 24 (see `.nvmrc`).

```bash
npm install
npx prisma generate
cp .env.example .env      # defaults: fake scoring engine, in-memory storage, no login
npm run start:dev         # http://localhost:3000
```

The frontend must be listed in `CORS_ORIGIN` (default `http://localhost:3001`, so start it with `npm run dev -- -p 3001`).

## Test
```bash
npm run lint && npx tsc --noEmit
npm test                  # unit
npm run test:e2e          # HTTP, in memory
```

Some e2e tests are skipped until you point them at the real thing. CI runs the first two on every change.

| Variable | Enables |
|---|---|
| `TEST_DATABASE_URL` | Prisma repositories and row level security, on a **throwaway**, migrated, local Postgres without TLS |
| `TEST_FFMPEG` | Audio conversion with this ffmpeg binary, e.g. `ffmpeg` |
| `TEST_AZURE_SPEECH_KEY`, `TEST_AZURE_SPEECH_REGION`, `TEST_AZURE_WAV` | One call to Azure Speech (uses quota). The WAV is 16 kHz mono, someone saying "Good morning." |

On Windows, PowerShell can speak that sample:

```powershell
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo 16000, Sixteen, Mono
$voice.SetOutputToWaveFile("$env:TEMP\good-morning.wav", $format); $voice.Speak("Good morning."); $voice.Dispose()
$env:TEST_AZURE_WAV = "$env:TEMP\good-morning.wav"; $env:TEST_AZURE_SPEECH_KEY = "..."; $env:TEST_AZURE_SPEECH_REGION = "southeastasia"
npm run test:e2e -- external-tools
```
