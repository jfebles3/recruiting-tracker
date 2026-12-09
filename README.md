# Recruiting Tracker

A local web app that runs a track and field transfer search: which coaches replied, who is waiting on you, what each team's 400m hurdles group runs, and when grad-school deadlines land. It reads recruiting email from Gmail (read-only) and turns it into a to-do list, a funnel, charts and a map.

Python standard library on the back end, one HTML file with plain JavaScript on the front end. No frameworks, no build step, nothing hosted: it runs on your own computer at `http://127.0.0.1:8417`.

## Features

- **Today**: replies to answer, follow-ups due, a recruiting funnel (emailed → replied → talking → offer) and reply rates by conference.
- **Schools**: every school with its stage, last contact and the coach's target mark. The stage is read from the email thread, including "no" replies.
- **Mail**: every coach email, matched to its school by address and thread.
- **Grad apps**: application status read from grad schools' own emails, with researched deadlines.
- **Marks**: race history and PR chart, plus where your PR fits against each team's 400H group.
- **Map**: every school on a US map, colored by stage.
- **Calendar**: deadlines, replies, calls and follow-ups, with an `.ics` export.
- **Search**: Ctrl+K to jump to any school, coach, email or page.
- **Drafts**: email templates that fill in the coach, school and PR. The app never sends email; you copy the draft into Gmail.

## Run it

Needs Python 3.12 or newer.

```
python app.py
```

A fresh clone starts with the example profile in `example/` and no schools. To use your own data:

1. Copy `example/` to `private/`. `private/` is git-ignored, so your details never get committed.
2. In `private/profile.json`, set your name, PR, home school and the path to your school spreadsheet.
3. To read Gmail, create a Google Cloud OAuth client (Desktop app, Gmail API, scope `gmail.readonly`), save it as `client_secret.json` next to `app.py`, then click **Connect Gmail** in Settings.

## Privacy

- Gmail access is read-only. The app cannot send, delete or change mail.
- Everything stays on your computer in `recruit.db`. The server only listens on 127.0.0.1.
- `private/`, `recruit.db`, `client_secret.json` and `token.json` are git-ignored.

## Tests

```
python test_app.py
```
