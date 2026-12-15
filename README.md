# Email templates — 44 languages

Send admin **test emails** for email templates across **44 locales** via your project’s admin API, optionally capture inbox evidence from Gmail (PNG + PDF).

**Project path:** `d:\Email Template for 44 language`

Environment variable names are **generic** (no product-specific prefix). Point them at whichever Stage/UAT host and website your templates use.

---

## Prerequisites

- **Node.js** (LTS recommended)
- **npm**
- For Gmail capture: **Google Chrome** (Playwright uses `channel: 'chrome'`)

One-time setup:

```bash
cd "d:\Email Template for 44 language"
npm install
```

For capture / UAT Playwright flows:

```bash
npx playwright install chromium
```

---

## Configuration (`.env`)

All scripts read **`d:\Email Template for 44 language\.env` from disk** (with `override: true`). **Save the file** before running; unsaved editor changes are ignored.

### Send settings

| Variable | Description | Example |
|----------|-------------|---------|
| `ADMIN_API_TOKEN` | Bearer JWT from your admin panel | *(paste fresh token)* |
| `EMAIL_RECIPIENT` | Recipient inbox | `you@example.com` |
| `EMAIL_TEMPLATE` | Template key | `failed_payment_1` |
| `EMAIL_WEBSITE` | `website` field for the API | `infochecker.com` |
| `EMAIL_API_URL` | `POST` send-test endpoint | `https://stageapi.reversly.com/api/admin/send_test_email` |
| `EMAIL_ORIGIN` | `Origin` / `Referer` header | `https://stage.infochecker.com` |
| `EMAIL_LANGS` | Comma-separated locales; if omitted, default list in code applies | 44 codes (see below) |
| `EMAIL_SEND_DELAY_MS` | Ms between API calls | `600` |
| `EMAIL_DRY_RUN` | `true` = log only, no API sends | `false` for live send |

**Per project:** set `EMAIL_API_URL`, `EMAIL_ORIGIN`, `EMAIL_WEBSITE`, and `ADMIN_API_TOKEN` from that project’s Stage admin. Template keys must exist for the chosen `EMAIL_WEBSITE`.

Example combinations that teams use (adjust to your infra):

| Use case | Typical `EMAIL_API_URL` | Typical `EMAIL_WEBSITE` |
|----------|-------------------------|-------------------------|
| Reversly / Infochecker Stage | `https://stageapi.reversly.com/api/admin/send_test_email` | `infochecker.com` |
| Another product Stage API | `https://<stage-api-host>/api/admin/send_test_email` | `<site-host>` |

### Cloudflare Access (protected APIs)

| Variable | Description |
|----------|-------------|
| `CF_ACCESS_CLIENT_ID` | Service token ID |
| `CF_ACCESS_CLIENT_SECRET` | Service token secret |

Used for protected hosts (see `cfAccess.ts`). Many Stage APIs work with **Node fetch** + these headers; UAT may require Playwright.

### Gmail capture settings

| Variable | Description |
|----------|-------------|
| `GMAIL_SEARCH_QUERY` | Gmail search (default: `to:{EMAIL_RECIPIENT} newer_than:1d`) |
| `GMAIL_CAPTURE_COUNT` | Number of messages to capture | `44` |
| `EMAIL_CAPTURE_AFTER_SEND` | `true` = capture right after send script |
| `GMAIL_CAPTURE_WAIT_MS` | Wait before capture (delivery time) | `180000` |
| `GMAIL_LOGIN_TIMEOUT_MS` | Manual Gmail login wait | `600000` |
| `GMAIL_PROFILE_PATH` | Chrome profile (default: `./.gmail-profile`) |
| `EVIDENCE_BASE_PATH` | Output root (default: `D:/Automation attachment`) |

### All 44 API language codes

Use as one line for `EMAIL_LANGS`:

```text
ar,bg,bn,bs,cs,da,de,el,en,es,et,fi,fil,fr,he,hi,hr,hu,id,it,ja,ko,lt,lv,ms,nl,no,pl,pt,pt-br,ro,ru,sk,sl,sr,sv,th,tk,tr,uk,vi,yue,zh,zu
```

The send script sends **lowercase** codes to the API (`en`, `pt-br`, …).

### Security

- **Do not commit** `.env` (tokens and CF secrets).
- Admin JWTs often expire after ~1 hour; refresh `ADMIN_API_TOKEN` when you see **401**.

---

## NPM scripts

| Command | What it does |
|---------|----------------|
| `npm run start:send-test-email-44` | Send test email per language |
| `npm run start:send-test-email-44-dry` | Dry run (no HTTP sends) |
| `npm run send-and-capture:email-templates` | Send then Gmail PNG + PDF capture |
| `npm run capture:email-templates-44` | Capture only (inbox must already have messages) |

---

## How to run (send 44 languages)

1. Open terminal in the project folder.
2. Edit and **save** `.env`:
   - Set `ADMIN_API_TOKEN` (fresh).
   - Set `EMAIL_RECIPIENT`, `EMAIL_TEMPLATE`, `EMAIL_WEBSITE`, `EMAIL_API_URL`, `EMAIL_ORIGIN`.
   - For live sends: `EMAIL_DRY_RUN=false` (or remove that line).
3. Run:

   ```bash
   npm run start:send-test-email-44
   ```

4. Confirm console: `Done: 44/44 succeeded.`
5. Open the printed **summary** path under `D:\Automation attachment\send-test-email-<timestamp>\summary.json`.
6. Check Gmail at the recipient; messages with the same subject may appear in **one thread** — open the conversation to see all locales.

---

## Send + capture evidence

1. Log into Gmail once using the capture profile (script opens Chrome on first run).
2. Set in `.env`:
   - `EMAIL_CAPTURE_AFTER_SEND=true`
   - `GMAIL_CAPTURE_COUNT=44`
   - `GMAIL_SEARCH_QUERY=to:your@email.com newer_than:1d`
3. Run:

   ```bash
   npm run send-and-capture:email-templates
   ```

Output layout:

```text
D:\Automation attachment\send-test-email-<timestamp>\
  summary.json
  gmail-capture\
    screenshots\
    pdf\
    capture-summary.json
```

Or send first, then capture only:

```bash
npm run start:send-test-email-44
npm run capture:email-templates-44
```

---

## Troubleshooting

| Symptom | Likely cause | Action |
|---------|----------------|--------|
| **401** on all languages | Expired or wrong admin token | New JWT for the same API host you configured |
| **400** Data not found | Template not on that `website` | Match `EMAIL_TEMPLATE` + `EMAIL_WEBSITE` |
| **403** Cloudflare | Protected host / token scope | Check CF vars; try Stage API; UAT may need infra |
| **0 emails** but script “OK” | Dry run enabled | `EMAIL_DRY_RUN=false` |
| Only **one** email in Gmail | Threading or bad locale codes | Open thread; ensure lowercase langs in API |
| Capture finds **&lt; 44** rows | Slow delivery or search too narrow | Increase `GMAIL_CAPTURE_WAIT_MS`; tighten `newer_than` after send |

---

## Main files

| File | Role |
|------|------|
| `send_test_email_44.ts` | Send loop + optional post-send capture |
| `capture_email_templates_44.ts` | Gmail capture CLI |
| `gmailCapture.ts` | Shared Gmail PNG/PDF logic |
| `env.ts` | Load `.env` from disk |
| `emailLang.ts` | 44 language list and API code normalization |
| `cfAccess.ts` | Cloudflare Access headers for protected API hosts |

---

## Quick checklist

- [ ] `npm install` done  
- [ ] `.env` saved  
- [ ] `EMAIL_DRY_RUN=false` for real sends  
- [ ] Fresh `ADMIN_API_TOKEN`  
- [ ] Correct template + website + API URL  
- [ ] `npm run start:send-test-email-44`