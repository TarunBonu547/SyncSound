import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Phone,
  X,
  Minimize,
  Maximize,
  Loader2,
  Volume2,
} from 'lucide-react';
import type { VideoCall } from './useVideoCall';
import LiquidScrollbar from '../../components/common/LiquidScrollbar';
import './call.css';

type FloatingCallWindowProps = {
  call: VideoCall;
  /** The window is only rendered while this is true. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomCode: string | null;
  /** The name of the other person in the room, when it is known. */
  peerName?: string | null;
};

const MIN_WIDTH = 420;
const MIN_HEIGHT = 350;
const MAX_WIDTH = 960;
/** The space the window keeps to the edges of the screen. */
const MARGIN = 10;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/**
 * The video call as a floating window.
 *
 * The window lives above the application: it is positioned with `fixed`, so
 * opening, moving or resizing it never moves the player, the queue or the
 * chat. It is hidden completely until the video call is asked for, and
 * minimizing hides the window while an active call keeps running.
 */
export default function FloatingCallWindow({
  call,
  open,
  onOpenChange,
  roomCode,
  peerName,
}: FloatingCallWindowProps) {
  const {
    status,
    error,
    incoming,
    localStream,
    remoteStream,
    micEnabled,
    cameraEnabled,
    micPending,
    cameraPending,
    remoteMicEnabled,
    remoteCameraEnabled,
    remoteAudioBlocked,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMic,
    toggleCamera,
    dismiss,
    reportRemoteAudioBlocked,
  } = call;

  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const callBodyRef = useRef<HTMLDivElement>(null);

  const windowRef = useRef<HTMLDivElement | null>(null);

  const [frame, setFrame] = useState({ x: 0, y: 0, width: 920, height: 590 });
  const [maximized, setMaximized] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const hasPositionedRef = useRef(false);
  const previousFrameRef = useRef<typeof frame | null>(null);

  const gestureRef = useRef<{
    mode: 'move' | string | null;
    startX: number;
    startY: number;
    startXPos: number;
    startYPos: number;
    startW: number;
    startH: number;
    target: HTMLElement | null;
  }>({ mode: null, startX: 0, startY: 0, startXPos: 0, startYPos: 0, startW: 0, startH: 0, target: null });

  const busy = status === 'requesting' || status === 'calling' || status === 'connecting';
  const live = status === 'calling' || status === 'ringing' || status === 'connecting' || status === 'connected';

  /** The size the window may have right now. */
  const limits = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minW = Math.min(MIN_WIDTH, Math.max(0, vw - MARGIN * 2));
    const minH = Math.min(MIN_HEIGHT, Math.max(0, vh - MARGIN * 2));
    return {
      minW,
      minH,
      maxW: Math.max(minW, Math.min(MAX_WIDTH, vw - MARGIN * 2)),
      maxH: Math.max(minH, vh - MARGIN * 2),
    };
  }, []);

  useEffect(() => {
    if (open) setMinimized(false);
  }, [open]);

  // Center the window the first time; later restores keep its last position.
  useEffect(() => {
    if (!open || !windowRef.current) return;
    const { minW, minH, maxW, maxH } = limits();
    setFrame((current) => {
      const width = clamp(current.width, minW, maxW);
      const height = clamp(current.height, minH, maxH);
      if (!hasPositionedRef.current) {
        hasPositionedRef.current = true;
        return {
          width,
          height,
          x: Math.max(MARGIN, (window.innerWidth - width) / 2),
          y: Math.max(MARGIN, (window.innerHeight - height) / 2),
        };
      }
      return {
        width,
        height,
        x: clamp(current.x, 0, Math.max(0, window.innerWidth - width)),
        y: clamp(current.y, 0, Math.max(0, window.innerHeight - height)),
      };
    });
    windowRef.current.focus();
  }, [open, limits]);

  // Keep the window inside the viewport when the viewport changes.
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const { minW, minH, maxW, maxH } = limits();
      if (maximized) {
        setFrame({
          x: MARGIN,
          y: MARGIN,
          width: window.innerWidth - MARGIN * 2,
          height: window.innerHeight - MARGIN * 2,
        });
        return;
      }
      setFrame((f) => {
        const width = clamp(f.width, minW, maxW);
        const height = clamp(f.height, minH, maxH);
        return {
          width,
          height,
          x: clamp(f.x, 0, Math.max(0, window.innerWidth - width)),
          y: clamp(f.y, 0, Math.max(0, window.innerHeight - height)),
        };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, maximized, limits]);

  // Attach the streams to the video elements. The refs are read at attach
  // time, so a video element that mounts later still receives its stream.
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;
    if (el.srcObject !== remoteStream) el.srcObject = remoteStream;
    if (!remoteStream) return;
    const attempt = el.play();
    if (attempt) {
      attempt
        .then(() => reportRemoteAudioBlocked(false))
        .catch((err) => {
          console.debug('[call] remote video playback was blocked', { name: (err as { name?: string })?.name });
          reportRemoteAudioBlocked(true);
          // Mobile browsers may reject the first attempt: retry once.
          window.setTimeout(() => {
            const e2 = remoteVideoRef.current;
            if (!e2 || e2.srcObject !== remoteStream) return;
            const retry = e2.play();
            if (retry) retry.then(() => reportRemoteAudioBlocked(false)).catch(() => reportRemoteAudioBlocked(true));
          }, 600);
        });
    }
    return () => {
      if (el.srcObject === remoteStream) el.srcObject = null;
    };
  }, [remoteStream, reportRemoteAudioBlocked, status, open]);

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (el.srcObject !== localStream) el.srcObject = localStream;
    if (!localStream) return;
    const attempt = el.play();
    if (attempt) {
      attempt.catch(() => {
        console.debug('[call] local preview playback was blocked');
        // Retry once: mobile browsers can be strict about the first attempt.
        window.setTimeout(() => {
          const e2 = localVideoRef.current;
          if (!e2 || e2.srcObject !== localStream) return;
          const retry = e2.play();
          if (retry) retry.catch(() => undefined);
        }, 600);
      });
    }
    return () => {
      if (el.srcObject === localStream) el.srcObject = null;
    };
  }, [localStream, status, open]);

  // Escape hides the window without ending a live call.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const startGesture = useCallback((e: ReactPointerEvent, mode: 'move' | string) => {
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // The capture is a convenience, the window listeners do the work.
    }
    const rect = windowRef.current!.getBoundingClientRect();
    gestureRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startXPos: rect.left,
      startYPos: rect.top,
      startW: rect.width,
      startH: rect.height,
      target,
    };
    setDragging(mode === 'move');
    setResizing(mode !== 'move');
  }, []);

  const onMove = useCallback((e: PointerEvent) => {
    const g = gestureRef.current;
    if (!g.mode || !windowRef.current) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { minW, minH, maxW, maxH } = limits();

    let x = g.startXPos;
    let y = g.startYPos;
    let w = g.startW;
    let h = g.startH;

    const apply = (mode: string) => {
      if (mode === 'move') {
        x = clamp(g.startXPos + dx, 0, Math.max(0, vw - w));
        y = clamp(g.startYPos + dy, 0, Math.max(0, vh - h));
      } else if (mode.includes('e')) {
        w = clamp(g.startW + dx, minW, maxW);
      } else if (mode.includes('w')) {
        w = clamp(g.startW - dx, minW, maxW);
        x = g.startXPos + g.startW - w;
      }
      if (mode.includes('s')) {
        h = clamp(g.startH + dy, minH, maxH);
      } else if (mode.includes('n')) {
        h = clamp(g.startH - dy, minH, maxH);
        y = g.startYPos + g.startH - h;
      }
      x = clamp(x, 0, Math.max(0, vw - w));
      y = clamp(y, 0, Math.max(0, vh - h));
    };
    apply(g.mode);

    setFrame((f) => {
      const next = { ...f, x, y };
      if (g.mode !== 'move') {
        next.width = w;
        next.height = h;
      }
      return next;
    });
  }, [limits]);

  const onUp = useCallback(() => {
    const g = gestureRef.current;
    if (g.target) {
      try {
        g.target.releasePointerCapture(0);
      } catch {
        // The capture may already be gone.
      }
    }
    gestureRef.current = {
      mode: null,
      startX: 0,
      startY: 0,
      startXPos: 0,
      startYPos: 0,
      startW: 0,
      startH: 0,
      target: null,
    };
    setDragging(false);
    setResizing(false);
  }, []);

  useEffect(() => {
    if (!dragging && !resizing) return;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging, resizing, onMove, onUp]);

  const statusText = () => {
    switch (status) {
      case 'idle':
        return 'Private call in this room.';
      case 'requesting':
        return 'Asking for camera and microphone…';
      case 'calling':
        return 'Ringing the other person…';
      case 'ringing':
        return 'Incoming call.';
      case 'connecting':
        return 'Connecting the call…';
      case 'connected':
        return peerName ? `Call with ${peerName}` : 'Call connected.';
      case 'ended':
        return 'The call has ended.';
      case 'failed':
        return 'The call did not work out.';
    }
  };

  /** Hides the window. An active call keeps running. */
  const close = () => {
    if (status === 'ringing') declineCall();
    else if (live) endCall();
    else dismiss();
    setMinimized(false);
    onOpenChange(false);
  };

  const toggleMaximize = () => {
    if (maximized) {
      const previous = previousFrameRef.current;
      const { minW, minH, maxW, maxH } = limits();
      if (previous) {
        const width = clamp(previous.width, minW, maxW);
        const height = clamp(previous.height, minH, maxH);
        setFrame({
          width,
          height,
          x: clamp(previous.x, 0, Math.max(0, window.innerWidth - width)),
          y: clamp(previous.y, 0, Math.max(0, window.innerHeight - height)),
        });
      }
      setMaximized(false);
      return;
    }

    previousFrameRef.current = frame;
    setFrame({
      x: MARGIN,
      y: MARGIN,
      width: window.innerWidth - MARGIN * 2,
      height: window.innerHeight - MARGIN * 2,
    });
    setMaximized(true);
  };

  const resumeAudio = () => {
    const el = remoteVideoRef.current;
    if (!el) return;
    const attempt = el.play();
    if (attempt) {
      attempt.then(() => reportRemoteAudioBlocked(false)).catch(() => undefined);
    }
  };

  // Hidden completely until the user opens the video call.
  if (!open) {
    if (status === 'ringing' && incoming) {
      return (
        <div className="incoming-call-banner" role="alert" aria-label="Incoming video call">
          <span className="banner-dot" aria-hidden="true" />
          <span>Incoming {incoming.media === 'audio' ? 'audio' : 'video'} call.</span>
          <button className="btn" onClick={declineCall}>
            <PhoneOff size={18} aria-hidden="true" /> Decline
          </button>
          <button className="btn primary" onClick={acceptCall}>
            <Phone size={18} aria-hidden="true" /> Accept
          </button>
        </div>
      );
    }
    if (live || minimized) {
      // The dock restores the window without ending a live call.
      return (
        <div className="call-dock" role="status">
          <span className="banner-dot" aria-hidden="true" />
          <span>{live ? 'Call is running' : 'Video call minimized'}</span>
          <button className="btn sm" onClick={() => { setMinimized(false); onOpenChange(true); }}>
            Show
          </button>
        </div>
      );
    }
    return null;
  }

  return (
    <div
      ref={windowRef}
      tabIndex={-1}
      role="dialog"
      aria-label="Video call"
      className={`floating-call ${maximized ? 'is-maximized' : ''} ${dragging ? 'is-dragging' : ''}`}
      style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}
    >
      <div className="floating-call-title-bar">
        <div
          className="floating-call-drag"
          onPointerDown={(e) => startGesture(e, 'move')}
          role="presentation"
        >
          <span className="floating-call-mark" aria-hidden="true">
            <Video size={18} />
          </span>
          <div className="floating-call-head-text">
            <p className="floating-call-title">SyncSound</p>
            <p className="floating-call-status">{statusText()}</p>
          </div>
        </div>
        <div className="floating-call-buttons">
          <button
            className="btn icon"
            onClick={() => { setMinimized(true); onOpenChange(false); }}
            title="Minimize the window"
            aria-label="Minimize the window"
          >
            <Minimize size={16} aria-hidden="true" />
          </button>
          <button
            className="btn icon"
            onClick={toggleMaximize}
            title={maximized ? 'Restore the window' : 'Maximize the window'}
            aria-label={maximized ? 'Restore the window' : 'Maximize the window'}
          >
            {maximized ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
          </button>
          <button className="btn icon" onClick={close} title="End the call and close the window" aria-label="End the call and close the window">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={callBodyRef} className="floating-call-body" id="floating-call-body">
        {error && (
          <p className="call-error" role="alert">
            {error.message}
          </p>
        )}

        {status === 'idle' && (
          <div className="call-body call-body-center">
            <span className="call-illustration" aria-hidden="true">
              <Video size={26} />
            </span>
            <p className="call-hint">
              Only the two people in room <strong>{roomCode || '—'}</strong> can reach each other. The music
              keeps playing while you talk.
            </p>
            <button className="btn primary" onClick={startCall} disabled={!roomCode}>
              <Phone size={18} aria-hidden="true" /> Start call
            </button>
          </div>
        )}

        {status === 'requesting' && (
          <div className="call-body call-body-center">
            <Loader2 size={22} className="call-spinner" />
            <p className="call-hint">Waiting for camera and microphone permission.</p>
          </div>
        )}

        {status === 'calling' && (
          <div className="call-body call-body-center">
            <Loader2 size={22} className="call-spinner" />
            <p className="call-hint">Waiting for the other person to pick up.</p>
            <button className="btn" onClick={endCall}>
              <PhoneOff size={18} aria-hidden="true" /> Cancel
            </button>
          </div>
        )}

        {status === 'ringing' && (
          <div className="call-body call-body-center">
            <span className="call-pulse" aria-hidden="true">
              <Phone size={20} />
            </span>
            <p className="call-hint">Incoming {incoming?.media === 'audio' ? 'audio' : 'video'} call.</p>
            <div className="call-action-row">
              <button className="btn" onClick={declineCall}>
                <PhoneOff size={18} aria-hidden="true" /> Decline
              </button>
              <button className="btn primary" onClick={acceptCall}>
                <Phone size={18} aria-hidden="true" /> Accept
              </button>
            </div>
          </div>
        )}

        {status === 'connecting' && (
          <div className="call-body call-body-center">
            <Loader2 size={22} className="call-spinner" />
            <p className="call-hint">Setting up the secure peer connection…</p>
          </div>
        )}

        {status === 'connected' && (
          <div className="call-body call-body-media">
            <div className="call-video-area">
              <div className="call-video">
                <video ref={remoteVideoRef} className="call-video-el" autoPlay playsInline />
                {(!remoteStream || !remoteCameraEnabled) && (
                  <div className="call-video-off call-remote-off">
                    <VideoOff size={24} aria-hidden="true" />
                    <span>{remoteCameraEnabled ? 'Waiting for video…' : 'The camera is off'}</span>
                  </div>
                )}
                <span className="call-participant-name">{peerName || 'Other participant'}</span>
                {!remoteMicEnabled && (
                  <span className="call-remote-muted" title="The microphone is muted">
                    <MicOff size={16} aria-hidden="true" />
                  </span>
                )}
                <div className="call-preview">
                  <video ref={localVideoRef} className="call-preview-el" autoPlay playsInline muted />
                  {(!cameraEnabled || !localStream?.getVideoTracks().length) && (
                    <span className="call-preview-off">
                      <VideoOff size={16} aria-hidden="true" />
                      <span>Camera off</span>
                    </span>
                  )}
                  <span className="call-local-name">You</span>
                </div>
              </div>
              {remoteAudioBlocked && (
                <button className="call-audio-nudge" onClick={resumeAudio}>
                  <Volume2 size={18} aria-hidden="true" /> Tap to hear the other person
                </button>
              )}
            </div>

            <div className="call-controls">
              <button
                className={`btn icon call-control ${micEnabled ? '' : 'is-off'}`}
                onClick={toggleMic}
                title={micEnabled ? 'Mute the microphone' : 'Unmute the microphone'}
                aria-label={micEnabled ? 'Mute the microphone' : 'Unmute the microphone'}
                aria-pressed={!micEnabled}
                disabled={!localStream?.getAudioTracks().length || micPending}
              >
                {micEnabled ? <Mic size={20} aria-hidden="true" /> : <MicOff size={20} aria-hidden="true" />}
              </button>
              <button
                className={`btn icon call-control ${cameraEnabled ? '' : 'is-off'}`}
                onClick={toggleCamera}
                title={localStream?.getVideoTracks().length ? (cameraEnabled ? 'Turn the camera off' : 'Turn the camera on') : 'Camera unavailable'}
                aria-label={localStream?.getVideoTracks().length ? (cameraEnabled ? 'Turn the camera off' : 'Turn the camera on') : 'Camera unavailable'}
                aria-pressed={!cameraEnabled}
                disabled={!localStream?.getVideoTracks().length || cameraPending}
              >
                {cameraEnabled ? <Video size={20} aria-hidden="true" /> : <VideoOff size={20} aria-hidden="true" />}
              </button>
              <button
                className="btn icon call-control is-hangup"
                onClick={endCall}
                title="End the call"
                aria-label="End the call"
              >
                <PhoneOff size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {(status === 'ended' || status === 'failed') && (
          <div className="call-body call-body-center">
            <p className="call-hint">
              {status === 'failed' ? 'The call did not work out.' : 'The call has ended.'}
            </p>
            <div className="call-action-row">
              {status === 'failed' && (
                <button className="btn primary" onClick={startCall} disabled={busy}>
                  <Phone size={18} aria-hidden="true" /> Try again
                </button>
              )}
              <button className="btn" onClick={close}>
                Close
              </button>
            </div>
          </div>
        )}
        <LiquidScrollbar contentRef={callBodyRef} contentId="floating-call-body" autoHide />
      </div>

      <div className="resize-handle nw" onPointerDown={(e) => startGesture(e, 'nw')} />
      <div className="resize-handle ne" onPointerDown={(e) => startGesture(e, 'ne')} />
      <div className="resize-handle sw" onPointerDown={(e) => startGesture(e, 'sw')} />
      <div className="resize-handle se" onPointerDown={(e) => startGesture(e, 'se')} />
      <div className="resize-handle n" onPointerDown={(e) => startGesture(e, 'n')} />
      <div className="resize-handle s" onPointerDown={(e) => startGesture(e, 's')} />
      <div className="resize-handle w" onPointerDown={(e) => startGesture(e, 'w')} />
      <div className="resize-handle e" onPointerDown={(e) => startGesture(e, 'e')} />
    </div>
  );
}
