import { useCallback, useRef, useState, type RefObject } from 'react';
import {
  ChevronLeft,
  MoreHorizontal,
  Search,
  Loader2,
  Play,
  Pause,
  Plus,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  MessageCircle,
  Music,
} from 'lucide-react';
import { YT_STATE, type YouTubePlayer } from '../hooks/useYouTubePlayer';
import type { QueueEntry, Track } from '../types/music';
import type { SearchResult } from '../utils/youtubeSearch';
import type { QueueSearchState } from './player/MainPlayer';
import '../styles/mobile-room.css';

export type MobileRoomProps = {
  /** The name the person wants to be seen under. */
  displayName: string;
  roomCode: string | null;
  roomName: string | null;
  connected: boolean;
  listenerCount: number;
  /** The container the shared YouTube player is mounted into. */
  stageRef: RefObject<HTMLDivElement | null>;
  current: Track | null;
  yt: YouTubePlayer;
  /** What the room does, not what the player momentarily reports. */
  playing: boolean;
  progress: number;
  onSeek: (value: number) => void;
  onTogglePlayback: () => void;
  /** Starts the video when the browser refused to start it on its own. */
  onRequestPlay: () => void;
  onRewind5: () => void;
  onForward5: () => void;
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
  search: QueueSearchState;
  onAddToQueue: (track: SearchResult) => Promise<string | null>;
  queue: QueueEntry[];
  activeQueueItemId: string | null;
  onPlayQueue: (itemId: string) => void;
  onRemoveQueue: (itemId: string) => void;
  onBackToHome: () => void;
  onOpenChat: () => void;
  onOpenSettings: () => void;
};

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

type Panel = 'search' | 'player' | 'queue';

/**
 * The mobile listening room.
 *
 * This is a presentational view: it owns no socket, no room and no player of
 * its own. Everything it shows comes from the single room state, the single
 * YouTube player and the single set of handlers that the application already
 * uses for the desktop room, so the server stays the only authority and no
 * second playback state or synchronisation path is introduced.
 */
export default function MobileRoom({
  displayName,
  roomCode,
  roomName,
  connected,
  listenerCount,
  stageRef,
  current,
  yt,
  playing,
  progress,
  onSeek,
  onTogglePlayback,
  onRequestPlay,
  onRewind5,
  onForward5,
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
  search,
  onAddToQueue,
  queue,
  activeQueueItemId,
  onPlayQueue,
  onRemoveQueue,
  onBackToHome,
  onOpenChat,
  onOpenSettings,
}: MobileRoomProps) {
  const [activePanel, setActivePanel] = useState<Panel>('player');
  const [toast, setToast] = useState<{ text: string; tone: string } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  const hasTrack = !!current;
  const playerReady = yt.ready;
  const needsGesture =
    hasTrack && playing && playerReady && (yt.state === YT_STATE.cued || yt.state === YT_STATE.paused);
  const loading = hasTrack && !playerReady && !yt.error;
  const failed = hasTrack && !!yt.error;

  const statusText = (() => {
    if (!hasTrack) return 'Ready';
    if (yt.state === YT_STATE.ended) return 'Ended';
    if (playing) return 'Playing';
    return 'Paused';
  })();

  const showToast = useCallback((text: string, tone: string = 'info') => {
    setToast({ text, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const scrollToPanel = (panel: Panel) => {
    setActivePanel(panel);
    const target = document.getElementById(`mr-${panel}-section`);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    search.run();
  };

  const handleAdd = async (track: SearchResult) => {
    setAddingId(track.id);
    search.setError(null);
    search.setNotice(null);
    try {
      const message = await onAddToQueue(track);
      if (message) {
        search.setError(message);
        showToast(message, 'error');
      } else {
        search.setNotice(`Added to queue: ${track.title}`);
        showToast('Added to your queue ♡', 'success');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not add the song';
      search.setError(message);
      showToast(message, 'error');
    } finally {
      setAddingId(null);
    }
  };

  const handleSeek = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!yt.duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    onSeek(ratio * yt.duration);
  };

  const playerMessage = !hasTrack
    ? 'Choose a song to begin.'
    : failed
      ? yt.error || 'The video could not be played.'
      : playing
        ? 'Listening together ♡'
        : 'Your music is paused.';

  return (
    <main className="mr-app" role="main">
      {/* Header */}
      <header className="mr-header">
        <div className="mr-topbar">
          <button className="mr-icon-btn" onClick={onBackToHome} aria-label="Go back">
            <ChevronLeft size={22} />
          </button>
          <div className="mr-brand">
            <img src="/logo.svg" alt="SyncSound" />
          </div>
          <div className="mr-header-actions">
            <button className="mr-icon-btn" onClick={onOpenChat} aria-label="Open chat">
              <MessageCircle size={21} />
            </button>
            <button className="mr-icon-btn" onClick={onOpenSettings} aria-label="Room settings">
              <MoreHorizontal size={22} />
            </button>
          </div>
        </div>

        <div className="mr-room-info">
          <div>
            <div className="mr-room-label">{roomName || 'Listening room'}</div>
            <div className="mr-room-code">{roomCode ? `ROOM — ${roomCode}` : 'ROOM — —'}</div>
          </div>
          <div className={`mr-connection ${connected ? '' : 'is-offline'}`}>
            <span className="mr-dot" />
            {connected ? 'Connected' : 'Reconnecting'}
          </div>
        </div>

        <h1 className="mr-hero-title">
          Our listening
          <br />
          room.
        </h1>
        <p className="mr-hero-subtitle">
          A little music, a little love.
          <br />
          Listening with <strong>{displayName || 'a friend'}</strong>
          {listenerCount > 1 ? ` · ${listenerCount} here` : ''}
        </p>
      </header>

      <div className="mr-main">
        {/* Search */}
        <section className="mr-panel" id="mr-search-section">
          <div className="mr-section-heading">
            <h2 className="mr-section-title">Find a song</h2>
            <span className="mr-count">YouTube</span>
          </div>

          <form className="mr-search-form" onSubmit={handleSearchSubmit}>
            <input
              className="mr-search-input"
              type="search"
              placeholder="Song or artist name..."
              autoComplete="off"
              value={search.term}
              onChange={(e) => {
                search.setTerm(e.target.value);
                if (search.error) search.setError(null);
              }}
            />
            <button className="mr-search-btn" type="submit" disabled={search.searching}>
              {search.searching ? <Loader2 size={16} className="mr-spin" /> : <Search size={16} />}
              <span>Search</span>
            </button>
          </form>

          <p className="mr-hint">Search YouTube and tap + to add a song to your shared queue.</p>

          {search.error && (
            <div className="mr-results">
              <div className="mr-empty" role="alert">
                {search.error}
              </div>
            </div>
          )}

          {search.results.length > 0 && (
            <div className="mr-results">
              {search.results.map((video) => (
                <div key={video.id} className="mr-result">
                  <img className="mr-result-art" src={video.thumbnail} alt="" loading="lazy" />
                  <div className="mr-result-info">
                    <div className="mr-result-title">{video.title}</div>
                    <div className="mr-result-artist">{video.channel || 'Unknown artist'}</div>
                  </div>
                  <button
                    className="mr-add-btn"
                    onClick={() => handleAdd(video)}
                    disabled={addingId === video.id}
                    aria-label={`Add ${video.title} to queue`}
                  >
                    {addingId === video.id ? <Loader2 size={18} className="mr-spin" /> : <Plus size={20} />}
                  </button>
                </div>
              ))}

              {search.nextPageToken && (
                <button className="mr-load-more" onClick={() => search.run(search.nextPageToken!)} disabled={search.searching}>
                  {search.searching ? 'Loading…' : 'Load more'}
                </button>
              )}
            </div>
          )}

          {!search.searching && !search.error && search.results.length === 0 && (
            <div className="mr-results">
              <div className="mr-empty">
                <div className="mr-empty-icon">♫</div>
                Search for a song to get started.
              </div>
            </div>
          )}
        </section>

        {/* Now playing */}
        <section className="mr-panel mr-player-panel" id="mr-player-section">
          <div className="mr-section-heading">
            <h2 className="mr-section-title">Now playing</h2>
            <span className="mr-count">{statusText}</span>
          </div>

          <div className="mr-player-art">
            {/* The real shared YouTube player mounts here exactly once. */}
            <div ref={stageRef} className="mr-yt-player" title="SyncSound player" />

            {!hasTrack && (
              <div className="mr-player-placeholder">
                <div className="mr-art-note">♫</div>
                <div className="mr-art-caption">A song for us</div>
              </div>
            )}

            {loading && (
              <div className="mr-stage-overlay" role="status">
                <Loader2 size={20} className="mr-spin" aria-hidden="true" />
                <span>Loading the video…</span>
              </div>
            )}

            {failed && (
              <div className="mr-stage-overlay is-error" role="alert">
                <span>{yt.error}</span>
              </div>
            )}

            {needsGesture && !failed && (
              <div className="mr-stage-overlay" role="status">
                <button className="mr-btn-primary" onClick={onRequestPlay}>
                  <Play size={16} aria-hidden="true" /> Play the video
                </button>
                <span className="mr-stage-hint">
                  The browser blocked the automatic start. One tap and the room is on the same track again.
                </span>
              </div>
            )}
          </div>

          <div className="mr-player-details">
            <div className="mr-track-title">{hasTrack ? current!.title : 'Your song will appear here'}</div>
            <div className="mr-track-artist">
              {hasTrack ? current!.channel || 'Unknown artist' : 'Search YouTube and add a song to start listening.'}
            </div>
          </div>

          <div className="mr-progress">
            <div
              className="mr-progress-track"
              onClick={handleSeek}
              role="slider"
              tabIndex={0}
              aria-label="Seek position"
              aria-valuemin={0}
              aria-valuemax={Math.round(yt.duration)}
              aria-valuenow={Math.round(yt.currentTime)}
              onKeyDown={(e) => {
                if (!yt.duration) return;
                if (e.key === 'ArrowRight') onSeek(Math.min(yt.duration, yt.currentTime + 5));
                else if (e.key === 'ArrowLeft') onSeek(Math.max(0, yt.currentTime - 5));
              }}
            >
              <div className="mr-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="mr-time-row">
              <span>{formatTime(yt.currentTime)}</span>
              <span>{formatTime(yt.duration)}</span>
            </div>
          </div>

          <div className="mr-controls">
            <button className="mr-control" onClick={onPrevious} disabled={!hasPrevious} aria-label="Previous song">
              <SkipBack size={20} />
            </button>
            <button className="mr-control" onClick={onRewind5} disabled={!hasTrack} aria-label="Rewind 5 seconds">
              <RotateCcw size={20} />
            </button>
            <button
              className="mr-play-btn"
              onClick={onTogglePlayback}
              disabled={!hasTrack}
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause size={24} /> : <Play size={24} />}
            </button>
            <button className="mr-control" onClick={onForward5} disabled={!hasTrack} aria-label="Forward 5 seconds">
              <RotateCw size={20} />
            </button>
            <button className="mr-control" onClick={onNext} disabled={!hasNext} aria-label="Next song">
              <SkipForward size={20} />
            </button>
          </div>

          <div className="mr-player-status">
            <span className="mr-status-icon">
              <Music size={15} />
            </span>
            <span>{playerMessage}</span>
          </div>
        </section>

        {/* Queue */}
        <section className="mr-panel" id="mr-queue-section">
          <div className="mr-section-heading">
            <h2 className="mr-section-title">Our queue</h2>
            <span className="mr-count">
              {queue.length} {queue.length === 1 ? 'song' : 'songs'}
            </span>
          </div>

          <div id="mr-queue-list">
            {queue.length === 0 && (
              <div className="mr-empty">
                <div className="mr-empty-icon">♫</div>
                Your queue is empty.
                <br />
                Search YouTube and add your first song.
              </div>
            )}

            {queue.map((song, index) => (
              <div
                key={song.id}
                className={`mr-queue-item ${song.id === activeQueueItemId ? 'is-current' : ''}`}
              >
                <div className="mr-queue-number">{index + 1}</div>
                <img className="mr-queue-thumb" src={song.thumbnail} alt="" loading="lazy" />
                <div className="mr-queue-info">
                  <strong>{song.title}</strong>
                  <span>{song.channel}</span>
                </div>
                <div className="mr-queue-actions">
                  <button
                    className="mr-queue-action"
                    onClick={() => onPlayQueue(song.id)}
                    aria-label={`Play ${song.title}`}
                  >
                    <Play size={16} />
                  </button>
                  <button
                    className="mr-queue-action mr-queue-remove"
                    onClick={() => onRemoveQueue(song.id)}
                    aria-label={`Remove ${song.title}`}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mr-queue-footer">
            <span>{queue.length ? `${queue.length} ${queue.length === 1 ? 'song' : 'songs'} waiting` : 'Nothing waiting'}</span>
            <button className="mr-clear-btn" onClick={onOpenChat}>
              <MessageCircle size={14} /> Chat
            </button>
          </div>
        </section>
      </div>

      {/* Bottom navigation */}
      <nav className="mr-bottom-nav" aria-label="Mobile navigation">
        <button
          className={`mr-nav-btn ${activePanel === 'search' ? 'active' : ''}`}
          onClick={() => scrollToPanel('search')}
        >
          <span className="mr-nav-icon">
            <Search size={21} />
          </span>
          Search
        </button>
        <button
          className={`mr-nav-btn ${activePanel === 'player' ? 'active' : ''}`}
          onClick={() => scrollToPanel('player')}
        >
          <span className="mr-nav-icon">
            <Music size={21} />
          </span>
          Player
        </button>
        <button
          className={`mr-nav-btn ${activePanel === 'queue' ? 'active' : ''}`}
          onClick={() => scrollToPanel('queue')}
        >
          <span className="mr-nav-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M8 6h13M8 12h13M8 18h13" />
              <path d="M3 6h.01M3 12h.01M3 18h.01" />
            </svg>
          </span>
          Queue
        </button>
      </nav>

      {toast && <div className={`mr-toast ${toast.tone}`}>{toast.text}</div>}
    </main>
  );
}