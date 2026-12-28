# Zoom-out reel

Turn your photos into an infinite zoom-out reel. Each photo shrinks into a small tile inside the next one, while your text stays fixed on both sides.

![Demo: a sunset shrinks into a blue sky, which shrinks into fog, then into a starry night](docs/demo.gif)

Everything runs in the browser. Photos are never uploaded, and there is no server, no build step and nothing to install.

## Features

- Ten templates: zoom out, Polaroid drop, beat cuts, magazine, Remember (title card and rolling credits), Goodbye (prints, blur burst and film strip), The End (lettered title and film credits), Rewind (month countdown and side credits), Word cuts (one word on each cut) and Collage (photos pop into a collage)
- Each template keeps its own song, and can ship with a default one (see `public/tracks/README.md`)
- Shows photos whole or filling the screen, and suggests how many to add
- Finds an empty patch (sky, fog, water) in each photo for the tile, and lets you move it
- Saves a 1080 × 1920, 30 fps MP4 ready for Instagram, with your song or without sound
- Finds the beat of your song and times the photo changes to it
- 4:3, 4:5 and full-screen 9:16 frames
- Adjustable text, timing and tile size
- Remembers your photos and settings in your own browser

## Run it locally

The code uses JavaScript modules, so it needs a local server. Opening `index.html` directly will not work.

```sh
git clone https://github.com/aparupghosh/zoom-out-reel.git
cd zoom-out-reel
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
| `public/js/photos.js` | Loads images and finds the empty spot |
| `public/js/beats.js` | Finds the tempo and first beat of a song. No DOM, covered by tests |
| `public/js/audio.js` | Plays the song with the preview and cuts it for the export |
| `public/js/encode.js` | Encodes the frames to a video file |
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

HEIC photos open only in browsers that can decode them. Save them as JPG first if one is refused.

## Contributing

Issues and pull requests are welcome. Please keep it free of a build step and of runtime dependencies beyond the vendored muxer, and run `npm test` before opening a pull request.

## Credits

- The effect is modelled on [a reel by @_random_glimmers](https://www.instagram.com/p/DhWhTAIBHiP/). This project is not affiliated with them and contains none of their photos or music.
- [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2.2 by Vanilagy, MIT, in `public/vendor`
- [Anybody](https://github.com/Etcetera-Type-Co/Anybody) by The Anybody Project Authors, SIL Open Font License 1.1, in `public/fonts`. `anybody-title.woff2` is a cut-down copy with only the title's letters
- [Inter](https://github.com/rsms/inter) by The Inter Project Authors, SIL Open Font License 1.1, in `public/fonts`

## License

[MIT](LICENSE). This does not cover the sample photos or songs.
