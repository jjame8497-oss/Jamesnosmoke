import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Coffee, Lock, LogOut, Mail, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { user, isAdmin, loading, signIn, signOut } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user && isAdmin) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setSubmitting(true);
    const result = await signIn(email, password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 grid grid-cols-1 lg:grid-cols-2">
      {/* Left Visual Column */}
      <div className="hidden lg:block relative bg-neutral-900 overflow-hidden">
        <img
          src="/src/assets/images/login_coffee_bar_1796197204993.jpg"
          alt="Barista pulling an espresso shot at the coffee shop counter"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 text-white">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-8 h-8 rounded-lg bg-amber-700 flex items-center justify-center">
              <Coffee className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-lg tracking-tight">Coffee Shop Orders</span>
          </div>
          <p className="text-sm text-neutral-200 max-w-md leading-relaxed">
            Daily counter operations, menu pricing, customer profiles, and sales reporting in one
            calm workspace.
          </p>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-amber-800 text-white flex items-center justify-center">
              <Coffee className="w-4 h-4" />
            </div>
            <span className="font-bold text-base text-neutral-900">Coffee Shop Orders</span>
          </div>

          {!loading && user && !isAdmin ? (
            <div className="border border-red-200 bg-red-50 rounded-xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <h1 className="text-base font-bold text-neutral-900">
                    Access Denied — Admin account required
                  </h1>
                  <p className="text-sm text-neutral-700 mt-1">
                    You are signed in as <span className="font-medium">{user.email}</span>, which
                    is not listed in <code className="font-mono text-xs">public.admins</code>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <>
              <div className="mb-7">
                <h1 className="text-2xl font-bold text-neutral-900 tracking-tight">
                  Staff Sign In
                </h1>
                <p className="text-sm text-neutral-600 mt-1.5">
                  Sign in with your authorized admin account to manage orders and daily sales.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                >
                  {error}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-medium text-neutral-800 mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@coffeeshop.com"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-neutral-800 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || loading}
                  className="w-full mt-2 px-4 py-2.5 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>

              <p className="mt-6 text-xs text-neutral-500">
                Admin accounts are provisioned in Supabase Authentication and registered in the{' '}
                <code className="font-mono">admins</code> table.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
