import { motion } from 'motion/react';
import { MessageCircle } from 'lucide-react';

interface SupportFollowupModalProps {
  isDarkMode: boolean;
  onAnswer: (response: 'yes' | 'no') => void;
}

export function SupportFollowupModal({ isDarkMode, onAnswer }: SupportFollowupModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute inset-0 bg-black/45 backdrop-blur-sm"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', duration: 0.45, bounce: 0.2 }}
        className={`relative w-full max-w-sm rounded-3xl border p-5 shadow-xl ${
          isDarkMode
            ? 'border-[#ffb757]/20 bg-[#2a2218]'
            : 'border-[#ffb757]/20 bg-white'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className={`${isDarkMode ? 'bg-[#ffb757]/16' : 'bg-[#ffb757]/12'} rounded-2xl p-3`}>
            <MessageCircle className="h-5 w-5 text-[#ffb757]" />
          </div>

          <div className="flex-1">
            <p className={`text-sm font-semibold ${isDarkMode ? 'text-[#ece5de]' : 'text-[#8d654c]'}`}>
              Quick question
            </p>
            <h2 className={`mt-1 text-base font-semibold leading-snug ${isDarkMode ? 'text-[#ece5de]' : 'text-[#8d654c]'}`}>
              Have you reached out to a psychologist or counselor after using the app?
            </h2>
            <p className={`mt-2 text-sm leading-relaxed ${isDarkMode ? 'text-[#ece5de]/70' : 'text-[#8d654c]/70'}`}>
              Your answer helps us understand whether the app encourages people to seek support.
            </p>
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            onClick={() => onAnswer('yes')}
            className="flex-1 rounded-2xl bg-[#ffb757] px-4 py-3 text-sm font-semibold text-white active:scale-[0.98]"
          >
            Yes
          </button>
          <button
            onClick={() => onAnswer('no')}
            className={`flex-1 rounded-2xl border px-4 py-3 text-sm font-semibold active:scale-[0.98] ${
              isDarkMode
                ? 'border-[#ece5de]/15 bg-[#ece5de]/5 text-[#ece5de]'
                : 'border-[#8d654c]/15 bg-[#f8f4ef] text-[#8d654c]'
            }`}
          >
            No
          </button>
        </div>

        <p className={`mt-3 text-xs leading-relaxed ${isDarkMode ? 'text-[#ece5de]/50' : 'text-[#8d654c]/55'}`}>
          Your response will be recorded to help us understand student wellbeing and improve support resources. This is stored separately from your other check-in data.
        </p>
      </motion.div>
    </div>
  );
}
