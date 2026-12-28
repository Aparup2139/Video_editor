# Default songs

A song listed here plays for every visitor on that template, until they add their own or remove it.

Only add music you have the right to share: your own recordings, tracks whose license allows use inside an app, or CC0 and public domain tracks. A short edit of someone else's song is still their song.

1. Copy the file into this folder.
2. List it in `tracks.json` under the template's name: `zoom`, `polaroid`, `beat`, `magazine`, `remember`, `goodbye`, `theend`, `rewind`, `wordcut`, `collage`, `bigyear`, `chapter`, `finale`, `flight` or `frontpage`, or a viral format's name in `public/js/formats.js`. For a photo template, also add its name to `REELS` in `formats.js`, so it shows under Insta viral reels.

```json
{
  "goodbye": { "file": "my-song.mp3" },
  "theend": { "file": "another.m4a", "bpm": 128, "offset": 0 }
}
```

`bpm` and `offset` (seconds to the first beat) are optional. Without them the app listens for the beat.

For Word cuts, `beat` can give the length in seconds of one word, counted from the start of the song. It applies while the song speed is left alone. In the Words box, `a-b` shares one beat and `word(2)` holds a word for two.

Run `npm test` afterwards: it checks that every listed file exists.
