import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from '../components/ThemeToggle';

const BROKER_OPTIONS = [
  { value: 'groww', label: 'Groww' },
  { value: 'zerodha', label: 'Zerodha (Kite)' },
  { value: 'upstox', label: 'Upstox' },
  { value: 'angelone', label: 'Angel One' },
  { value: 'dhan', label: 'Dhan' },
];

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [defaultBroker, setDefaultBroker] = useState('groww');
  const [brokerMenuOpen, setBrokerMenuOpen] = useState(false);
  const brokerMenuRef = useRef(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!brokerMenuOpen) return;
    function handleOutsideClick(e) {
      if (brokerMenuRef.current && !brokerMenuRef.current.contains(e.target)) {
        setBrokerMenuOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setBrokerMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [brokerMenuOpen]);

  const selectedBrokerLabel =
    BROKER_OPTIONS.find((opt) => opt.value === defaultBroker)?.label || 'Groww';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }

    setSubmitting(true);
    try {
      await register({ name, email, password, defaultBroker });
      navigate('/');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 dark:bg-gray-950 px-4 py-12 text-slate-900 dark:text-gray-100 sm:px-6 lg:px-8 transition-colors">
      <ThemeToggle showLabel className="absolute top-4 right-4" />
      <div className="w-full max-w-md space-y-8 rounded-2xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-8 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500 shadow-lg shadow-emerald-500/20">
            <span className="text-lg font-bold text-white">TP</span>
          </div>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Create an account</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">Start journaling your F&O trades accurately</p>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-gray-400">
              Full Name (optional)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="Ankit"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-gray-400">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="trader@domain.com"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-gray-400">
              Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="••••••••"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-gray-400">
              Default Broker
            </label>
            <div ref={brokerMenuRef} className="relative mt-1">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={brokerMenuOpen}
                onClick={() => setBrokerMenuOpen((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-lg border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-gray-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 transition"
              >
                <span>{selectedBrokerLabel}</span>
                <svg
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${brokerMenuOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {brokerMenuOpen && (
                <ul
                  role="listbox"
                  aria-label="Default Broker"
                  className="absolute left-0 right-0 top-full mt-1 z-20 rounded-lg border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-950 py-1 shadow-xl"
                >
                  {BROKER_OPTIONS.map((opt) => (
                    <li key={opt.value}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={defaultBroker === opt.value}
                        onClick={() => {
                          setDefaultBroker(opt.value);
                          setBrokerMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition ${
                          defaultBroker === opt.value
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-gray-900'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {defaultBroker === opt.value && <span className="text-xs">✓</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 dark:bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-emerald-500 dark:hover:bg-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:opacity-50"
          >
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <div className="text-center text-xs text-slate-500 dark:text-gray-500">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 dark:hover:text-emerald-300">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
