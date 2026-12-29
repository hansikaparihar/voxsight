import { useEffect, useRef } from 'react';
import { LogOut, X } from 'lucide-react';
import { PipMascot } from './PipMascot';

interface LogoutConfirmModalProps {
  open: boolean;
  pipAnimations?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function LogoutConfirmModal({
  open,
  pipAnimations = true,
  onConfirm,
  onCancel,
}: LogoutConfirmModalProps) {
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (!open) return;
    titleRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, open]);

  if (!open) return null;

  return (
    <div
      className="vx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#17161C]/48 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="vx-modal-enter vx-surface w-full max-w-md rounded-[28px] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <PipMascot state="idle" size="xs" animate={pipAnimations} />
            <h2
              ref={titleRef}
              tabIndex={-1}
              id="logout-confirm-title"
              className="text-xl font-bold text-[#17161C] focus:outline-none"
            >
              Confirm log out
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel log out"
            className="vx-btn-press w-10 h-10 rounded-full flex items-center justify-center bg-[#F3EFF6] vx-text-secondary hover:bg-[#EEE9F2] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm sm:text-base vx-text-secondary leading-relaxed">
          Are you sure you want to log out? Turning off your session will also stop the camera and
          microphone. Say <strong className="text-[#17161C]">“confirm log out”</strong> to
          continue, or <strong className="text-[#17161C]">“cancel log out”</strong> to stay.
        </p>

        <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t vx-divider">
          <button
            type="button"
            onClick={onCancel}
            className="vx-btn-press min-h-[44px] px-5 rounded-full bg-[#F3EFF6] text-sm font-semibold text-[#17161C] hover:bg-[#EEE9F2] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="vx-btn-press inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[#8F2D32] text-white text-sm font-semibold hover:bg-[#7A2328] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
