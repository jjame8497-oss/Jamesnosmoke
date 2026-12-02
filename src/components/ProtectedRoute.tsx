import { Navigate, Outlet } from 'react-router-dom';
import { LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute() {
  const { user, isAdmin, loading, adminCheckError, signOut, recheckAdmin } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-sm text-neutral-600">
          <div className="w-6 h-6 border-2 border-neutral-300 border-t-amber-700 rounded-full animate-spin" />
          <span>Verifying staff session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-neutral-200 rounded-xl p-8">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center text-red-700 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-neutral-900">
                Access Denied — Admin account required
              </h1>
              <p className="text-sm text-neutral-600 mt-1">
                Signed in as <span className="font-medium text-neutral-900">{user.email}</span>, but
                this account is not registered in the <code className="font-mono text-xs">admins</code> table.
              </p>
            </div>
          </div>

          {adminCheckError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              Database check error: {adminCheckError}
            </div>
          )}

          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 text-xs text-neutral-700 space-y-2 mb-6">
            <p className="font-semibold text-neutral-900">How to grant admin access:</p>
            <p>
              Run this statement in your Supabase <strong>SQL Editor</strong> to authorize this
              account:
            </p>
            <pre className="bg-neutral-900 text-neutral-100 rounded p-3 overflow-x-auto font-mono text-[11px]">
{`INSERT INTO public.admins (user_id, email)
VALUES ('${user.id}', '${user.email ?? 'admin@example.com'}')
ON CONFLICT (user_id) DO NOTHING;`}
            </pre>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => void recheckAdmin()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recheck Access</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
