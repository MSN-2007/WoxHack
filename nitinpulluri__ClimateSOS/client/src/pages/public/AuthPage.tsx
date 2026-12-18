import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { HandHeart, Info, Radio, Siren } from 'lucide-react';
import type { AuthResponse, Language } from '@shared/types';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/toast';
import { homeFor, useAuth } from '@/store/auth';
import { usePrefs } from '@/store/prefs';
import { Button, Input, PageTransition, Select, Tabs } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { LANGUAGE_NAMES } from '@/i18n';

const phone = z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number');
const loginSchema = z.object({ phone, password: z.string().min(1, 'Enter your password') });
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name'),
  phone,
  password: z.string().min(6, 'Use at least 6 characters'),
  role: z.enum(['CITIZEN', 'VOLUNTEER']),
  preferredLanguage: z.enum(['en', 'te', 'hi']),
});
type Form = z.infer<typeof registerSchema>;

const DEMO = [
  { label: 'Control room', phone: '9000000000', password: 'admin123', icon: Radio },
  { label: 'Citizen', phone: '9100000001', password: 'citizen123', icon: Siren },
  { label: 'Volunteer', phone: '9200000001', password: 'volunteer123', icon: HandHeart },
];

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const setAuth = useAuth((s) => s.setAuth);
  const setLang = usePrefs((s) => s.setLang);
  const isRegister = mode === 'register';
  const initialRole = params.get('role') === 'VOLUNTEER' ? 'VOLUNTEER' : 'CITIZEN';

  const { register, handleSubmit, setValue, watch, setError, formState } = useForm<Form>({
    resolver: zodResolver(isRegister ? registerSchema : (loginSchema as unknown as typeof registerSchema)),
    defaultValues: { role: initialRole, preferredLanguage: 'en', name: '', phone: '', password: '' },
    mode: 'onTouched',
  });
  const role = watch('role');
  const e = formState.errors;

  const onSubmit = async (values: Form) => {
    try {
      const res = isRegister ? await api.post<AuthResponse>('/auth/register', values) : await api.post<AuthResponse>('/auth/login', { phone: values.phone, password: values.password });
      setAuth(res.token, res.user);
      if (res.user.role === 'CITIZEN') setLang(res.user.preferredLanguage);
      notify.success(isRegister ? 'Welcome to ClimateSOS' : `Welcome back, ${res.user.name.split(' ')[0]}`);
      const next = params.get('next');
      navigate(next && next.startsWith(`/${res.user.role.toLowerCase()}`) ? next : res.user.role === 'CITIZEN' && isRegister ? '/citizen/register' : homeFor(res.user), { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        for (const [field, msgs] of Object.entries(err.fieldErrors)) setError(field as keyof Form, { message: msgs[0] });
        if (err.code !== 'VALIDATION_ERROR') setError('password', { message: err.message });
      } else notify.error(err);
    }
  };

  const fillDemo = (d: (typeof DEMO)[number]) => {
    setValue('phone', d.phone, { shouldValidate: true });
    setValue('password', d.password, { shouldValidate: true });
  };

  return (
    <PageTransition className="min-h-screen bg-bg">
      <div className="bg-hero px-4 pb-24 pt-4 sm:px-6">
        <div className="mx-auto max-w-md"><Logo light /></div>
      </div>
      <main className="mx-auto -mt-20 max-w-md px-4 pb-12">
        <motion.div layout className="card p-6">
          <h1 className="text-2xl font-extrabold">{isRegister ? 'Create your account' : 'Sign in'}</h1>
          <p className="mt-1 text-sm text-muted">{isRegister ? 'It takes a minute. Your details help responders reach you.' : 'Use your mobile number and password.'}</p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            {isRegister && (
              <>
                <div>
                  <span className="label">I am joining as</span>
                  <Tabs
                    id="role"
                    className="mt-2 flex w-full [&>button]:flex-1"
                    value={role}
                    onChange={(v) => setValue('role', v)}
                    options={[
                      { value: 'CITIZEN', label: <><Siren className="h-4 w-4" /> Citizen</> },
                      { value: 'VOLUNTEER', label: <><HandHeart className="h-4 w-4" /> Volunteer</> },
                    ]}
                  />
                </div>
                <Input label="Your name" autoComplete="name" error={e.name?.message} valid={!!watch('name') && !e.name} {...register('name')} />
              </>
            )}
            <Input label="Mobile number" inputMode="numeric" autoComplete="tel" maxLength={10} error={e.phone?.message} valid={/^[6-9]\d{9}$/.test(watch('phone') ?? '')} {...register('phone')} />
            <Input label="Password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} error={e.password?.message} {...register('password')} />
            {isRegister && (
              <Select label="Preferred language" {...register('preferredLanguage')}>
                {(Object.keys(LANGUAGE_NAMES) as Language[]).map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
              </Select>
            )}
            <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>{isRegister ? 'Create account' : 'Sign in'}</Button>
          </form>

          <p className="mt-5 text-center text-sm text-muted">
            {isRegister ? 'Already registered? ' : 'New here? '}
            <Link to={isRegister ? '/login' : `/register?role=${role}`} className="font-semibold text-primary underline-offset-2 hover:underline">{isRegister ? 'Sign in' : 'Create an account'}</Link>
          </p>
        </motion.div>

        {!isRegister && (
          <div className="mt-5 rounded-2xl border border-dashed border-primary/40 bg-primary-light/40 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Info className="h-4 w-4" /> Demo logins — tap to fill</p>
            <div className="mt-3 grid gap-2">
              {DEMO.map((d) => (
                <button key={d.phone} type="button" onClick={() => fillDemo(d)} className="flex min-h-[48px] items-center gap-3 rounded-xl bg-surface px-3 text-left text-sm shadow-soft transition hover:-translate-y-0.5">
                  <d.icon className="h-4 w-4 text-primary" aria-hidden />
                  <span className="font-semibold">{d.label}</span>
                  <span className="ml-auto font-mono text-muted">{d.phone} / {d.password}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </PageTransition>
  );
}
