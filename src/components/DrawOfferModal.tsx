import React from 'react';
import { Handshake } from 'lucide-react';

interface DrawOfferModalProps {
  mode: 'incoming' | 'confirm-self';
  senderLabel: string;
  onAccept: () => void;
  onDecline: () => void;
}

export const DrawOfferModal: React.FC<DrawOfferModalProps> = ({
  mode,
  senderLabel,
  onAccept,
  onDecline,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/58 px-4 modal-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label="Draw offer"
    >
      <div className="w-full max-w-[330px] rounded-2xl bg-[#261812] border border-[#d99b38] p-5 text-center shadow-[0_22px_54px_rgba(0,0,0,0.62)] flex flex-col items-center gap-3 modal-card-in">
        <div className="w-11 h-11 rounded-full bg-[#d99b38]/20 border border-[#d99b38]/60 text-[#d99b38] flex items-center justify-center">
          <Handshake className="w-5 h-5" />
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="font-f4t text-base font-bold text-[#f8efe2]">
            {mode === 'incoming' ? 'Draw Offer' : 'Call Match a Draw?'}
          </h3>
          <p className="font-f4t text-xs text-[#ccb59c] leading-relaxed">
            {mode === 'incoming'
              ? `${senderLabel} offered to end this match in a draw.`
              : 'End the current game cleanly as a mutual draw?'}
          </p>
        </div>
        <div className="w-full flex gap-2 pt-1">
          <button
            type="button"
            onClick={onAccept}
            className="font-f4t flex-1 min-h-[40px] px-3 rounded-xl bg-[#d99b38] text-[#1b1109] font-bold text-xs sm:text-sm hover:brightness-105 transition cursor-pointer"
          >
            {mode === 'incoming' ? 'Accept Draw' : 'End as Draw'}
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="font-f4t flex-1 min-h-[40px] px-3 rounded-xl bg-[#322018] border border-[#6e4c34] text-[#f8efe2] font-semibold text-xs sm:text-sm hover:bg-[#3f281f] transition cursor-pointer"
          >
            {mode === 'incoming' ? 'Decline' : 'Keep Playing'}
          </button>
        </div>
      </div>
    </div>
  );
};
