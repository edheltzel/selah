<div align="center">

<img src="src/assets/mark.svg" alt="" width="84">

# Selah

**A quiet place to read the Bible every day.**

Read, listen, take notes and follow a plan. Run it on your own computer, keep it in a single file or host it yourself.

[Install](#install) · [Use it on your phone](#use-it-on-your-phone) · [Add translations](#add-nlt-niv-and-cev) · [Host your own](#host-your-own-on-cloudflare)

<img src="docs/images/hero.webp" alt="Selah's Today page on a computer, with John 3 open on a phone in front of it" width="100%">

</div>

## What you can do

<table>
<tr>
<td width="25%"><img src="docs/images/plans.webp" alt="Reading plans with progress bars"></td>
<td width="25%"><img src="docs/images/chapters.webp" alt="Chapters of John with the first two ticked as read"></td>
<td width="25%"><img src="docs/images/notes.webp" alt="Notes on Psalm 23:4 and John 3:16"></td>
<td width="25%"><img src="docs/images/listen.webp" alt="Listening options for Psalm 23"></td>
</tr>
<tr valign="top">
<td><b>Follow a plan</b><br>Start with one of five, or build your own.</td>
<td><b>Keep your place</b><br>Continue at the verse you left and tick off chapters.</td>
<td><b>Remember it</b><br>Save notes, highlights and bookmarks.</td>
<td><b>Listen</b><br>Use a voice on your device or open a YouVersion recording.</td>
</tr>
</table>

You also get a verse for each day, a reading diary and search. The full King James Version is built in. You can read without an account.

## Install

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/) 24.12 or newer. Check Node with `node --version`.

**1. Get Selah**

```sh
git clone https://github.com/edheltzel/selah.git
cd selah
```

**2. Build it**

```sh
npm ci
npm run portable
```

The first build downloads about 95 MB of voice files. Allow about 1 GB of disk space in total.

**3. Start it**

```sh
npm start
```

Open **<http://127.0.0.1:4173>**. Press <kbd>Ctrl</kbd> + <kbd>C</kbd> in the terminal to stop Selah.

> [!TIP]
> Selah starts on NLT, which needs a [key](#add-nlt-niv-and-cev). To read right away, open **Bible** and choose **KJV**.

### Or keep it in one file

The build also makes `dist/Selah.html`, a 7 MB file with the whole app and the KJV inside. Copy it somewhere safe and open it in a browser. It works offline and needs no server, but it has no accounts or downloadable voices.

### Update

Stop Selah, then run:

```sh
git pull
npm ci
npm run portable
npm start
```

## Use it on your phone

Selah only accepts connections from the computer it runs on. [Tailscale](https://tailscale.com/download) can share it privately with your other devices. Install it on both, then run this on the computer:

```sh
tailscale serve --bg 4173
```

Tailscale prints a private `https://` address. If Selah is running, stop it with <kbd>Ctrl</kbd> + <kbd>C</kbd>. Start it again with that address, without a slash at the end:

```sh
SELAH_ORIGIN=https://your-computer.your-tailnet.ts.net npm start
```

In Windows PowerShell:

```powershell
$env:SELAH_ORIGIN="https://your-computer.your-tailnet.ts.net"; npm start
```

Open the same address on your phone. The computer must stay on. Sign in through this address on every device, including the computer.

## Add NLT, NIV and CEV

These translations are licensed, so you need your own API key. KJV needs nothing.

1. Create an account at [API.Bible](https://api.bible/) and request access to the New Living Translation, New International Version 2011 and Contemporary English Version.
2. Make a text file named `.dev.vars` in the `selah` folder. Put this line in it, with your own key:

   ```text
   API_BIBLE_KEY=your-key
   ```

3. Restart Selah and choose a translation in **Bible**.

Git ignores `.dev.vars`. Never share the key or commit it. If a translation isn't available, Selah shows the KJV and says so.

## Host your own on Cloudflare

This puts Selah on a public web address, with accounts that sync between devices. You need a [Cloudflare account](https://dash.cloudflare.com/sign-up). Finish steps 1 and 2 of [Install](#install) first.

> [!WARNING]
> Anyone who finds the address can create an account. For a private copy, use [Tailscale](#use-it-on-your-phone) instead.

**1. Sign in and create a database**

```sh
npx wrangler login
npx wrangler d1 create selah-reader
```

If Wrangler offers to edit your configuration, choose no.

**2. Edit `wrangler.jsonc`**

- Change `name` to your own, such as `my-selah`. It becomes part of the web address.
- Replace `database_id` with the ID from step 1.

**3. Set up the database and deploy**

```sh
npx wrangler d1 execute selah-reader --remote --file cloudflare/schema.sql
npm run build:cloud
npx wrangler deploy
```

**4. Add the password secret**

```sh
node -e "console.log(crypto.randomBytes(32).toString('hex'))" | npx wrangler secret put PEPPER
```

Accounts won't work until you do this. Set it once and leave it: changing `PEPPER` locks everyone out of their account.

**5. Add your API.Bible key, if you have one**

```sh
npx wrangler secret put API_BIBLE_KEY
```

Open the address Wrangler printed in step 3. To update later, pull the changes, then run `npm ci`, `npm run build:cloud` and `npx wrangler deploy`.

## Your data

| How you use Selah | Where your reading is saved |
| --- | --- |
| Without an account | In that browser. Clearing its site data erases it. |
| Signed in on your computer | `~/Library/Application Support/Selah/accounts.sqlite` |
| Signed in on Cloudflare | In your Cloudflare D1 database |

- **Back up:** stop Selah, then copy the `Selah` folder shown above.
- **Move it:** stop Selah, copy the files to the new folder and rename the old one. From then on, start Selah with `SELAH_HOME=/path/to/folder npm start` (PowerShell: `$env:SELAH_HOME="C:\path\to\folder"; npm start`). Once you can sign in, you can delete the old copy.
- **Passwords:** there is no email reset, so save yours in a password manager.

## If something goes wrong

| Problem | Try this |
| --- | --- |
| The build stops at a Kokoro download | Check your connection and run `npm run portable` again. |
| `EADDRINUSE` when starting | Selah may already be running, so stop it first. To use another port, run `PORT=4180 npm start` (PowerShell: `$env:PORT=4180; npm start`) and open <http://127.0.0.1:4180>. If you use Tailscale, run `tailscale serve --bg 4180` too. |
| "Open Selah at its original address" | Use `127.0.0.1`, not `localhost`. If you set `SELAH_ORIGIN`, use that address on every device. |
| NLT, NIV or CEV shows KJV | Check the key and that API.Bible approved the translation, then restart. |

## Work on Selah

```sh
npm run dev
```

This opens a live-reloading copy at <http://127.0.0.1:5173>. See the [file map](FOLDER.md) for where things live and the [design notes](docs/README.md) for tests, licensing and architecture.

## Credits

Selah uses the public domain King James Version from [Open Bibles](https://github.com/seven1m/open-bibles) and [Bible-API.com](https://bible-api.com/), voices from [Kokoro](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) and icons from [Lucide](https://lucide.dev/). See [third-party licenses](public/licenses.txt) and the [speech runtime notices](public/ort-notices.txt).

## License

Selah's own code uses the [MIT License](LICENSE). The program that speaks the downloadable voices includes [eSpeak NG](src/client/audio/espeak/FOLDER.md), which is GPL-3.0-or-later. If you share or host a copy that includes it, you must also follow the GPL and offer its source. The Bible translations, fonts and other parts keep [their own terms](public/licenses.txt).
