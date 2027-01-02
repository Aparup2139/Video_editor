import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addSong, setPlaying, totalOf, useStudio } from '../studio.js';
import { stop } from '../core/audio.js';

const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
const genres = { all: 'All', lofi: 'Lo-fi', cinematic: 'Cinematic', dance: 'Dance' };

export function MusicLibrary({ onClose, current }) {
  const dialog = useRef(null), audio = useRef(null);
  const [query, setQuery] = useState(''), [genre, setGenre] = useState('all');
  const [results, setResults] = useState([]), [notice, setNotice] = useState('');
  const [track, setTrack] = useState(current?.library), [start, setStart] = useState(current?.start ?? 0);
  const [applying, setApplying] = useState(false), [error, setError] = useState('');
  const [looking, setLooking] = useState(true), [search, setSearch] = useState({ q: '' });
  const resume = useRef(useStudio.getState().playing);
  const length = useStudio(totalOf);
  const abort = useRef(null);

  useEffect(() => {
    const modal = dialog.current, preview = audio.current;
    setPlaying(false);
    stop();
    document.getElementById('result')?.pause();
    modal.showModal();
    return () => {
      preview.pause();
      modal.close();
      abort.current?.abort();
      setPlaying(resume.current);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLooking(true);
    setResults([]);
    setNotice('');
    fetch('api/music?q=' + encodeURIComponent(search.q), { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error();
        return response.json();
      }).then(data => {
        if (controller.signal.aborted) return;
        setResults(data.tracks);
        if (data.limited) setNotice(data.limited === 'quota'
          ? 'The free search quota is used up. Showing catalog matches only.'
          : 'Live search is unavailable. Showing catalog matches only.');
      }).catch(() => {
        if (!controller.signal.aborted) setNotice('Cannot reach the music service. Try again or upload a song.');
      }).finally(() => { if (!controller.signal.aborted) setLooking(false); });
    return () => controller.abort();
  }, [search]);

  const choose = item => {
    setTrack(item);
    setError('');
    setStart(0);
    const player = audio.current;
    player.src = item.url;
    player.play().catch(err => {
      if (err.name !== 'AbortError') setError('This preview is unavailable. Try another track.');
    });
  };
  const apply = async () => {
    setApplying(true);
    setError('');
    audio.current.pause();
    abort.current = new AbortController();
    try {
      let blob = current?.library?.id === track.id && current.blob;
      if (!blob) {
        const response = await fetch(track.url, { signal: AbortSignal.any([abort.current.signal, AbortSignal.timeout(30000)]) });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) throw Error();
        blob = await response.blob();
      }
      const file = new File([blob], track.title + ' · ' + track.artist, { type: blob.type });
      if (!await addSong(file, { track, start })) throw Error();
      onClose();
    } catch {
      setError('Could not add this track. Check your connection or choose another.');
      setApplying(false);
    }
  };
  const visible = results.filter(t => genre === 'all' || t.genre === genre);
  return createPortal(
    <dialog className="musicLibrary" ref={dialog} aria-labelledby="libraryTitle"
      onCancel={e => { e.preventDefault(); if (!applying) onClose(); }}>
      <div className="libraryTop">
        <header><h2 id="libraryTitle">Music library</h2>
          <button disabled={applying} onClick={onClose} aria-label="Close music library">×</button></header>
        <form onSubmit={e => { e.preventDefault(); setGenre('all'); setSearch({ q: query.trim() }); }}>
          <input type="search" maxLength={80} aria-label="Search music" placeholder="Track, artist or mood" value={query} onChange={e => setQuery(e.target.value)} />
          <button className="primary">Search</button>
        </form>
        <div className="libraryGenres">
          {Object.entries(genres).map(([id, label]) =>
            <button key={id} aria-pressed={!search.q && genre === id} onClick={() => {
              setQuery(''); setGenre(id); if (search.q) setSearch({ q: '' });
            }}>{label}</button>)}
        </div>
        <small>Freesound via Openverse · <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0</a> · Check the source before publishing.</small>
      </div>
      <div className="trackList" key={genre + search.q}>
        <div role="status">{looking ? 'Searching…' : notice || (visible.length ? '' : 'No tracks found. Try another title or mood.')}</div>
        {!looking && visible.map(item =>
          <button key={item.id} disabled={applying} className="trackRow" aria-pressed={track?.id === item.id} onClick={() => choose(item)}>
            <span aria-hidden="true">▶</span>
            <span><strong>{item.title}</strong><small>{item.artist}</small></span>
            <small>{clock(item.duration)}</small>
          </button>)}
      </div>
      <div className="trackEditor" hidden={!track}>
        <strong>{track?.title}</strong> · <a target="_blank" rel="noreferrer" href={track?.source}>Source</a>
        <audio ref={audio} crossOrigin="anonymous" controls preload="none" src={current?.library?.url} aria-label="Track preview"
          onLoadedMetadata={e => { e.target.currentTime = start; }} />
        <label>Start at {start.toFixed(1)}s · Reel {length.toFixed(1)}s
          <input type="range" min="0" max={Math.max(0, (track?.duration ?? 1) - .5)} step=".1" value={start} disabled={applying}
            onChange={e => { setStart(+e.target.value); if (audio.current.readyState) audio.current.currentTime = +e.target.value; }} />
        </label>
        {track && track.duration - start < length && <small>The music will end before the reel.</small>}
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={applying} onClick={apply}>{applying ? 'Adding music…' : 'Use this track'}</button>
      </div>
    </dialog>, document.body);
}
