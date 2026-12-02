import { Coffee, KeyRound, Terminal } from 'lucide-react';

export function SupabaseNotConfigured() {
  return (
    <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white border border-neutral-200 rounded-xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 shrink-0">
            <Coffee className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-neutral-900">Supabase is not configured</h1>
            <p className="text-sm text-neutral-600">
              Connect your Supabase project to launch Coffee Shop Orders.
            </p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-neutral-700 leading-relaxed">
          <p>
            This application requires two public client environment variables in your{' '}
            <code className="font-mono text-xs bg-neutral-100 border border-neutral-200 px-1.5 py-0.5 rounded">
              .env
            </code>{' '}
            file at the project root:
          </p>

          <div className="bg-neutral-900 text-neutral-100 rounded-lg p-4 font-mono text-xs overflow-x-auto">
            <div>VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co</div>
            <div>VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY</div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="border border-neutral-200 rounded-lg p-4 bg-neutral-50">
              <div className="flex items-center gap-2 font-semibold text-neutral-900 mb-1.5">
                <KeyRound className="w-4 h-4 text-amber-700" />
                <span>1. Find your keys</span>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Open your Supabase Dashboard, go to <strong>Project Settings → API</strong>, and
                copy the <strong>Project URL</strong> and the <strong>anon public</strong> key.
              </p>
            </div>

            <div className="border border-neutral-200 rounded-lg p-4 bg-neutral-50">
              <div className="flex items-center gap-2 font-semibold text-neutral-900 mb-1.5">
                <Terminal className="w-4 h-4 text-amber-700" />
                <span>2. Run migration &amp; restart</span>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Run{' '}
                <code className="font-mono text-[11px] bg-white border border-neutral-200 px-1 rounded">
                  supabase/migrations/001_init.sql
                </code>{' '}
                in the SQL Editor, save <code className="font-mono text-[11px]">.env</code>, and
                restart <code className="font-mono text-[11px]">npm run dev</code>.
              </p>
            </div>
          </div>

          <p className="text-xs text-neutral-500 pt-2">
            See <code className="font-mono">SETUP.md</code> in the repository for the complete
            step-by-step workshop guide. Never put your Supabase{' '}
            <code className="font-mono">service_role</code> key in <code className="font-mono">.env</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
