"use client";
import { useEffect, useRef } from "react";

// A native modal dialog: the browser moves focus in, traps it, closes on Escape and gives focus back on close.
export default function Dialog({ label, onClose, className = "", children }: { label: string; onClose: () => void; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!, back = document.activeElement as HTMLElement | null;
    d.showModal();
    return () => { if (d.open) d.close(); back?.focus?.(); };
  }, []);
  return (
    <dialog ref={ref} aria-label={label} className={className} onClose={onClose}
      onClick={e => { if (e.target === ref.current) onClose(); }}>          {/* a click on the backdrop */}
      <div className="dialog-body">
        <button className="close" aria-label="Close" onClick={onClose}>×</button>
        {children}
      </div>
    </dialog>
  );
}
