# BDM Tracker API

Node.js + Express backend for the BDM Tracker. Reads/writes deal data from a Google Sheet.

## Quick Start

```bash
npm install
npm start
```

## Environment Variables

Set these in Zeabur dashboard (or a local `.env` file for development):

| Variable | Description |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Service Account email |
| `GOOGLE_PRIVATE_KEY` | Service Account private key (PEM) |
| `GOOGLE_SHEET_ID` | Google Sheet ID from the URL |

## API

### `GET /api/deals`
Returns all deals as a JSON array.

### `POST /api/update`
Updates a deal's follow-up date and note.

**Body:**
```json
{
  "id": 1,
  "next_follow_up_date": "2026-03-20",
  "last_note": "Called client, very interested."
}
```

## Deploy to Zeabur

1. Push this folder to a Git repo.
2. Connect the repo in Zeabur.
3. Add the three environment variables above.
4. Zeabur will auto-detect Node.js and run `npm start`.
