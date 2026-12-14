/**
 * SanctuaryAuthModal — Serene Supabase Email / Magic-Link Sign-In Modal
 *
 * Powers optional cross-device music & bookmark cloud sync for devotees,
 * and RBAC-verified login for Admin/Editor Music CMS (`/admin/music`).
 * Guests remain 100% functional on local storage without signing in.
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, KeyRound, LogOut, Mail, ShieldCheck, X } from 'lucide-react';
import { IOSSpinner } from './IOSActivityIndicator';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';

export interface SanctuaryAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthChanged?: (user: { id: string; email: string } | null) => void;
  subtitle?: string;
}

export const SanctuaryAuthModal: React.FC<SanctuaryAuthModalProps> = ({
  isOpen,
  onClose,
  onAuthChanged,
  subtitle,
}) => {
  const [mode, setMode] = useState<'magic' | 'password'>('magic');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentUser, setCurrentUser] = useState<{ id: string; email: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { containerRef, setItemRef, pillStyle } = useSlidingIndicator<string>(mode, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    import('../../services/supabaseClient')
      .then(({ supabase }) => supabase.auth.getUser())
      .then(({ data }) => {
        if (!active) return;
        if (data?.user) {
          setCurrentUser({ id: data.user.id, email: data.user.email || '' });
        } else {
          setCurrentUser(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('कृपया वैध ईमेल पता दर्ज करें।');
      return;
    }

    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { supabase } = await import('../../services/supabaseClient');
      if (mode === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { emailRedirectTo: window.location.href },
        });
        if (error) throw error;
        setStatusMsg('आपके ईमेल पर साइन-इन लिंक भेज दिया गया है। लिंक खोलकर लॉगिन पूरा करें।');
      } else {
        if (!password || password.length < 6) {
          setErrorMsg('कृपया कम से कम 6 अक्षरों का पासवर्ड दर्ज करें।');
          return;
        }
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        if (data?.user) {
          const usr = { id: data.user.id, email: data.user.email || cleanEmail };
          setCurrentUser(usr);
          onAuthChanged?.(usr);
          setStatusMsg('सफलतापूर्वक साइन-इन हो गया। आपकी प्राथमिकताएँ क्लाउड से सिंक होंगी।');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'साइन-इन विफल रहा। कृपया पुनः प्रयास करें।');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const { supabase } = await import('../../services/supabaseClient');
      await supabase.auth.signOut();
      setCurrentUser(null);
      onAuthChanged?.(null);
      setStatusMsg('साइन-आउट पूर्ण हुआ।');
    } catch {
      setErrorMsg('साइन-आउट करते समय त्रुटि हुई।');
    } finally {
      setIsBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1050] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="साधक खाता एवं क्लाउड सिंक"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[26px] bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/15 dark:border-[#3A3024] p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-[#FACC15]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Supabase Cloud Sync</span>
            </div>
            <h2 className="font-serif font-bold text-lg text-[#1C140D] dark:text-[#F5EFE6]">
              साधक खाता साइन-इन
            </h2>
            <p className="text-xs font-laila text-neutral-600 dark:text-[#B8AE9F]">
              {subtitle || 'सभी उपकरणों पर बुकमार्क, संगीत प्राथमिकताएँ एवं प्लेलिस्ट सुरक्षित सिंक करने हेतु।'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बन्द करें"
            className="w-8 h-8 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] flex items-center justify-center text-neutral-600 dark:text-[#C4B9A8] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {currentUser ? (
          <div className="rounded-[18px] bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024] p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center font-bold text-sm">
                <Check className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-neutral-500 dark:text-[#B8AE9F]">सक्रिय खाता</p>
                <p className="text-sm font-semibold text-[#1C140D] dark:text-[#F5EFE6] truncate">
                  {currentUser.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isBusy}
              aria-busy={isBusy}
              onClick={handleSignOut}
              className="w-full h-10 rounded-full bg-[#1C140D] text-[#FEF08A] text-xs font-serif font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isBusy ? <IOSSpinner size="xs" theme="amber" /> : <LogOut className="w-3.5 h-3.5" />}
              <span>साइन-आउट करें</span>
            </button>
          </div>
        ) : (
          <>
            <div
              ref={containerRef}
              role="tablist"
              aria-label="लॉगिन माध्यम"
              className="relative flex p-1 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024]"
            >
              {pillStyle.ready && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${pillStyle.width}px`,
                    transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                  }}
                />
              )}
              <button
                ref={setItemRef('magic')}
                type="button"
                role="tab"
                aria-selected={mode === 'magic'}
                onClick={() => setMode('magic')}
                className={`relative z-10 flex-1 py-1.5 rounded-full text-xs font-serif font-semibold cursor-pointer ${
                  mode === 'magic' ? 'text-[#422006] font-bold vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#B8AE9F]'
                }`}
              >
                मैजिक लिंक (ईमेल)
              </button>
              <button
                ref={setItemRef('password')}
                type="button"
                role="tab"
                aria-selected={mode === 'password'}
                onClick={() => setMode('password')}
                className={`relative z-10 flex-1 py-1.5 rounded-full text-xs font-serif font-semibold cursor-pointer ${
                  mode === 'password' ? 'text-[#422006] font-bold vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#B8AE9F]'
                }`}
              >
                पासवर्ड लॉगिन
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-serif font-semibold text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  <span>ईमेल पता</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="connect@vrindopnishad.in"
                  className="w-full h-10 px-3.5 rounded-full bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 dark:border-[#3A3024] text-sm text-[#1C140D] dark:text-[#F5EFE6] outline-none focus:border-amber-600"
                />
              </div>

              {mode === 'password' && (
                <div className="space-y-1">
                  <label className="text-xs font-serif font-semibold text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>पासवर्ड</span>
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 dark:border-[#3A3024] text-sm text-[#1C140D] dark:text-[#F5EFE6] outline-none focus:border-amber-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                aria-busy={isBusy}
                className="w-full h-10 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
              >
                {isBusy && <IOSSpinner size="xs" theme="current" />}
                <span>{mode === 'magic' ? 'साइन-इन लिंक भेजें' : 'साइन-इन करें'}</span>
              </button>
            </form>
          </>
        )}

        {statusMsg && (
          <p role="status" className="text-xs font-laila text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 rounded-[12px] px-3 py-2">
            {statusMsg}
          </p>
        )}
        {errorMsg && (
          <p role="alert" className="text-xs font-laila text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-[12px] px-3 py-2">
            {errorMsg}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};
