import { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2, X, Pencil, Check } from 'lucide-react';
import type { SongDedication } from '../../types/music';

type DedicationCardProps = {
  dedication: SongDedication;
  isAuthor: boolean;
  onDismiss: () => void;
  onSave: (text: string) => void;
  onRemove: () => void;
};

export default function DedicationCard({
  dedication,
  isAuthor,
  onDismiss: _onDismiss,
  onSave,
  onRemove,
}: DedicationCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(dedication.text);
  const dismissRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    dismissRef.current?.focus();
  }, []);

  const handleSave = useCallback(() => {
    const text = draft.trim();
    if (!text) {
      onRemove();
      setEditing(false);
      return;
    }
    onSave(text);
    setEditing(false);
  }, [draft, onSave, onRemove]);

  return (
    <div className="personal-note-card" role="status" aria-live="polite" aria-label="Personal note">
      <div className="personal-note-label">JUST FOR YOU</div>
      <div className="personal-note-header">
        <h3 className="personal-note-heading">A little note</h3>
      </div>
      <div className="personal-note-divider" />
      {editing ? (
        <div className="personal-note-edit">
          <textarea
            className="personal-note-textarea"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSave();
              }
              if (e.key === 'Escape') {
                setDraft(dedication.text);
                setEditing(false);
              }
            }}
            placeholder="This song reminds me of you…"
            maxLength={200}
            rows={3}
            aria-label="Note"
          />
          <span className="personal-note-counter">{draft.length} / 200</span>
          <div className="personal-note-actions">
            <button type="button" className="personal-note-btn" onClick={() => { setDraft(dedication.text); setEditing(false); }} aria-label="Cancel">
              <X size={14} aria-hidden="true" />
            </button>
            <button type="button" className="personal-note-btn primary" onClick={handleSave} aria-label="Save note">
              <Check size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="personal-note-greeting">Dear you,</p>
          <p className="personal-note-content">{dedication.text}</p>
          <div className="personal-note-footer">
            <p className="personal-note-signature">— {dedication.authorName}</p>
            <div className="personal-note-controls">
              {isAuthor && (
                <button
                  type="button"
                  className="personal-note-iconbtn"
                  onClick={() => { setDraft(dedication.text); setEditing(true); }}
                  title="Edit note"
                  aria-label="Edit note"
                >
                  <Pencil size={14} aria-hidden="true" />
                </button>
              )}
              {isAuthor && (
                <button
                  type="button"
                  className="personal-note-iconbtn"
                  onClick={onRemove}
                  title="Delete note"
                  aria-label="Delete note"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
