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

  /** Scrolls to the newest message only when the user was already at the end. */
  const scrollToBottom = useCallback((behavior: ScrollBehavior) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useLayoutEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      atBottomRef.current = true;
      scrollToBottom('auto');
      return;
    }
    const last = messages[messages.length - 1];
    const fromSelf = last?.isSelf;
    if (atBottomRef.current || fromSelf) {
      scrollToBottom('smooth');
    }
  }, [lastId, messages, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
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
              <div key={m.id} className={`mr-chat-msg ${m.isSelf ? 'is-self' : ''}`}>
                {!m.isSelf && (
                  <span className="mr-chat-avatar" style={{ background: m.color }} aria-hidden="true">
                    {m.initials}
                  </span>
                )}
                <div className="mr-chat-msg-body">
                  {!m.isSelf && <span className="mr-chat-author">{m.userName}</span>}
                  <div className="mr-chat-bubble">
                    {quote && (
                      <div className="mr-chat-quote">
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