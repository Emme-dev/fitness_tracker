import { useEffect, useRef } from 'react';

/** Native <dialog> wrapper: Escape, backdrop click and the × button all call onClose. */
export default function Modal({ open, onClose, kicker, title, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby={title ? 'dialog-title' : undefined}
    >
      {open && (
        <div className="dialog-form">
          <div className="dialog-header">
            <div>
              {kicker && <p className="panel-kicker">{kicker}</p>}
              <h2 id="dialog-title">{title}</h2>
            </div>
            <button type="button" className="dialog-close" onClick={onClose} aria-label="Close">×</button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
