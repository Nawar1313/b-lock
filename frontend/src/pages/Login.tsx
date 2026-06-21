import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, Sparkles, ShieldCheck, Zap } from 'lucide-react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/auth';
import { Brand } from '@/components/Brand';
import { Spinner } from '@/components/ui/Spinner';
import { apiError } from '@/api/errors';
import type { AuthResponse } from '@/types';

const isDev = import.meta.env.DEV;

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setSession = useAuthStore((s) => s.setSession);
  const nav = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      const res = await api.post<AuthResponse>('/auth/login', { username, password });
      setSession(res.data);
      nav('/', { replace: true });
    } catch (e) {
      setErr(apiError(e, 'فشل تسجيل الدخول'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* The chalkboard hero — lg+ screens only */}
      <div
        className="hidden lg:flex flex-col justify-between p-10"
        style={{ background: 'var(--pine)', color: 'var(--cream)' }}
      >
        <div style={{ animation: 'riseIn 0.3s ease-out both' }}>
          <Brand size={40} onDark />
        </div>

        <div className="flex flex-col gap-5 max-w-[430px]" style={{ animation: 'riseIn 0.35s 0.05s ease-out both' }}>
          <h1 className="font-extrabold text-[36px] leading-[1.35]" style={{ color: 'var(--cream)' }}>
            دفتر دكّانك،<br />
            <span style={{ color: 'var(--brand)' }}>بدقة الصندوق</span>
          </h1>
          <p className="text-[14px] leading-relaxed" style={{ color: 'var(--cream-dim)' }}>
            مخزون لحظي، فواتير سريعة، تقارير دقيقة، ومساعد ذكي يعمل محلياً — كل ما يحتاجه دكّانك في مكان واحد، بدون إنترنت.
          </p>

          <div className="flex flex-col gap-3 mt-2">
            {[
              { icon: Zap, text: 'تحديث لحظي للمبيعات والمخزون عبر كل الشاشات' },
              { icon: Sparkles, text: 'مساعد ذكي محلي يقترح عروضاً ويقرأ تقاريرك' },
              { icon: ShieldCheck, text: 'بياناتك تبقى عندك — قاعدة بيانات محلية بالكامل' },
            ].map((f) => (
              <div key={f.text} className="flex items-center gap-3 text-[13px]">
                <div
                  className="w-9 h-9 grid place-items-center shrink-0"
                  style={{
                    background: 'var(--brand)',
                    color: 'var(--pine)',
                    clipPath: 'polygon(9px 0, 100% 0, 100% 100%, 0 100%, 0 9px)',
                  }}
                >
                  <f.icon size={15} strokeWidth={2.2} />
                </div>
                <span style={{ color: 'var(--cream-dim)' }}>{f.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="font-mono text-[11px]" style={{ color: 'var(--cream-fade)', letterSpacing: '0.2em', animation: 'riseIn 0.35s 0.1s ease-out both' }}>
          BLOCK · DUKKAN OS · V1
        </div>
      </div>

      {/* The form — on sand */}
      <div className="flex items-center justify-center p-6">
        <form
          onSubmit={submit}
          className="relative w-full max-w-[400px] flex flex-col gap-4 rounded-xl overflow-hidden"
          style={{
            background: 'var(--card)',
            border: '1px solid var(--border-strong)',
            boxShadow: '0 4px 18px rgba(32, 38, 28, 0.08)',
            animation: 'riseIn 0.3s 0.05s ease-out both',
          }}
        >
          {/* the saffron awning crown */}
          <div className="tape-strip !rounded-none" aria-hidden />

          <div className="p-7 pt-5 flex flex-col gap-4">
            <div className="lg:hidden">
              <Brand size={34} />
            </div>

            <div className="flex flex-col gap-1 mb-1">
              <h2 className="text-[21px] font-bold">تسجيل الدخول</h2>
              <p className="text-[12px] text-[var(--text3)]">أدخل بيانات حسابك لفتح الدكّان</p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11.5px] font-semibold text-[var(--text2)]">اسم المستخدم</span>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
                placeholder="admin"
                autoComplete="username"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[11.5px] font-semibold text-[var(--text2)]">كلمة المرور</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </label>

            {err && (
              <div
                className="text-[12.5px] rounded-lg px-3 py-2.5"
                style={{
                  color: 'var(--red)',
                  background: 'var(--cash-red-dim)',
                  border: '1px solid rgba(197, 70, 50, 0.30)',
                  animation: 'slideInDown 0.15s ease-out',
                }}
                role="alert"
              >
                {err}
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary disabled:opacity-50 mt-1">
              {busy ? <Spinner size={16} /> : <LogIn size={16} />}
              {busy ? 'جارٍ الدخول...' : 'افتح الدكّان'}
            </button>

            {/* Dev-only convenience — stripped from production builds. */}
            {isDev && (
              <button
                type="button"
                className="text-[10.5px] text-[var(--text3)] hover:text-[var(--brand-deep)] transition-colors"
                onClick={() => { setUsername('admin'); setPassword('admin123'); }}
              >
                استخدام بيانات المطوّر (admin / admin123)
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
