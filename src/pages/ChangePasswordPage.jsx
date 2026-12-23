import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';

export function ChangePasswordPage() {
  const { user, changePassword, logout, getApiErrorMessage } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 10) {
      setError('New password must be at least 10 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast.success('Password locked in! Welcome to the HQ.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#111111] bg-grain p-4 text-[#F5F5F0]">
      <div className="w-full max-w-md border-2 border-[#CCFF00] bg-[#181818] p-7 brutal-shadow-pink">
        <div className="flex items-center gap-2 text-[#CCFF00]">
          <ShieldAlert className="h-6 w-6" />
          <h1 className="font-display text-3xl tracking-wide">CHANGE PASSWORD</h1>
        </div>
        <p className="mt-2 text-sm text-[#F5F5F0]/80">
          Hey <span className="font-bold text-[#CCFF00]">{user?.nickname}</span>, you must set a fresh personal password before entering JANSEVASAMITI.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="cp-current" className="mb-1 block text-xs font-bold uppercase tracking-wider">
              Current Password
            </label>
            <input
              id="cp-current"
              type={show ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full border-2 border-white/25 bg-[#111111] px-3.5 py-2.5 text-sm focus:border-[#CCFF00] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cp-new" className="mb-1 block text-xs font-bold uppercase tracking-wider">
              New Password (min 10 chars)
            </label>
            <div className="relative">
              <input
                id="cp-new"
                type={show ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full border-2 border-white/25 bg-[#111111] px-3.5 py-2.5 pr-11 text-sm focus:border-[#CCFF00] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Toggle password visibility"
                onClick={() => setShow((v) => !v)}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-white/60 hover:text-[#CCFF00]"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="cp-confirm" className="mb-1 block text-xs font-bold uppercase tracking-wider">
              Confirm New Password
            </label>
            <input
              id="cp-confirm"
              type={show ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full border-2 border-white/25 bg-[#111111] px-3.5 py-2.5 text-sm focus:border-[#CCFF00] focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="border-2 border-[#FF4081] bg-[#FF4081]/15 p-2.5 text-xs font-semibold text-[#FF99BA]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full border-2 border-black bg-[#CCFF00] py-3 font-display text-xl tracking-wide text-[#111111] brutal-shadow hover:bg-[#d7ff33] disabled:opacity-60"
          >
            {submitting ? 'SAVING...' : 'Update & Enter HQ'}
          </button>

          <button
            type="button"
            onClick={logout}
            className="w-full py-2 text-xs text-[#F5F5F0]/60 underline hover:text-[#FF4081]"
          >
            Sign out instead
          </button>
        </form>
      </div>
    </div>
  );
}
