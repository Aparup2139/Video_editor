# Contributing to Yaadreel

Thank you for helping. You need Git, Python 3, Node 20 or newer, and a browser. There is nothing to install or build.

- [Your first change](#your-first-change)
- [Add a viral format](#add-a-viral-format) (the best place to start)
- [Add a photo template](#add-a-photo-template)
- [Add a sample photo](#add-a-sample-photo)
- [Add a default song](#add-a-default-song)
- [Add a setting](#add-a-setting)
- [Rules that keep the site working](#rules-that-keep-the-site-working)
- [For maintainers](#for-maintainers)

New to the code? Read [How it works](README.md#how-it-works) first. It takes two minutes.

## Your first change

New work lands on a branch called `changes`, and moves to `main`, the live site, once it is approved. So start from `changes`, and send your pull request there.

1. Fork the repository on GitHub, then clone your fork and make a branch from the latest `changes`:

   ```sh
   git clone https://github.com/YOUR-NAME/Video_editor.git
   cd Video_editor
   git remote add upstream https://github.com/Aparup2139/Video_editor.git
   git fetch upstream
   git switch -c my-change --no-track upstream/changes
   ```

2. Start the site, and open <http://localhost:8000>:

   ```sh
   python3 -m http.server 8000 --directory public
   ```

3. Make your change and reload the page. If you still see the old version, reload with Ctrl+Shift+R, or Cmd+Shift+R on a Mac.

4. Run the tests:

   ```sh
   npm test
   ```

5. Commit, push, and open a pull request. GitHub suggests `main` as the base, so change it to `changes`. Say what changed and why. For anything you can see, add a screenshot or a short recording.

Keep each pull request to one thing. If others have merged work since you started, bring your branch up to date before asking for a review:

```sh
git fetch upstream
git merge upstream/changes
```

## Add a viral format

A viral format is a list of shots and a function that draws one of them. This adds one called Postcards, which shows a line of text on each photo.

**1. Describe it** in `FORMATS`, in `public/js/formats.js`:

```js
postcard: {
  name: 'Postcards', note: 'One place, one line', group: 'evergreen', sample: [0, 1, 2], needs: aLine,
  words: { head: '', lines: 'the desert\nthe beach\nthe rooftop', end: '' },
  labels: { lines: 'One line for each photo' },
  plan: eachLine(2, 2),
},
```

| Part | Meaning |
| --- | --- |
| `name`, `note` | The title and the line under it on the card |
| `group` | `evergreen` or `trending`. The names people see are in `GROUPS` |
| `sample` | Which sample photos it shows, by position in `STARTERS` in `samples.js`, counting from 0 |
| `needs` or `best` | How many photos it wants. `needs` works out an exact number from the words, and `best: [3, 7]` gives a range. Set one, not both |
| `words` | The sample text for up to three boxes: `head`, `lines` and `end` |
| `labels` | What each box is called on the page. Every box you use needs one |
| `plan` | The list of shots: seconds, which photo, and which text. `eachLine(2, 2)` gives each line two seconds |

**2. Draw it** in `public/js/viral.js`, under the same name, and add that name to `LOOKS` at the end of the file:

```js
function postcard(ctx, W, H, shot, photos) {
  cover(ctx, photos[shot.photo], 0, 0, W, H);
  say(ctx, shot.text, W / 2, moved(H * .8, H), W * .07, W * .84, { look: 'label', color: INK });
}
```

- Size everything from `W` and `H`, because the same function draws the small cards and the full video.
- `shot.since` is how many seconds the shot has been up, and `shot.u` runs from 0 to 1. Use them for movement.
- Draw words with `say`, `write` or `put`, so they take the visitor's font and colours.
- Never use `Math.random()` or the clock. The same time must always draw the same picture, or the video will not match the preview. `random` in `brush.js` gives fixed numbers.

**3. Tell the page which style controls to offer**, in `public/js/style.js`:

- Words that float over the photo should be movable. Wrap their height in `moved`, as above, and add the format to `MOVES`.
- If nothing in the format takes the highlight colour, add it to `NO_HIGHLIGHT`. Postcards stays out of that list, because text in a box (`look: 'label'`) does take it.

**4. Finish up:**

- Add a few search words in `ALSO`, in `public/js/find.js`.
- Raise the number of formats in `tests/reels.test.js` by one.
- Add it to the list of templates in `README.md`, and update the counts there.

The card, text boxes and photo tip appear by themselves. `npm test` then plays the whole reel and checks the words, colours, photos and length. If it fails, the message names the format and what is wrong.

## Add a photo template

The ten photo templates have their own timing and controls, so they touch more files.

1. Draw it in `public/js/templates.js`, and add it to `TEMPLATES` near the end.
2. Give it a name and note in the `template` list in `public/index.html`.
3. Set its timing in `public/js/timelines.js`. If photos change on the beat, add it to `BEATS`. If not, add it to the list in `isZoom`, or it will be timed like Zoom out. Give `lengthOf` and `startOf` a case if the defaults do not fit.
4. In `public/index.html`, add its name to the `data-for` of each control it uses.
5. Say how many photos suit it, in `RANGES` in `public/js/tips.js`, and add search words in `public/js/find.js`.
6. Update `MOVES` and `NO_HIGHLIGHT` in `public/js/style.js`, as for a viral format.
7. Add its name to the lists at the top of `tests/choices.test.js` and `tests/reels.test.js`.

## Add a sample photo

Only add photos you took yourself, or whose license allows use on a public website.

1. Put the file in `public/photos`.
2. Add its name at the **end** of `STARTERS` in `public/js/samples.js`. The viral formats pick their samples by position, so inserting one earlier changes their pictures.
3. Write where it came from in [`public/photos/README.md`](public/photos/README.md).

## Add a default song

Only add music you have the right to share. A short edit of someone else's song is still their song. The steps are in [`public/tracks/README.md`](public/tracks/README.md).

## Add a setting

1. Add it with its starting value to `DEFAULTS` in `public/js/motion.js`.
2. Add a control with the same `id` to `public/index.html`. Its `data-for` lists the templates that use it.
3. If its value is text, add it to `TEXT` in `public/js/main.js`. Everything else is read as a number.

Saving, undo and redo pick it up by themselves.

## Rules that keep the site working

- **No build step, and no new libraries.** The two in `public/vendor` cover what browsers cannot do alone.
- **Photos never leave the device.** Do not add uploads, analytics, or scripts and fonts from other sites.
- **One `drawFrame`.** The preview and the export both use it. Do not draw anything in only one of them.
- **Keep the storage name `zoom-out-reel`** in `storage.js`. It is the project's old name, but changing it would lose every visitor's saved photos.
- **Respect the calmer page.** Movement that is only decoration should stop when `calm` in `effects.js` is on.
- **Keep it usable without a mouse.** Controls need a label and must work with the keyboard.

For code style, follow the file you are in: two spaces, single quotes, semicolons, and short comments that say why.

## For maintainers

**Reviewing.** Pull requests go to `changes`. If one points to `main`, press Edit beside its title and pick `changes`. GitHub runs `npm test` on every pull request. For someone's first one, you may need to press "Approve and run workflows". The tests check timing and drawing calls, not how things look, so also open the branch, play the template, and save a video.

**When pull requests overlap.** Most conflicts happen in `main.js`, `index.html`, `style.css` and the lists that every template joins. Merge one, then ask the others to merge `changes` into their branch.

**Publishing.** The site is a Render static site that serves `public` from `main`. To publish, open a pull request from `changes` to `main`, try it, and merge it with "Create a merge commit". Squashing or rebasing would make the two branches drift apart. Keep `changes` afterwards. To undo a release, use Revert on the merged pull request, then merge `main` back into `changes`.

**Now and then:**

- Rename the trending group in `GROUPS`, in `formats.js`, when its month has passed. The README uses the same heading.
- To update a library, replace its files in `public/vendor`, then change its version in the README. `libheif.js` and `libheif.wasm` go together.
- The pictures in `docs` use the landscapes drawn by `samples.js`, which show when the sample photos cannot load. That way they need no photo credits.
