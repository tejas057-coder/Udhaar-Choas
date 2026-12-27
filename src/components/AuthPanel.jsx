import { useState } from 'react';
import { BookOpen, Store, UserRound, Mail, Phone, LockKeyhole } from 'lucide-react';
import { api } from '../utils/api';

export default function AuthPanel({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ shopName: '', ownerName: '', email: '', mobileNumber: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const result = await api[mode]({ ...form });
      api.saveToken(result.token);
      onAuthenticated(result.shop);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const field = (key, label, Icon, type = 'text', autoComplete) => <label className="block text-sm font-medium text-[#27362F]" key={key}>{label}<span className="relative mt-1.5 block"><Icon className="absolute left-3 top-3 h-4 w-4 text-[#758078]"/><input required type={type} autoComplete={autoComplete} value={form[key]} onChange={update(key)} className="w-full rounded-md border border-[#DDE3D9] bg-white py-2.5 pl-9 pr-3 outline-none focus:border-[#214F38] focus:ring-2 focus:ring-[#214F38]/15"/></span></label>;
  return <main className="flex min-h-screen items-center justify-center bg-[#F5F7F2] px-4 py-10"><section className="w-full max-w-md rounded-xl border border-[#E1E6DE] bg-white p-6 shadow-sm sm:p-8"><div className="mb-7 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#214F38] text-white"><BookOpen/></span><h1 className="mt-4 text-2xl font-semibold text-[#1C2923]">UdhaarEase</h1><p className="mt-1 text-sm text-[#646B66]">{mode === 'login' ? 'Sign in to your shop account' : 'Register your shop and start your 5-day free trial'}</p></div><div className="mb-5 grid grid-cols-2 rounded-md bg-[#F2F5F0] p-1"><button type="button" onClick={()=>{setMode('login');setError('');}} className={`rounded px-3 py-2 text-sm font-medium ${mode==='login'?'bg-white text-[#214F38] shadow-sm':'text-[#646B66]'}`}>Login</button><button type="button" onClick={()=>{setMode('register');setError('');}} className={`rounded px-3 py-2 text-sm font-medium ${mode==='register'?'bg-white text-[#214F38] shadow-sm':'text-[#646B66]'}`}>Register shop</button></div><form onSubmit={submit} className="space-y-4">{mode==='register'&&<>{field('shopName','Shop name',Store)}{field('ownerName','Owner name',UserRound)}</>}{field('email','Email address',Mail,'email','email')}{mode==='register'&&field('mobileNumber','Mobile number',Phone,'tel','tel')}{field('password','Password',LockKeyhole,'password',mode==='login'?'current-password':'new-password')}{mode==='register'&&<p className="-mt-2 text-xs text-[#646B66]">Use at least 8 characters. Your trial starts when you register.</p>}{error&&<p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}<button disabled={busy} className="w-full rounded-md bg-[#214F38] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173B2A] disabled:opacity-60">{busy?'Please wait…':mode==='login'?'Sign in':'Create shop account'}</button></form></section></main>;
}
