# December After Dark

A 3D surprise calendar for Advent, Easter hunts, and other events, built with React, PlayCanvas and PHP 8.2+. The 2026 showcase includes the original winter Advent calendar, **Easter in the Garden**, and **Night Sky Observatory**. The two event demos appear beside the Advent calendar on demo installations.

## Run locally

Requires Node.js 22.12+ and PHP with the mbstring and fileinfo extensions.

```sh
npm ci
npm run build
npm run serve
```

To use the maintainer studio locally, set a setup key you can retrieve. For instance, copy `app/config.example.php` to `app/config.php` and put a generated key there before starting the server. Open the public calendar at `http://127.0.0.1:8080/` and the studio at `http://127.0.0.1:8080/?maintain=1`.

## Maintain the calendar

1. Select **Make your own calendar** to sign up with an email address and password, or switch to **Sign in**. Each account has its own calendars. Calendar owners can add teammates under **Your account & team**. Teammates choose a new password on their first sign-in.
2. Create a season for a year and add one or more calendars to it. Start with the **Christmas Advent calendar**, **Easter egg hunt**, or **Other event** preset. Choose 1–48 doors, a cover artwork, and the calendar timezone. Unlock every door at once, release one per day, or set a separate opening time for each door. An optional closing time can close every door or leave previously opened doors available to that visitor. Under **Music playback**, choose **Repeat** or **Play once** per visit. Under **Calendar effects**, choose snowfall, falling pink petals, animated lighting, opening sparkles, sound effects, and vibration independently. **Scattered** gives each season its own arrangement. Choose **Grid** for regular rows and columns. Use a **3:2** cover for landscape or **2:3** for portrait. Under **Visitor view**, choose the standard interface, let visitors switch to distraction-free view, or start them in that view.
3. Edit each door. Add an optional short label or emoji, choose rectangular or egg-shaped doors, and select visible doors, hidden doors, hidden labels, or a mixed hunt. Mixed hunts use the **Hide this door in the hunt** checkbox in each door editor. Choose automatic placement or click locations on the saved cover artwork. Unplaced doors are scattered automatically. The hunt can show or hide the total count. Choose **Random** or one of five presets from **Extra small** to **Extra large** under **Door size**. The number scales with the door. Add a title and up to 30,000 characters of Markdown per language, along with an image, a media upload, or a YouTube video. Set **Surprise media format** to **Auto**, **Landscape**, **Portrait**, or **Square**. An optional HTTP or HTTPS **Surprise link** gives visitors a destination to open after the door unlocks. Use **Save and edit next door** to move through the month.
4. Open **Preview calendar** in Season settings to check the saved board and any completed doors as you work. The preview is private to the calendar's maintainers. Publish the season when all doors are ready, then use **View calendar** for its unique link. Visitors can switch between that owner's published calendars. December 1–24 remains the Christmas preset schedule.
5. In **Season settings**, open **WhatsApp share**. Send the published link to a chat or group with its cover preview. For Status, share or save the portrait JPEG, then paste the calendar link as its caption in WhatsApp.

Use JPEG, PNG, WebP, GIF or AVIF for pictures. For audio, MP3 is widely supported. For video, MP4 with H.264 and AAC works on most browsers. The studio also accepts WebM and supported Ogg media. The per-file application limit is 100 MB, subject to the PHP upload and request size limits.

In the door editor, add an optional **Door soundtrack** and choose **Play once** per opening or **Repeat**. The soundtrack plays only in the open surprise, and the calendar music pauses while that surprise is on screen. Visitors can play or pause the soundtrack in the detail view, including when autoplay is disabled or the door contains a YouTube video.

Under **Calendar appearance**, choose event-matched colors, a preset, or your own base and accent colors for the standard view. The automatic Easter palette uses honey yellow. An optional background image sits behind the board in both views. It shifts as visitors move the pointer or rotate the board and stays stationary when reduced motion is enabled. Each demo includes a backdrop, which can be replaced or removed in the studio.

The demo calendars use still covers and video backdrops. Maintainers can upload optional MP4 or WebM loops for either layer. Both play silently. The still cover doubles as the sharing image and is used when motion is paused or reduced. A separate background image serves as the fallback behind the board. Visitors can pause and resume the loops from the board controls. The Play button also starts the loops when the browser blocks autoplay.

Tap outside a calendar with a backdrop to slide the board aside. Tap the backdrop again or choose **Show calendar** to return.

Visitor progress is saved per calendar in the current browser profile. Clearing site data removes that progress. German and English follow the visitor’s device language by default. You can enter German translations for a season’s title and welcome text and for each door’s title and message. Music and effects start enabled and respect the visitor’s mute preference. When a browser requires interaction before playing audio, music starts with the first click, tap, or key press. Vibration runs on browsers and devices that support it. Distraction-free view uses a muted sign-up badge along the same edge as the standard view. Move the pointer, tap the board, or tab through the controls to reveal the sound, video, and exit options. Escape also returns to the standard view.

Select an available door to zoom in, then tap inside it, swipe it open, or use the keyboard to reveal its surprise. Selecting a previously opened door zooms in again. Tap inside it to revisit the surprise. In **Season settings → Gift receivers**, add recipients with a title, message, and link. Each reveal chooses one entry at random and shows it in the surprise footer. An empty list inherits the site's receivers.

## Supermaintainer

Set up the single supermaintainer with the setup key at `?maintain=1&mode=setup`. The homepage shows a published calendar from this workspace. Use **Feature on homepage** on a published calendar to select it. In **Calendar moderation**, take down another maintainer's calendar or restore its publication. In **Site gift receivers**, manage the shared list. It starts with Open Doors, Hilfsaktion Märtyrerkirche, and DKMS.

## Deploy on Hetzner Web Hosting S

Set the domain to PHP 8.2 or newer in konsoleH, with HTTPS enabled. Build the React site locally. The deployed application runs under PHP and stores data on disk.

### SFTP with a restricted account

Set these keys in an ignored local `.env` file:

```dotenv
SITE_BASE_URL=https://advent.example.com/
SFTP_HOST=your-verified-hetzner-sftp-host
SFTP_PORT=22
SFTP_USER=your-user
SFTP_PASSWORD=your-password
SFTP_REMOTE_ROOT=/
```

The deploy command uses Python 3.9+, OpenSSH's `sftp` and `sshpass`. Verify and register the hosting server's SSH key in your local known hosts before the first upload.

```sh
npm run build
python3 scripts/deploy.py
```

The deploy script probes the live HTTPS address to confirm that the configured directory serves the site and that `_advent_private/` is denied over HTTP. For a new installation, it saves the one-time setup key in the ignored local `.maintainer-setup-key` file and uploads only a SHA-256 verifier. Open the live studio with `?maintain=1`, enter the key, and choose the owner email and password. Later deployments preserve the remote configuration and storage.

While DNS or HTTPS is pending, `python3 scripts/deploy.py --stage` can upload the frontend and inactive PHP code. Run the full deploy command once the HTTPS address serves the configured directory.

Use `--skip-owner-setup` to defer first-owner setup.

### Account email

Set `EMAIL_SMTP_SERVER`, `EMAIL_SMTP_SERVER_PORT`, `EMAIL_SMTP_SERVER_ENCRYPTION`, `SENDER_EMAIL`, `SENDER_EMAIL_PASSWORD`, and `SENDER_EMAIL_FROM` in the local `.env`. The app uses PHP cURL with TLS. Set `SENDER_EMAIL_FROM` to the public address for the sender, replies, bounces, and the studio's support link. The mailbox in `SENDER_EMAIL` authenticates the SMTP connection.

Run `python3 scripts/deploy.py --configure-mail` to install the mail settings in the private directory. Use `--mail-from ADDRESS` if the installation uses a different public sender. Standard deployments preserve the installed mail settings.

With account mail enabled, new maintainers receive a welcome email with a sign-up link. Existing maintainers can verify their address under **Your account**. **Forgot password?** sends recovery links to verified addresses.

### Manual upload with a private parent directory

You can also point the domain's document root at the contents of `public/` and upload `app/` as its sibling. Create `app/config.php` with a random setup key. The server needs write access to the private `var/` directory, which the app tries to create on first use. Alternatively, configure an absolute private `data_dir` in `app/config.php`.

Back up the live config and the complete storage directory. With the restricted-account layout, the storage directory is `_advent_private/storage/`. It contains the calendar state, maintainer account hashes and uploaded media. Adjust the PHP upload limit in konsoleH if you plan to upload larger media files.

## Starter assets

The cover and daily artwork were generated with the built-in image generation tool. The asset brief called for a full-bleed vintage illustration of a moonlit Alpine village square, plus a six-by-four sheet of independent Christmas scenes using the same palette and texture. The daily scenes were cropped into separate WebP files in `app/demo/`. The demo's music is an original synthesized waltz.

<details>
<summary>Image generation prompts</summary>

```text
Use case: illustration-story. Asset type: full-bleed printed artwork for the face of a vintage three-dimensional Advent calendar, landscape 3:2. An enchanting snow-covered old European Alpine village square at midnight, richly painted classic 1950s Christmas storybook illustration with exceptionally detailed snowy chalet architecture and textured dark midnight blue and copper paint. Composition: deep navy starry sky and large warm cream full moon centered in upper quarter, a snow-covered village of dark terracotta and golden glowing cottages across the middle and lower edges, a large sparkling decorated fir tree with tiny red and gold decorations centered in lower middle, path and blue moonlit snow in the foreground. Warming amber light pours out of windows, delicate falling snow, evergreen trees at outer edges. Color palette dark deep midnight navy, slate blue, warm amber, rich wood-red, softly glowing natural light. Cozy, elegant and nostalgic. Strong visual detail and equal coverage across the canvas, fine visible vintage paper grain. Straight-on flat image filling all pixels, absolutely no mockup, no 3D board or bevel, no doors or numerical labels, no lettering or text, no borders. The image itself is the flat texture that will be applied to a 3D board.
```

```text
Use case: illustration-story. Asset type: 24 vintage storybook miniature Christmas paintings arranged as a perfect, precisely aligned contact sheet with exactly 6 columns by 4 rows, equal square tiles, landscape 3:2. No gutters, margins, frames, typography, labels, or numerals. Each tile must be its own visually separate edge-to-edge scene with one distinct subject centered within its square. Same old-world painterly style, snow-blue dark backgrounds and amber / vermilion highlights, Christmas village at night, crisp charming details, visible paper grain. In strict row-major order: row 1 snow-covered village lane, cinnamon stars and cookies, golden lantern in snow, small robin on branch, mug of cocoa, red mittens; row 2 decorated fir on square, gift wrapped in gold, brass bells, vintage toy train, moon and stars, Christmas letter in snow; row 3 snowy bridge, gingerbread cottage, woodland deer, red bauble, carousel, holly wreath; row 4 church windows, candles with pine, snowy sleigh, nutcracker, fireplace stockings, star above Christmas village. Delimit each square naturally with completely independent composition so the resulting artwork can be cropped directly into exactly 24 images.
```

</details>
