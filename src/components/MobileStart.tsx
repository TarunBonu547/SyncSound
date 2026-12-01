import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSocket } from '../hooks/useSocket';
import { readClientId } from '../utils/clientId';
import { normalizeDisplayName, saveDisplayName } from '../utils/displayName';
import { ROOM_CODE_LENGTH, formatRoomCodeInput, isValidRoomCode } from '../utils/roomCode';
import '../styles/mobile-start.css';

function detectCode(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('code') || params.get('room') || '';
}

type Popup = 'create' | 'join' | null;

type MobileStartProps = {
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  onRoomEntered: (code: string, name?: string | null) => void;
};

/** The invite link is followed once per page load, not on every visit. */
let linkJoinStarted = false;

export default function MobileStart({ displayName, onDisplayNameChange, onRoomEntered }: MobileStartProps) {
  const { socket } = useSocket();
  const [popup, setPopup] = useState<Popup>(null);
  const [createName, setCreateName] = useState(displayName);
  const [roomName, setRoomName] = useState('');
  const [joinName, setJoinName] = useState(displayName);
  const [joinCode, setJoinCode] = useState(() => formatRoomCodeInput(detectCode()));
  const [createError, setCreateError] = useState('');
  const [joinError, setJoinError] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const linkCode = useRef(detectCode());
  const clientId = useRef(readClientId());
  const createNameRef = useRef<HTMLInputElement>(null);
  const joinNameRef = useRef<HTMLInputElement>(null);

  // Keep the name fields in sync with the name the app already knows.
  useEffect(() => {
    setCreateName(displayName);
    setJoinName(displayName);
  }, [displayName]);

  // Lock the background scroll, focus the first field and close on Escape.
  useEffect(() => {
    if (!popup) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPopup(null);
    };
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => {
      if (popup === 'create') createNameRef.current?.focus();
      else joinNameRef.current?.focus();
    }, 60);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [popup]);

  const openCreate = () => {
    setCreateError('');
    setPopup('create');
  };

  const openJoin = () => {
    setJoinError('');
    setPopup('join');
  };

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    const who = normalizeDisplayName(createName);
    const name = roomName.trim();
    if (!who) {
      setCreateError('Please enter your name');
      return;
    }
    if (!name) {
      setCreateError('Please enter a room name');
      return;
    }
    if (!socket) {
      setCreateError('Not connected');
      return;
    }
    setIsCreating(true);
    setCreateError('');
    saveDisplayName(who);
    onDisplayNameChange(who);
    socket.emit('create-room', { name, clientId: clientId.current, displayName: who }, (res: any) => {
      setIsCreating(false);
      if (!res?.ok) {
        setCreateError(res?.error || 'Failed to create room');
        return;
      }
      setPopup(null);
      onRoomEntered(res.code, res.name);
    });
  };

  const handleJoin = (event: FormEvent) => {
    event.preventDefault();
    const who = normalizeDisplayName(joinName);
    const code = joinCode.trim();
    if (!who) {
      setJoinError('Please enter your name');
      return;
    }
    if (!isValidRoomCode(code)) {
      setJoinError('Please enter a valid room code');
      return;
    }
    if (!socket) {
      setJoinError('Not connected');
      return;
    }
    setIsJoining(true);
    setJoinError('');
    saveDisplayName(who);
    onDisplayNameChange(who);
    socket.emit('join-room', { code, clientId: clientId.current, displayName: who }, (res: any) => {
      setIsJoining(false);
      if (!res?.ok) {
        setJoinError(res?.error || 'Room not found or expired');
        return;
      }
      setPopup(null);
      onRoomEntered(res.code, res.name);
    });
  };

  // An invite link joins the room right away when the name is already known.
  useEffect(() => {
    if (!linkCode.current || !socket || linkJoinStarted) return;
    const who = normalizeDisplayName(displayName);
    if (!who) {
      setJoinCode(formatRoomCodeInput(linkCode.current));
      setPopup('join');
      linkJoinStarted = true;
      return;
    }
    linkJoinStarted = true;
    setIsJoining(true);
    socket.emit('join-room', { code: linkCode.current, clientId: clientId.current, displayName: who }, (res: any) => {
      setIsJoining(false);
      if (!res?.ok) {
        setJoinError(res?.error || 'Room not found or expired');
        setJoinCode(formatRoomCodeInput(linkCode.current));
        setPopup('join');
        return;
      }
      onRoomEntered(res.code, res.name);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, displayName]);

  const isJoin = popup === 'join';

  return (
    <>
      <div className="ms-page">
        <nav className="ms-navbar">
          <div className="ms-logo">
            <img src="/logo.svg" alt="SyncSound" />
          </div>
          <div className="ms-status">
            <span className="ms-status-dot" aria-hidden="true" />
            READY TO CONNECT
          </div>
        </nav>

        <section className="ms-hero">
          <div className="ms-eyebrow">YOUR SPACE. YOUR SOUND.</div>
          <h1>
            Music brings us<br />
            <span>closer.</span>
          </h1>
          <p>Create a room, invite someone and listen together. Every song, every moment, in sync.</p>
        </section>

        <section className="ms-options">
          <button type="button" className="ms-room-card" onClick={openCreate}>
            <div className="ms-card-top">
              <span className="ms-card-label">01 / HOST</span>
              <span className="ms-card-icon" aria-hidden="true">
                ↗
              </span>
            </div>
            <div className="ms-card-title">Create a room.</div>
            <p className="ms-card-description">Start a new listening session and bring someone along.</p>
            <div className="ms-card-bottom">
              <span className="ms-card-action">CREATE YOUR ROOM</span>
              <span className="ms-arrow" aria-hidden="true">
                →
              </span>
            </div>
          </button>

          <button type="button" className="ms-room-card ms-join-card" onClick={openJoin}>
            <div className="ms-card-top">
              <span className="ms-card-label">02 / GUEST</span>
              <span className="ms-card-icon" aria-hidden="true">
                ⌁
              </span>
            </div>
            <div className="ms-card-title">Join a room.</div>
            <p className="ms-card-description">Have a room code already? Enter it and tune in.</p>
            <div className="ms-card-bottom">
              <span className="ms-card-action">JOIN THE SESSION</span>
              <span className="ms-arrow" aria-hidden="true">
                →
              </span>
            </div>
          </button>
        </section>

        <footer className="ms-footer">MADE FOR SHARED LISTENING</footer>
      </div>

      <div
        className={`ms-overlay ${popup ? 'active' : ''}`}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPopup(null);
        }}
        aria-hidden={!popup}
      >
        <section className="ms-modal" role="dialog" aria-modal="true" aria-labelledby="ms-modal-title">
          <div className="ms-modal-handle" aria-hidden="true" />

          <div className="ms-modal-header">
            <div>
              <div className="ms-modal-eyebrow">{isJoin ? '02 / GUEST' : '01 / HOST'}</div>
              <h2 id="ms-modal-title">{isJoin ? 'Join a room.' : 'Create a room.'}</h2>
              <p className="ms-modal-description">
                {isJoin ? 'Enter your details and tune in together.' : 'Set up your listening session.'}
              </p>
            </div>
            <button type="button" className="ms-close-btn" onClick={() => setPopup(null)} aria-label="Close">
              ×
            </button>
          </div>

          {isJoin ? (
            <form className="ms-form ms-join-form" onSubmit={handleJoin}>
              <div className="ms-form-group">
                <label htmlFor="ms-join-name">Your name</label>
                <input
                  ref={joinNameRef}
                  id="ms-join-name"
                  type="text"
                  placeholder="What should we call you?"
                  maxLength={30}
                  autoComplete="name"
                  spellCheck={false}
                  value={joinName}
                  onChange={(event) => setJoinName(event.target.value)}
                  required
                />
              </div>

              <div className="ms-form-group">
                <label htmlFor="ms-join-code">Room code</label>
                <input
                  id="ms-join-code"
                  className="ms-room-code-input"
                  type="text"
                  placeholder="SS-XXXXXX"
                  maxLength={ROOM_CODE_LENGTH}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={joinCode}
                  onChange={(event) => {
                    setJoinCode(formatRoomCodeInput(event.target.value));
                    if (joinError) setJoinError('');
                  }}
                  required
                />
                <div className="ms-field-hint">
                  <span>Enter the code shared by your host.</span>
                  <span className="ms-counter">
                    {joinCode.length}/{ROOM_CODE_LENGTH}
                  </span>
                </div>
                {joinError && (
                  <div className="ms-error" role="alert">
                    {joinError}
                  </div>
                )}
              </div>

              <button type="submit" className="ms-submit-btn" disabled={isJoining}>
                {isJoining ? 'JOINING…' : 'JOIN THE SESSION →'}
              </button>
            </form>
          ) : (
            <form className="ms-form" onSubmit={handleCreate}>
              <div className="ms-form-group">
                <label htmlFor="ms-create-name">Your name</label>
                <input
                  ref={createNameRef}
                  id="ms-create-name"
                  type="text"
                  placeholder="What should we call you?"
                  maxLength={30}
                  autoComplete="name"
                  spellCheck={false}
                  value={createName}
                  onChange={(event) => setCreateName(event.target.value)}
                  required
                />
              </div>

              <div className="ms-form-group">
                <label htmlFor="ms-create-room-name">Room name</label>
                <input
                  id="ms-create-room-name"
                  type="text"
                  placeholder="e.g. Late night listening"
                  maxLength={50}
                  value={roomName}
                  onChange={(event) => setRoomName(event.target.value)}
                  required
                />
              </div>

              {createError && (
                <div className="ms-error" role="alert">
                  {createError}
                </div>
              )}

              <button type="submit" className="ms-submit-btn" disabled={isCreating}>
                {isCreating ? 'CREATING…' : 'CREATE YOUR ROOM →'}
              </button>
            </form>
          )}
        </section>
      </div>
    </>
  );
}