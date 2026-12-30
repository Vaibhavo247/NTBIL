import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { ScreenId } from '../../types/onboarding';

export interface SendBackStageOption {
  step: ScreenId;
  label: string;
}

interface SendBackModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  confirmLabel: string;
  stageOptions?: SendBackStageOption[];
  defaultStage?: ScreenId;
  initialReason?: string;
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (payload: { reason: string; targetStep?: ScreenId }) => Promise<void> | void;
}

export const SendBackModal: React.FC<SendBackModalProps> = ({
  open,
  title,
  subtitle,
  confirmLabel,
  stageOptions,
  defaultStage,
  initialReason = '',
  submitting = false,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState(initialReason);
  const [selectedStage, setSelectedStage] = useState<ScreenId | undefined>(
    defaultStage || stageOptions?.[0]?.step
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason(initialReason);
      setSelectedStage(defaultStage || stageOptions?.[0]?.step);
      setError('');
    }
  }, [open, initialReason, defaultStage, stageOptions]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reason.trim();
    if (!clean) {
      setError('Please enter a reason before moving the case back.');
      return;
    }
    setError('');
    await onConfirm({ reason: clean, targetStep: selectedStage });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl border border-[#DEE7F6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#EEF2F8] flex items-center justify-between gap-2 bg-[#FFFBEB]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <RotateCcw className="w-3.5 h-3.5" />
            </span>
            <h3 className="text-sm font-extrabold text-[#0F172A] truncate">{title}</h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-amber-100/70 flex items-center justify-center cursor-pointer min-h-0"
          >
            <X className="w-4 h-4 text-slate-600" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <p className="text-xs text-[#475569] leading-relaxed">{subtitle}</p>

          {stageOptions && stageOptions.length > 0 && (
            <div>
              <label htmlFor="send-back-stage" className="block apk-eyebrow mb-1.5">
                Return to Stage
              </label>
              <select
                id="send-back-stage"
                disabled={submitting}
                value={selectedStage || ''}
                onChange={(e) => setSelectedStage(e.target.value as ScreenId)}
                className="apk-field bg-white"
              >
                {stageOptions.map((opt) => (
                  <option key={opt.step} value={opt.step}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="send-back-reason" className="block apk-eyebrow mb-1.5">
              Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              id="send-back-reason"
              rows={3}
              disabled={submitting}
              value={reason}
              onChange={(e) => {
                setError('');
                setReason(e.target.value);
              }}
              placeholder="Explain what needs to be corrected or updated..."
              className="apk-field bg-white py-2.5 resize-none"
            />
          </div>

          {error && (
            <p className="text-[11.5px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-11 py-2.5 px-3 rounded-xl border border-[#D9E2F1] bg-white hover:bg-slate-50 text-xs font-bold text-[#334155] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Moving Back...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
