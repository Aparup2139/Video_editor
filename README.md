<div align="center">

# Yaadreel

**Turn your photos into reels, right in your browser.**

*Yaad* (याद) means memory in Hindi.

[![Tests](https://github.com/Aparup2139/Video_editor/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/Aparup2139/Video_editor/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0a6dce)](LICENSE)
[![Pull requests welcome](https://img.shields.io/badge/pull%20requests-welcome-0a6dce)](CONTRIBUTING.md)

[**Open the site**](https://video-editor-ao0k.onrender.com) · [Run it locally](#run-it-locally) · [How it works](#how-it-works) · [Contribute](CONTRIBUTING.md)

<img src="docs/hero.jpg" width="820" alt="The Yaadreel home page: the name in large blue 3D letters, inside a turning ring of photos">

</div>

Add photos or videos, pick one of 48 templates, and save a vertical video ready for Instagram. There is no account and no upload: the photos stay on your device, and the video is made there too.

<div align="center">
<img src="docs/templates.gif" width="820" alt="Four templates playing side by side: Polaroid drop, Photo in a photo, Guess the price, and This vs that">
<br><sub>Polaroid drop, Photo in a photo, Guess the price, and This vs that</sub>
</div>

## What it does

- **48 templates.** Eleven Insta viral reels with their own songs, four basic photo templates, three video edits and thirty other short-video formats, each playing as a live sample. Search them, or see which ones suit the number of photos you have.
- **Music library.** Search by title, artist or mood, preview a track and choose a start time. You can also upload music from your device.
- **Cuts on the beat.** Add a song and Yaadreel finds its tempo, then times the photo changes to it. Eleven templates come with a song.
- **Your words and style.** Change the text, font, colours and text position of each template.
- **Control over each photo.** Drag to reorder, crop, zoom, and choose how long it stays.
- **Undo and redo**, with the buttons or the keyboard.
- **iPhone photos.** HEIC files open even in browsers that cannot read them.
- **Ready to post.** Saves a 1080 × 1920, 30 fps video, with or without sound, and any frame as a cover picture.
- **Picks up where you left off.** Your photos and settings are remembered in your own browser.

<details>
<summary><b>All 48 templates</b></summary>

#### Video edits

| Template | What it does |
| --- | --- |
| Velocity cuts | Ramps clip speed around each cut |
| Travel diary | Frames each scene with film borders and captions |
| Beat montage | Punches in on each cut and tracks progress |

Mix photos and browser-readable videos in any template. Select a clip to trim its start and end or change its speed. Each clip fills one photo slot. Short clips loop and long clips stop at the cut. Use Time on screen to extend eligible shots. Clips play muted in the reel. Use Music to pick a separate soundtrack or extract a beat from a video.

#### Insta viral reels

Each comes with its own song.

| Template | What it does |
| --- | --- |
| Goodbye | Prints, blur and film |
| The End | Lettered title, film credits |
| Remember | Big title, rolling credits |
| Rewind | Months count back |
| Word cuts | One word on each cut |
| Collage | Photos pop into a collage |
| Big year | Your year built from photos |
| Final chapter | A photo tunnel, then movie credits |
| Season finale | A photo pile, then fast cuts |
| Recap flight | A plane, a zoom, then quick cuts |
| Front page recap | Headlines, then rolling credits |

#### Basic photo templates

| Template | What it does |
| --- | --- |
| Polaroid drop | Prints drop onto a table |
| Zoom out | Each photo shrinks into the next |
| Magazine | Pages with headlines |
| Beat cuts | Hard cuts on the beat |

#### Funny with friends

| Format | What it does |
| --- | --- |
| POV | One line, then the reaction |
| Two-sided skit | You play both people |
| Breaking news | A headline, then both sides |
| React to a post | You, in front of the photo |
| Game mission | Your errands as a video game |
| A study I made up | Very serious science |
| What languages? | Each one walks in on the beat |
| Like I’m not busy | One walk, one long list |

#### This or that

| Format | What it does |
| --- | --- |
| This vs that | Two photos, one winner |
| Wrong vs right | Side by side, marked |
| Vision vs reality | The pin board, then the truth |
| Copy the pose | A pose lands, you copy it |
| 3 levels | Easy, medium, impossible |

#### Big reveal

| Format | What it does |
| --- | --- |
| Cliffhanger | Blurred until the end |
| Wait for it | A countdown to the payoff |
| Guess the price | The tag spins, then stops |
| Before and after | Wipe to the result |

#### Lists and numbers

| Format | What it does |
| --- | --- |
| Faceless list | Big numbers, moving captions |
| Shock number | Big numbers count up |
| Where did it go? | Tap, tap, tap, receipt |
| Micro-lesson | One idea, built up line by line |

#### Year recap

| Format | What it does |
| --- | --- |
| Twelve random days | “I haven’t done much this year” |
| Losing our baby faces | Oldest photo to newest |
| Leaving behind | Each one gets crossed out |
| Day 1, Day 2… | Same shot, new number |
| Street interview | Best answer first |

#### Calm and cinematic

| Format | What it does |
| --- | --- |
| Silent day | Slow shots and a clock |
| Slow-motion moment | Everything drifts but you |
| Photo in a photo | Fall into the next one, forever |
| Endless loop | The end is the beginning |

</details>

## Run it locally

You need Git and Node 22.12 or newer.

```sh
git clone https://github.com/Aparup2139/Video_editor.git
cd Video_editor
npm install
npm run dev
```

Open <http://localhost:5173>. Edit a file and the page updates by itself.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the site while you work on it |
| `npm test` | Runs the tests |
| `npm run build` | Makes the finished site in `dist` |
| `npm run preview` | Shows that finished site |
| `npm start` | Serves the production build and music API on port 3000 or `PORT` |

## How it works

Yaadreel is a React site built with Vite. It has no server: React draws the page, and the videos are drawn by plain JavaScript in `src/core`, which does not depend on React.

```mermaid
flowchart LR
  A[Photos] --> B[photos.js<br>open and resize]
  S[Song] --> T[beats.js<br>find the beat]
  B --> D[templates.js<br>drawFrame]
  T --> L[timelines.js, formats.js<br>what shows when]
  L --> D
  D --> P[Preview on the page]
  D --> E[encode.js<br>MP4]
```

The one idea to know: **a template is a function that draws a single moment.** `drawFrame` in `templates.js` gets a time in seconds and draws that frame on a canvas. The preview and the export both call it, so what you see is what you save.

The page moves with these libraries:

| Library | What it does here |
| --- | --- |
| [React Three Fiber](https://r3f.docs.pmnd.rs) and [three.js](https://threejs.org) | The ring of photos and the 3D title |
| [Motion](https://motion.dev) | The leaning phone, the template carousel, headings, panels and buttons |
| [dnd-kit](https://dndkit.com) | Dragging photos into a new order |
| [Zustand](https://zustand.docs.pmnd.rs) | Holds the photos and settings that the components share |

<details>
<summary><b>What each file does</b></summary>

#### The page, in `src`

| File | What it does |
| --- | --- |
| `main.jsx`, `App.jsx` | Start the page and put its parts together |
| `studio.js` | Everything the page knows and can do: photos, settings, songs, undo and export |
| `player.js` | The preview's clock |
| `cards.js` | Draws the template cards, and picks what the ring of photos shows |
| `effects.js` | The pointer's position, and the choice of less animation |
| `styles.css` | The look. The page's colours are the variables at the top |
| `components/Hero.jsx` | The top of the page |
| `components/Drum.jsx`, `drumShader.js` | The 3D ring and title, and how they are painted |
| `components/Templates.jsx` | The template picker and search |
| `components/Stage.jsx` | The phone, its player, and saving the video |
| `components/Photos.jsx` | The photo strip, crop and Zoom out spot |
| `components/Edit.jsx` | Music, words, timing and look |
| `components/ui.jsx` | Headings, panels, buttons and fields that the rest is built from |

#### The videos, in `src/core`

Files marked ✓ are calculations that never touch the page, which makes them the easiest to read and test.

| File | What it does | |
| --- | --- | --- |
| **Timing** | | |
| `motion.js` | The settings and their defaults, easing, and the Zoom out camera | ✓ |
| `timelines.js` | When each photo shows in the photo templates | ✓ |
| `catalog.js` | The list of templates | ✓ |
| `formats.js` | The viral formats: words, photos and timing | ✓ |
| `beats.js` | Finds the tempo and first beat of a song | ✓ |
| **Drawing** | | |
| `templates.js` | `drawFrame`, and how each photo template looks | |
| `viral.js` | How each viral format looks | |
| `render.js` | Draws Zoom out, crops, and picks the right size of each photo | |
| `brush.js` | Drawing helpers the templates share | |
| `style.js` | The visitor's font, colours and text position | ✓ |
| **Photos and songs** | | |
| `photos.js` | Opens photos and finds an empty spot in each | |
| `heic.js` | Turns HEIC photos into JPGs where the browser cannot open them, with `public/heic-worker.js` | |
| `samples.js` | The sample photos shown before you add your own | |
| `audio.js` | Plays the song and cuts it for the export | |
| `tracks.js` | Decides whether a template's default song plays | ✓ |
| **Export** | | |
| `clips.js` | Opens local videos and seeks visible clips for preview and export | |
| `encode.js` | Turns the frames into a video file | |
| `quality.js` | Decides how finely each frame is encoded | ✓ |
| **Small jobs** | | |
| `find.js` | Template search and suggestions | ✓ |
| `tips.js` | How many photos suit a template | ✓ |
| `words.js` | Fills in your name, and finds when each text shows | ✓ |
| `history.js` | Undo and redo | ✓ |
| `order.js` | Moves a photo in the list | ✓ |
| `storage.js` | Remembers photos, songs and settings on the device | |

</details>

<details>
<summary><b>The rest of the repository</b></summary>

| Path | What is in it |
| --- | --- |
| `index.html` | The page's title and description, and where React starts |
| `public/photos` | Sample photos, with a [guide](public/photos/README.md) |
| `public/tracks` | Default songs, with a [guide](public/tracks/README.md) |
| `public/fonts` | Host Grotesk and Inter |
| `public/vendor/libheif` | The HEIC decoder |
| `tests` | The tests that `npm test` runs |
| `docs` | The pictures in this file |
| `CONTRIBUTING.md` | How to change things, step by step |
| `vite.config.js` | Build settings |
| `render.yaml` | Hosting settings for Render |
| `.github/workflows/test.yml` | Runs the tests and the build on every pull request |

</details>

## Browser support

| Browser | What it saves |
| --- | --- |
| Can encode H.264 with WebCodecs, such as Chrome and Edge | MP4, usually faster than real time |
| Others | MP4 or WebM, recorded in real time. Instagram may refuse WebM |

Browsers without WebGL2 show a plain title. Visitors whose device asks for less motion get a calmer page, with a button to turn the animation on.

## Contribute

New templates, fixes and ideas are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) walks you through your first change, with steps for adding a template, song, photo or setting. To report a bug or suggest something, [open an issue](https://github.com/Aparup2139/Video_editor/issues).

Made by [Aparup](https://github.com/Aparup2139), [Avash](https://github.com/coverdrive822-hash) with [everyone who has contributed](https://github.com/Aparup2139/Video_editor/graphs/contributors).

## Host your own

On [Render](https://render.com), choose New, then Blueprint, and pick your copy of this repository. `render.yaml` holds the settings.

For manual setup choose **New → Web Service**, connect your GitHub branch and select **Node** and **Free**. Set the build command to `npm ci && npm run build`, the start command to `npm start`, and `NODE_VERSION` to `22`. Use `/health` as the health check path. The same service serves the editor and `/api/music`. A static site alone cannot run live music search. No database, API key or external storage is required.

After deployment, check `/health` for `ok` and open **Music → Browse music**. Free web services can take time to wake up after inactivity. See [Render's free service limits](https://render.com/docs/free). Moving to another domain gives visitors fresh browser storage. Existing projects stay on the old domain.

### Music sources and privacy

The starter catalog in `music-catalog.json` lists 48 Freesound recordings marked CC0 in Openverse. The catalog stores metadata and links only. Browsing the three categories does not use a live search request. Submitted searches go to the Node backend and [Openverse](https://openverse.org/). The backend caches successful results for one hour and searches the starter list if the anonymous quota runs out. The upstream quota is shared by users of the same server. Live results may include loops and sound effects.

Previewing or adding a track contacts Freesound directly. The editor stores the selected audio and start time in the browser for that template. Photos, video clips, and local audio files stay on the device. Check the source link and [CC0 dedication](https://creativecommons.org/publicdomain/zero/1.0/) before publishing. Third-party labels and audio availability can change. Commercial streaming catalogs are not included.

## Credits and license

The code is under the [MIT License](LICENSE). That does not cover the sample photos, the songs, the fonts or the HEIC decoder.

- The Zoom out template is modelled on [a reel by @_random_glimmers](https://www.instagram.com/p/DhWhTAIBHiP/). This project is not affiliated with them and uses none of their photos or music.
- [React](https://react.dev), [Vite](https://vite.dev), React Three Fiber, three.js, Motion, dnd-kit, Zustand, and [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) by Vanilagy, all MIT
- [libheif](https://github.com/strukturag/libheif) and [libde265](https://github.com/strukturag/libde265) by struktur AG, LGPL 3, unmodified, as built by [libheif-js](https://github.com/catdad-experiments/libheif-js) 1.23.7
- [Host Grotesk](https://github.com/Element-Type/HostGrotesk) and [Inter](https://github.com/rsms/inter), SIL Open Font License 1.1
- Sample photos: see [their sources](public/photos/README.md). Some are not known yet, so replace the photos and songs if you host your own copy.
