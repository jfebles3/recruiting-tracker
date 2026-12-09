# Recruiting Tracker

A local web app for college track and field athletes looking to transfer. It reads your recruiting email from Gmail (read-only) and shows which coaches replied, who is waiting on you, how your PR compares to each team, and when application deadlines land.

It works for any event. Times like `1:52.30` and field marks like `7.45` are both handled, and charts flip direction for field events.

Python standard library on the back end, plain HTML, CSS and JavaScript on the front end. No frameworks, no build step, nothing to install, nothing hosted. It runs on your own computer at `http://127.0.0.1:8417`.

![Today](docs/screenshots/today.png)

**New here?** Jump to [Get started](#get-started). On Windows it's a download and a double-click.

## Try the demo

```
python app.py --demo
```

The demo uses a made-up 800m runner with 37 schools, coach conversations, a race history and application emails. It keeps its data in `demo.db` and never connects to Gmail.

| | |
|---|---|
| ![Schools](docs/screenshots/schools.png) | ![School page](docs/screenshots/school.png) |
| ![Marks](docs/screenshots/marks.png) | ![Map](docs/screenshots/map.png) |
| ![Calendar](docs/screenshots/calendar.png) | ![College apps](docs/screenshots/college-apps.png) |

## Features

- **Today**: one to-do list, most urgent first: replies to answer, what coaches are waiting on, deadlines, then follow-ups due. Also a recruiting funnel (emailed, replied, talking, offer) and reply rates by conference.
- **Schools**: every school with its stage, last contact and the coach's target mark. The stage is read from the email thread, including "no thanks" replies.
- **School page**: the full timeline of emails, calls and notes, plus how your PR compares to the team.
- **Mail**: every coach email, matched to its school by address and thread.
- **College apps**: application status read from each school's admissions emails.
- **Marks**: your race history and PR chart, and where your PR fits against each team.
- **Map**: every school on a US map, colored by stage.
- **Calendar**: deadlines, replies, calls and follow-ups, with an `.ics` export.
- **Search**: Ctrl+K jumps to any school, coach, email or page.
- **Drafts**: email templates that fill in the coach, school and your PR. The app never sends email. You copy the draft into Gmail and send it yourself.
- **Log bar**: type what happened on a call or visit. Logging a call moves the school to Talking.

## Get started

### Windows

1. Install [Python](https://www.python.org/downloads/) 3.12 or newer. In the installer, tick **Add python.exe to PATH**.
2. On this page, click the green **Code** button, then **Download ZIP**.
3. Unzip it somewhere you'll keep it, like `Documents`. Your data is saved in this folder, so don't leave it in `Downloads`.
4. Open the folder and double-click `start.cmd`. If Windows warns about a downloaded file, click **More info → Run anyway**.

The first run adds a **Recruiting Tracker** shortcut to your desktop and Start menu, then opens the app in your browser. After that, open it from the shortcut. No terminal needed.

### Mac and Linux

Install Python 3.12 or newer, download the ZIP as above, open a terminal in the folder, and run:

```
python3 app.py --install
python3 app.py
```

The first command adds a desktop shortcut (a `.command` file on a Mac, an app-menu entry on Linux). The second opens the app now.

### First time in the app

1. **Settings** opens first. Enter your name, event, PR, transfer term and current school. Everything stays on your computer.
2. **Schools**: add schools one at a time, or click **Import CSV**.
3. **Connect Gmail** (optional, see below) so the app can track replies for you.
4. **Settings → Look**: pick light, dark or your system theme, and an accent color. The moon or sun button at the bottom of the sidebar switches the theme anytime.

The app keeps running in the background so Gmail stays in sync. Clicking the shortcut again just opens the page. To stop it, use **Settings → Stop the app**.

### School CSV

Only the `school` column is needed. Headers are not case sensitive.

```
school,conference,coach,email,role,team_best,returning_best,program,notes,lat,lon
Oregon,Big Ten,Jordan Lee,jlee@uoregon.edu,Distance coach,1:47.90,1:48.60,MS Sport Science,,44.04,-123.07
Iowa State,Big 12,,,,,,,,,
```

- `team_best` and `returning_best` are the team's best mark in your event now and next season. They power the Marks page.
- `lat` and `lon` place the school on the map. About 60 Power Four schools are placed automatically.
- A school that appears twice gets a second coach, not a second row.

### Your own files

`example/` holds the starting templates and empty data files. To change them without committing your details, copy `example/` to `private/`. The app uses `private/` when it exists, and git ignores it.

- `templates.js`: email templates. Fill-ins: `{coach}`, `{school}`, `{pr}`, `{event}`, `{name}`, `{term}`, `{home}`.
- `results.json`: your race results, for example copied from TFRRS. Each result needs `date`, `meet`, `event` and `mark`. Your best mark in your main event becomes your PR.
- `deadlines.json`: application deadlines, keyed by `School|Program`.

### Connect Gmail

The app reads mail through Google's Gmail API with read-only access. Google requires you to register your own small app for this. It is free and takes about 15 minutes.

1. Go to https://console.cloud.google.com and sign in with the Gmail you use for recruiting.
2. Create a new project, for example `Recruiting tracker`, and select it.
3. Search for **Gmail API**, open it and click **Enable**.
4. Open **APIs & Services → OAuth consent screen** (it may be called **Google Auth Platform**) and click **Get started**. Use any app name, your own email for support and contact, and audience **External**.
5. Under **Audience → Test users**, add your own Gmail address.
6. Under **Clients → Create client**, pick **Desktop app**, then **Download JSON**.
7. Rename the file to `client_secret.json` and put it next to `app.py`.
8. Restart the app and open **Settings → Connect Gmail**. Google warns that it hasn't verified the app. That is expected, because you are the developer. Click **Continue** and allow read access.

The first sync looks back 180 days. To change that, set **Read Gmail from** in Settings. After that, the app checks for new mail every 5 minutes while it runs.

If Google asks you to reconnect every week, open **Audience** in the same console and click **Publish app**. It stays private to you.

## Privacy

- Gmail access is read-only. The app cannot send, delete or change mail.
- Everything stays on your computer in `recruit.db`. The server only listens on 127.0.0.1 and rejects requests from other sites.
- `private/`, all `.db` files, `client_secret.json` and `token.json` are git-ignored. Never upload them anywhere.

## Tests

```
python test_app.py
```

## License

MIT
