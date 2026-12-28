# Yaadreel

Turn your photos into reels, with ten photo templates, thirty viral formats, and music timed to the beat. *Yaad* means memory in Hindi.

![The Zoom out template: a sunset shrinks into a blue sky, which shrinks into fog, then into a starry night](docs/demo.gif)

Everything runs in the browser. Photos are never uploaded, and there is no server, no build step and nothing to install.

## Features

- Ten templates: zoom out, Polaroid drop, beat cuts, magazine, Remember (title card and rolling credits), Goodbye (prints, blur burst and film strip), The End (lettered title and film credits), Rewind (month countdown and side credits), Word cuts (one word on each cut) and Collage (photos pop into a collage)
- Thirty viral Reel formats, from POV and Guess the price to Photo in a photo, each with its own look, sample words and sample reel (see [Viral formats](#viral-formats))
- Each template keeps its own song, and can ship with a default one (see `public/tracks/README.md`)
- Shows photos whole or filling the screen, and suggests how many to add
- Finds an empty patch (sky, fog, water) in each photo for the tile, and lets you move it
- Saves a 1080 × 1920, 30 fps MP4 ready for Instagram, with your song or without sound
- Finds the beat of your song and times the photo changes to it
- 4:3, 4:5 and full-screen 9:16 frames
- Search for templates, and suggestions that fit the number of photos you added
- Crop, zoom and time each photo on its own
- Undo and redo, with the buttons or the keyboard
- Opens HEIC photos from iPhones in any browser
- Saves any frame as a 1080 × 1920 cover picture
- Your own font, text colour, highlight colour and text position for each template
- Adjustable text, timing and tile size
- Remembers your photos and settings in your own browser

## Viral formats

Every card in the picker is a working sample: hover over it, or pick it to play it full size. The formats are made from photos, so the ones creators usually film, such as skits and street interviews, use one still for each line.

### Viral formats

| Format | What it does | Photos |
| --- | --- | --- |
| POV | One line, then the reaction | 2 to 6 |
| Two-sided skit | You play both people | depends on the words |
| Breaking news | A headline, then both sides | depends on the words |
| Day 1, Day 2… | Same shot, new number | depends on the words |
| Before and after | Wipe to the result | 3 to 7 |
| Micro-lesson | One idea, built up line by line | 1 to 3 |
| This vs that | Two photos, one winner | depends on the words |
| Shock number | Big numbers count up | depends on the words |
| Cliffhanger | Blurred until the end | 1 to 3 |
| Guess the price | The tag spins, then stops | depends on the words |
| Wait for it | A countdown to the payoff | 2 to 5 |
| Faceless list | Big numbers, moving captions | depends on the words |
| Wrong vs right | Side by side, marked | depends on the words |
| Silent day | Slow shots and a clock | 4 to 10 |
| Endless loop | The end is the beginning | 4 to 9 |
| React to a post | You, in front of the photo | depends on the words |
| Street interview | Best answer first | depends on the words |
| 3 levels | Easy, medium, impossible | depends on the words |

### Trending, December 2026

| Format | What it does | Photos |
| --- | --- | --- |
| Twelve random days | “I haven’t done much this year” | 12 |
| Photo in a photo | Fall into the next one, forever | 8 to 12 |
| Losing our baby faces | Oldest photo to newest | 8 to 15 |
| Slow-motion moment | Everything drifts but you | 2 to 5 |
| Leaving behind | Each one gets crossed out | 1 to 4 |
| Vision vs reality | The pin board, then the truth | depends on the words |
| Game mission | Your errands as a video game | depends on the words |
| Copy the pose | A pose lands, you copy it | depends on the words |
| What languages? | Each one walks in on the beat | depends on the words |
| Like I’m not busy | One walk, one long list | 1 to 2 |
| A study I made up | Very serious science | 1 to 3 |
| Where did it go? | Tap, tap, tap, receipt | depends on the words |

To add one, describe its words and shots in `public/js/formats.js`, then draw it in `public/js/viral.js` under the same name. The card, text boxes and photo tip appear by themselves, and `npm test` checks the rest. `sample` picks which starter photos it shows. Draw words with `say`, `write` or `put`, so that they take the visitor's font and colours. If they float over the photo, wrap their height in `moved` and add the format to `MOVES` in `public/js/style.js`; if nothing in it takes the highlight colour, add it to `NO_HIGHLIGHT`. A few search words in `public/js/find.js` help people find it.

## Run it locally

The code uses JavaScript modules, so it needs a local server. Opening `index.html` directly will not work.

```sh
git clone https://github.com/Aparup2139/Video_editor.git
cd Video_editor
python3 -m http.server 8000 --directory public
```

Then open <http://localhost:8000>.

Run the tests with `npm test` (Node 20 or newer, no packages to install).

## Deploy on Render

**With the Blueprint:** in the Render dashboard, choose New, then Blueprint, and pick this repository. `render.yaml` holds the settings.

**By hand:** choose New, then Static Site, pick this repository, leave the build command empty, and set the publish directory to `public`.

Any other static host works too. Serve the `public` folder over HTTPS, because browsers only allow video encoding on secure pages.

## How the code is laid out

| File | What it does |
| --- | --- |
| `public/js/motion.js` | The movement: timing, easing and camera path. No DOM, covered by tests |
| `public/js/render.js` | Draws one frame of the zoom-out template |
| `public/js/timelines.js` | The timing of each template. No DOM, covered by tests |
| `public/js/templates.js` | Draws one frame of whichever template is picked |
| `public/js/formats.js` | The viral formats: their words, photos and timing. No DOM, covered by tests |
| `public/js/viral.js` | Draws one frame of a viral format |
| `public/js/style.js` | The visitor's font, colours and text position. No DOM, covered by tests |
| `public/js/find.js` | Template search and suggestions. No DOM, covered by tests |
| `public/js/brush.js` | Drawing helpers shared by every template |
| `public/js/photos.js` | Loads images and finds the empty spot |
| `public/js/heic.js`, `heic-worker.js` | Turn HEIC photos into JPGs where the browser cannot open them |
| `public/js/history.js` | Undo and redo. No DOM, covered by tests |
| `public/js/beats.js` | Finds the tempo and first beat of a song. No DOM, covered by tests |
| `public/js/audio.js` | Plays the song with the preview and cuts it for the export |
| `public/js/encode.js` | Encodes the frames to a video file |
| `public/js/quality.js` | Decides how finely each frame is encoded. No DOM, covered by tests |
| `public/js/storage.js` | Remembers photos and settings on the device |
| `public/js/samples.js` | The sample photos shown before you add your own (see `public/photos/README.md`) |
| `public/js/main.js` | The page's controls |
| `public/js/scene.js` | The 3D drum of photos behind the title, in plain WebGL2 |
| `public/js/effects.js` | The leaning phone, template carousel and stretching headings |

The preview and the export both use `drawFrame` from `templates.js`, so what you see is what you save.

### How the page moves

The title sits in a drum of the visitor's own photos, drawn in WebGL2 without a library. The page colours are the variables at the top of `style.css`, and the title's two blues are in `scene.js`. All of it is decoration. Visitors whose system asks for reduced motion get a slowly turning drum and nothing else, until they press "Turn on all animation". The drum can be paused, and browsers without WebGL2 get a plain title.

### How the zoom works

The camera starts exactly on the tile, where the previous photo fills the screen, and pulls back to the whole photo. The scale follows a log curve, so the zoom feels even at every size: a fast pull, then a long glide. The camera stays centred on the tile for as long as it can without showing past the photo's edge.

To change the feel, edit the keyframes at the top of `motion.js`.

## Browser support

| Browser | Export |
| --- | --- |
| Browsers with WebCodecs H.264 encoding, such as Chrome and Edge | MP4, usually faster than real time |
| Others | Recorded in real time, as MP4 or WebM depending on the browser |

Where the browser cannot open HEIC photos, a decoder is fetched the first time one is added (about 1.5 MB, less if the server compresses it). The photos still never leave the device.

## Contributing

Issues and pull requests are welcome. Please keep it free of a build step and of runtime dependencies beyond the vendored muxer and HEIC decoder, and run `npm test` before opening a pull request.

## Credits

- The Zoom out template is modelled on [a reel by @_random_glimmers](https://www.instagram.com/p/DhWhTAIBHiP/). This project is not affiliated with them and contains none of their photos or music.
- [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2.2 by Vanilagy, MIT, in `public/vendor`
- [libheif](https://github.com/strukturag/libheif) and [libde265](https://github.com/strukturag/libde265) by struktur AG, LGPL 3, as built by [libheif-js](https://github.com/catdad-experiments/libheif-js) 1.23.7, unmodified, in `public/vendor/libheif`
- [Host Grotesk](https://github.com/Element-Type/HostGrotesk) by The Host Grotesk Project Authors, SIL Open Font License 1.1, in `public/fonts`
- [Inter](https://github.com/rsms/inter) by The Inter Project Authors, SIL Open Font License 1.1, in `public/fonts`

## License

[MIT](LICENSE). This does not cover the sample photos or songs, or the HEIC decoder in `public/vendor/libheif`, which is LGPL 3.
