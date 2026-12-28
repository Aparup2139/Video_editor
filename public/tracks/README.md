# Default songs

A song listed here plays for every visitor on that template, until they add their own or remove it.

Only add music you have the right to share: your own recordings, tracks whose license allows use inside an app, or CC0 and public domain tracks. A short edit of someone else's song is still their song.

1. Copy the file into this folder.
2. List it in `tracks.json` under the template's name: `zoom`, `polaroid`, `beat`, `magazine`, `remember`, `goodbye`, `theend` or `rewind`.

```json
{
  "goodbye": { "file": "my-song.mp3" },
  "theend": { "file": "another.m4a", "bpm": 128, "offset": 0 }
}
```

`bpm` and `offset` (seconds to the first beat) are optional. Without them the app listens for the beat.

Run `npm test` afterwards: it checks that every listed file exists.
