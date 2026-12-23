import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, AlertTriangle, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { DoodleArrow, TapeStrip } from '../components/Stickers.jsx';

export function LoginPage() {
  const { login, configStatus, getApiErrorMessage } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const dbMissing = configStatus && !configStatus.mongodbConfigured;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const loggedIn = await login(email.trim(), password);
      toast.success(`Welcome back, ${loggedIn.nickname}!`);
      if (loggedIn.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Login failed. Double-check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#111111] bg-grain px-4 py-6 text-[#F5F5F0] sm:py-10">
      <div className="pointer-events-none fixed inset-0 bg-grid-paper opacity-60" aria-hidden="true" />

      {/* Decorative floating stickers */}
      <motion.div
        initial={{ opacity: 0, rotate: -10, y: -12 }}
        animate={{ opacity: 1, rotate: -7, y: 0 }}
        transition={{ duration: 0.45 }}
        className="pointer-events-none fixed left-6 top-8 hidden select-none border-2 border-black bg-[#FF4081] px-4 py-1.5 font-display text-sm tracking-widest text-white brutal-shadow md:block"
      >
        7/7 LEGENDS ONLY
      </motion.div>

      <motion.div
        initial={{ opacity: 0, rotate: 9, y: -10 }}
        animate={{ opacity: 1, rotate: 6, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="pointer-events-none fixed right-8 top-12 hidden select-none border-2 border-black bg-[#A855F7] px-4 py-1.5 font-marker text-sm text-white brutal-shadow md:block"
      >
        No Context. Just Vibes.
      </motion.div>

      <motion.div
        initial={{ opacity: 0, rotate: -4, y: 12 }}
        animate={{ opacity: 1, rotate: -4, y: 0 }}
        transition={{ duration: 0.5, delay: 0.15 }}
        className="pointer-events-none fixed bottom-10 left-10 hidden select-none border-2 border-black bg-[#FF8A00] px-4 py-1.5 font-display text-sm tracking-wider text-[#111111] brutal-shadow lg:block"
      >
        SCHOOL KHATAM, BAKCHODI NAHI
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Top brand mark */}
        <div className="mb-5 text-center sm:mb-6">
          <div className="inline-flex items-center gap-2 border-2 border-black bg-[#CCFF00] px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#111111] brutal-shadow">
            <Lock className="h-3.5 w-3.5" />
            Invite-Only HQ
          </div>
          <h1 className="mt-3 font-display text-5xl leading-none tracking-wider text-[#F5F5F0] glitch-text sm:mt-4 sm:text-6xl">
            JANSEVASAMITI
          </h1>
          <p className="mt-2 text-balance font-marker text-base text-[#CCFF00] sm:text-lg">
            Restricted Area: Only Certified Legends Allowed.
          </p>
          <p className="mt-1 text-sm text-[#F5F5F0]/70">
            Random logon ki entry strictly prohibited.
          </p>
        </div>

        {/* Main login card */}
        <div className="relative border-2 border-[#F5F5F0] bg-[#181818] p-5 brutal-shadow-lime sm:p-8">
          <TapeStrip color="#FF4081" className="absolute -top-3 left-6 -rotate-3" />
          <TapeStrip color="#CCFF00" className="absolute -top-3 right-6 rotate-3" />
          <DoodleArrow
            color="#FF8A00"
            className="absolute -left-24 top-16 hidden h-10 w-20 -rotate-12 lg:block"
          />

          {dbMissing && (
            <div
              role="status"
              className="mb-5 border-2 border-[#FF8A00] bg-[#FF8A00]/15 p-3.5 text-left text-xs text-[#F5F5F0]"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8A00]" />
                <div>
                  <p className="font-bold text-[#FF8A00]">Backend Configuration Required</p>
                  <p className="mt-1 leading-relaxed text-[#F5F5F0]/85">
                    MongoDB is not connected yet. Set <code className="text-[#CCFF00]">MONGODB_URI</code>,{' '}
                    <code className="text-[#CCFF00]">JWT_SECRET</code>,{' '}
                    <code className="text-[#CCFF00]">JWT_REFRESH_SECRET</code>,{' '}
                    <code className="text-[#CCFF00]">CLOUDINARY_*</code>, and{' '}
                    <code className="text-[#CCFF00]">SUPER_ADMIN_PASSWORD</code> in your server environment, then run{' '}
                    <code className="text-[#CCFF00]">npm run init-admin</code>.
                  </p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#F5F5F0]/90">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full border-2 border-[#F5F5F0]/30 bg-[#111111] px-4 py-3 text-sm text-[#F5F5F0] placeholder:text-[#F5F5F0]/35 transition-colors focus:border-[#CCFF00] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#F5F5F0]/90">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your secret password"
                  className="w-full border-2 border-[#F5F5F0]/30 bg-[#111111] px-4 py-3 pr-12 text-sm text-[#F5F5F0] placeholder:text-[#F5F5F0]/35 transition-colors focus:border-[#CCFF00] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#F5F5F0]/60 hover:text-[#CCFF00]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="border-2 border-[#FF4081] bg-[#FF4081]/15 px-3.5 py-2.5 text-xs font-semibold text-[#FF99BA]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="group flex w-full items-center justify-center gap-2 border-2 border-black bg-[#CCFF00] px-6 py-3.5 font-display text-xl tracking-wider text-[#111111] brutal-shadow transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#d7ff33] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{submitting ? 'VERIFYING...' : 'Enter The Chaos'}</span>
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </button>
          </form>

          <p className="mt-5 text-center font-marker text-xs text-[#F5F5F0]/55">
            What happens here, stays here. No public sign-ups.
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-[#F5F5F0]/45">
          Official Headquarters of Chaos · 7 Idiots. Unlimited Memories.
        </p>
      </motion.div>
    </div>
  );
}
