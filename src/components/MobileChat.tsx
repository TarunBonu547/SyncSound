import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, Send, Reply, X, MessageCircle, Music } from 'lucide-react';
import type { ChatEntry, Track } from '../types/music';
import { formatTime } from '../utils/avatar';
import { MAX_CHAT_LENGTH } from '../hooks/useRoom';
import '../styles/mobile-chat.css';

type ReplyTarget = { messageId: string; senderId: string; senderName: string; text: string };

export type MobileChatProps = {
  roomCode: string | null;
  roomName: string | null;
  connected: boolean;
  messages: ChatEntry[];
  /** Remote participants who are currently typing, keyed by client id. */
  typing: Record<string, { clientId: string; name: string }>;
  draft: string;
  chatError: string | null;
  chatSending: boolean;
  replyTo: ReplyTarget | null;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  sendTyping: (start: boolean) => void;
  onSelectReply: (message: ReplyTarget) => void;
  onCancelReply: () => void;
  onBack: () => void;
  /** The track that plays, for the small now-playing card. */
  current: Track | null;
  playing: boolean;
};

const QUOTE_PREVIEW_LENGTH = 110;
/** How close to the bottom counts as "following the newest message". */
const NEAR_BOTTOM_PX = 80;

function previewOf(text: string) {
  if (text.length <= QUOTE_PREVIEW_LENGTH) return text;
  const slice = text.slice(0, QUOTE_PREVIEW_LENGTH);
  const space = slice.lastIndexOf(' ');
  return `${space > 40 ? slice.slice(0, space) : slice}…`;
}

/**
 * The dedicated full-screen mobile chat.
 *
 * It is a thin view over the one room state the application already owns:
 * the messages, the draft, the typing indicators and the send action all come
 * from `useRoom`, so the Socket.IO events, the message shape and the room
 * management are reused as they are. The listening room stays mounted
 * underneath, so the shared player keeps playing and nothing is duplicated.
 */
export default function MobileChat({
  roomCode,
  roomName,
  connected,
  messages,
  typing,
  draft,
  chatError,
  chatSending,
  replyTo,
  onDraftChange,
  onSend,
  sendTyping,
  onSelectReply,
  onCancelReply,
  onBack,
  current,
  playing,
}: MobileChatProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  /** True while the user is looking at the newest message. */
  const atBottomRef = useRef(true);
  /** True after the first paint, so history never animates in. */
  const mountedRef = useRef(false);
  /** Whether the local participant has emitted TYPING_START. */
  const isTypingRef = useRef(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The visible viewport, so the input stays above the mobile keyboard. */
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);
  /** Whether the "jump to latest" pill should be offered. */
  const [showJump, setShowJump] = useState(false);

  const lastId = messages.length ? messages[messages.length - 1].id : null;
  const inRoom = !!roomCode;

  /** Keeps the chat box glued to the visible area above the keyboard. */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const height = vv.height;
      const top = vv.offsetTop;
      setViewport({ height, top });
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  /** Scrolls the message list to the newest message. */
  const scrollToBottom = useCallback((behavior: ScrollBehavior) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  /**
   * Follow the newest message only while the user is already at the bottom.
   * Scrolling up to read history clears the follow state, so an incoming
   * message never yanks the reader back down.
   */
  useLayoutEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      atBottomRef.current = true;
      setShowJump(false);
      scrollToBottom('auto');
      return;
    }
    if (atBottomRef.current) {
      scrollToBottom('smooth');
    }
  }, [lastId, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    atBottomRef.current = distance < NEAR_BOTTOM_PX;
    setShowJump(distance > NEAR_BOTTOM_PX);
  };

  /** Explicitly returns to the newest message. */
  const jumpToLatest = useCallback(() => {
    atBottomRef.current = true;
    setShowJump(false);
    scrollToBottom('smooth');
  }, [scrollToBottom]);

  /** Brings the message a reply refers to back into view. */
  const jumpToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`mr-msg-${messageId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  /**
   * Distinguishes a tap (select for reply) from a scroll gesture, so reading
   * history never turns into an accidental reply. Interactive children and an
   * active text selection are left alone.
   */
  const tapStart = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const handleMsgPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    tapStart.current = { x: event.clientX, y: event.clientY, moved: false };
  };

  const handleMsgPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = tapStart.current;
    if (!start) return;
    if (Math.abs(event.clientX - start.x) > 10 || Math.abs(event.clientY - start.y) > 10) {
      start.moved = true;
    }
  };

  const handleMsgPointerUp = (event: React.PointerEvent<HTMLDivElement>, m: ChatEntry) => {
    const start = tapStart.current;
    tapStart.current = null;
    if (!start || start.moved) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, .mr-chat-quote')) return;
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    onSelectReply({ messageId: m.id, senderId: m.userId, senderName: m.userName, text: m.text });
  };

  const handleMsgPointerCancel = () => {
    tapStart.current = null;
  };

  /** Emits typing transitions the same way the desktop chat does. */
  const onDraftChangeWithTyping = useCallback(
    (value: string) => {
      onDraftChange(value);
      const typing = value.trim().length > 0;
      if (typing && !isTypingRef.current) {
        isTypingRef.current = true;
        sendTyping(true);
      }
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (typing) {
        typingTimer.current = setTimeout(() => {
          isTypingRef.current = false;
          sendTyping(false);
          typingTimer.current = null;
        }, 2000);
      } else {
        isTypingRef.current = false;
        sendTyping(false);
        typingTimer.current = null;
      }
    },
    [onDraftChange, sendTyping],
  );

  /** Stops the local typing indicator when the screen closes. */
  useEffect(() => {
    return () => {
      isTypingRef.current = false;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = null;
      sendTyping(false);
    };
  }, [sendTyping]);

  const submit = useCallback(() => {
    if (!inRoom || chatSending) return;
    const text = draft.trim();
    if (!text) return;
    isTypingRef.current = false;
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = null;
    sendTyping(false);
    atBottomRef.current = true;
    setShowJump(false);
    onSend();
    // Keep the keyboard open and the caret ready for the next message.
    inputRef.current?.focus();
  }, [inRoom, chatSending, draft, sendTyping, onSend]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter') return;
    if (event.shiftKey) return; // Shift+Enter inserts a newline.
    event.preventDefault();
    submit();
  };

  /** Grows the input up to a few lines, then scrolls. */
  const autoGrow = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const typingNames = Object.values(typing).map((t) => t.name);
  const typingLabel =
    typingNames.length === 0
      ? ''
      : typingNames.length === 1
        ? `${typingNames[0]} is typing…`
        : `${typingNames.slice(0, 2).join(' and ')}${typingNames.length > 2 ? ` +${typingNames.length - 2}` : ''} are typing…`;

  const chatStyle: React.CSSProperties = viewport
    ? { height: `${viewport.height}px`, top: `${viewport.top}px` }
    : {};

  return (
    <section className="mr-chat" role="dialog" aria-modal="true" aria-label="Room chat" style={chatStyle}>
      {/* Header */}
      <header className="mr-chat-header">
        <button className="mr-chat-back" onClick={onBack} aria-label="Back to the room">
          <ChevronLeft size={24} />
        </button>
        <div className="mr-chat-heading">
          <h1 className="mr-chat-title">Our little chat</h1>
          <div className="mr-chat-sub">
            <span className="mr-chat-code">{roomCode ? `ROOM — ${roomCode}` : 'ROOM — —'}</span>
            <span className={`mr-chat-conn ${connected ? '' : 'is-offline'}`}>
              <span className="mr-chat-dot" />
              {connected ? 'Connected' : 'Reconnecting'}
            </span>
          </div>
        </div>
      </header>

      {/* Current song card */}
      {current && (
        <div className="mr-chat-song">
          <img src={current.thumbnail} alt="" className="mr-chat-song-art" />
          <div className="mr-chat-song-info">
            <span className="mr-chat-song-label">
              <Music size={12} /> {playing ? 'Now playing' : 'Paused'}
            </span>
            <strong className="mr-chat-song-title">{current.title}</strong>
            <span className="mr-chat-song-artist">{current.channel || 'Unknown artist'}</span>
          </div>
          {playing && (
            <span className="mr-chat-eq" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="mr-chat-scroll" ref={scrollRef} onScroll={handleScroll} role="log" aria-live="polite">
        {messages.length === 0 ? (
          <div className="mr-chat-empty">
            <span className="mr-chat-empty-icon">
              <MessageCircle size={30} />
            </span>
            <h2 className="mr-chat-empty-title">No messages yet</h2>
            <p className="mr-chat-empty-hint">Say hello to {roomName || 'the room'}.</p>
          </div>
        ) : (
          messages.map((m) => {
            const quote = m.replyTo;
            return (
              <div
                key={m.id}
                id={`mr-msg-${m.id}`}
                className={`mr-chat-msg ${m.isSelf ? 'is-self' : ''}`}
                onPointerDown={handleMsgPointerDown}
                onPointerMove={handleMsgPointerMove}
                onPointerUp={(event) => handleMsgPointerUp(event, m)}
                onPointerCancel={handleMsgPointerCancel}
              >
                {!m.isSelf && (
                  <span className="mr-chat-avatar" style={{ background: m.color }} aria-hidden="true">
                    {m.initials}
                  </span>
                )}
                <div className="mr-chat-msg-body">
                  {!m.isSelf && <span className="mr-chat-author">{m.userName}</span>}
                  <div className="mr-chat-bubble">
                    {quote && (
                      <div
                        className="mr-chat-quote"
                        role="button"
                        tabIndex={0}
                        onClick={(event) => {
                          event.stopPropagation();
                          jumpToMessage(quote.messageId);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            event.stopPropagation();
                            jumpToMessage(quote.messageId);
                          }
                        }}
                      >
                        <span className="mr-chat-quote-sender">{quote.senderName}</span>
                        <p className="mr-chat-quote-text">{previewOf(quote.text)}</p>
                      </div>
                    )}
                    <p className="mr-chat-text">{m.text}</p>
                  </div>
                  <div className="mr-chat-meta">
                    <time className="mr-chat-time">{formatTime(m.timestamp)}</time>
                    <button
                      type="button"
                      className="mr-chat-reply-btn"
                      onClick={() =>
                        onSelectReply({
                          messageId: m.id,
                          senderId: m.userId,
                          senderName: m.userName,
                          text: m.text,
                        })
                      }
                      aria-label={`Reply to ${m.userName}`}
                    >
                      <Reply size={13} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
        {showJump && (
          <button type="button" className="mr-chat-jump" onClick={jumpToLatest}>
            Latest ↓
          </button>
        )}
      </div>

      {/* Typing indicator */}
      {typingLabel && (
        <div className="mr-chat-typing" role="status" aria-live="polite">
          <span className="mr-chat-typing-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>{typingLabel}</span>
        </div>
      )}

      {/* Reply preview + error + composer */}
      <div className="mr-chat-composer">
        {replyTo && (
          <div className="mr-chat-reply-preview">
            <button type="button" className="mr-chat-reply-cancel" onClick={onCancelReply} aria-label="Cancel reply">
              <X size={16} />
            </button>
            <div className="mr-chat-reply-info">
              <span className="mr-chat-reply-label">Replying to {replyTo.senderName}</span>
              <p className="mr-chat-reply-text">{previewOf(replyTo.text)}</p>
            </div>
          </div>
        )}

        {chatError && (
          <p className="mr-chat-error" role="alert">
            {chatError}
          </p>
        )}
        {!connected && (
          <p className="mr-chat-error" role="status">
            The connection is broken. Messages are sent again once it is back.
          </p>
        )}

        <form
          className="mr-chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            ref={inputRef}
            className="mr-chat-input"
            value={draft}
            rows={1}
            maxLength={MAX_CHAT_LENGTH}
            disabled={!inRoom}
            placeholder={inRoom ? 'Message the room…' : 'Join a room to chat'}
            aria-label="Message"
            onChange={(e) => {
              onDraftChangeWithTyping(e.target.value);
              autoGrow(e.target);
            }}
            onKeyDown={handleKeyDown}
          />
          <button
            className="mr-chat-send"
            type="submit"
            disabled={!inRoom || chatSending || draft.trim().length === 0}
            aria-label="Send message"
          >
            <Send size={18} />
          </button>
        </form>
      </div>
    </section>
  );
}