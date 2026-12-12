'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { Lock, UserCheck, Store, Delete } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'kasir' | 'admin'>('kasir');
  const [kasirs, setKasirs] = useState<any[]>([]);
  const [selectedKasir, setSelectedKasir] = useState<any>(null);
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('admin@padang.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/auth/kasirs').then((res) => {
      const list = res.data.data || [];
      setKasirs(list);
      if (list.length > 0) setSelectedKasir(list[0]);
    });
  }, []);

  const handleNumpad = (digit: string) => {
    if (pin.length < 6) {
      const nextPin = pin + digit;
      setPin(nextPin);
      if (nextPin.length === 6) {
        submitKasirPin(nextPin);
      }
    }
  };

  const submitKasirPin = async (finalPin: string) => {
    if (!selectedKasir) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/login-pin', {
        user_id: selectedKasir.id,
        pin: finalPin,
      });
      localStorage.setItem('pos_token', res.data.token);
      localStorage.setItem('pos_user', JSON.stringify(res.data.user));
      router.push('/kasir');
    } catch (err: any) {
      setError(err.response?.data?.error || 'PIN salah');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const submitAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/login-admin', { email, password });
      localStorage.setItem('pos_token', res.data.token);
      localStorage.setItem('pos_user', JSON.stringify(res.data.user));
      router.push('/admin');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Login gagal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-900 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
        <div className="bg-red-700 text-white p-6 text-center">
          <div className="inline-flex p-3 bg-red-800 rounded-2xl mb-2">
            <Store className="w-8 h-8 text-amber-300" />
          </div>
          <h1 className="text-xl font-bold tracking-wide">RM. Rama Juo Masakan Padang</h1>
          <p className="text-red-100 text-xs mt-1 leading-relaxed">
            Jl. Raya Sukahati No.38, Sukahati, Kec. Cibinong, Kabupaten Bogor, Jawa Barat 16913
          </p>
        </div>

        <div className="flex border-b border-stone-200">
          <button
            onClick={() => { setMode('kasir'); setError(''); }}
            className={`flex-1 py-4 font-semibold flex items-center justify-center gap-2 transition ${
              mode === 'kasir' ? 'text-red-700 border-b-2 border-red-700 bg-red-50/50' : 'text-stone-500'
            }`}
          >
            <UserCheck className="w-5 h-5" /> Mode Kasir (PIN)
          </button>
          <button
            onClick={() => { setMode('admin'); setError(''); }}
            className={`flex-1 py-4 font-semibold flex items-center justify-center gap-2 transition ${
              mode === 'admin' ? 'text-red-700 border-b-2 border-red-700 bg-red-50/50' : 'text-stone-500'
            }`}
          >
            <Lock className="w-5 h-5" /> Mode Pemilik
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-xl text-sm font-medium text-center">
              {error}
            </div>
          )}

          {mode === 'kasir' ? (
            <div>
              <label className="block text-xs font-bold uppercase text-stone-500 mb-2">
                Pilih Kasir Bertugas
              </label>
              <div className="grid grid-cols-2 gap-2 mb-5">
                {kasirs.map((k) => (
                  <button
                    key={k.id}
                    onClick={() => { setSelectedKasir(k); setPin(''); }}
                    className={`p-3 rounded-xl border text-left font-semibold transition ${
                      selectedKasir?.id === k.id
                        ? 'border-red-600 bg-red-50 text-red-800'
                        : 'border-stone-200 text-stone-700'
                    }`}
                  >
                    {k.name}
                  </button>
                ))}
              </div>

              <div className="flex justify-center gap-3 mb-6">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 ${
                      idx < pin.length ? 'bg-red-700 border-red-700' : 'border-stone-300'
                    }`}
                  />
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                  <button
                    key={num}
                    disabled={loading}
                    onClick={() => handleNumpad(num)}
                    className="h-16 rounded-2xl bg-stone-100 hover:bg-stone-200 active:bg-red-100 text-2xl font-bold text-stone-800 transition"
                  >
                    {num}
                  </button>
                ))}
                <button
                  onClick={() => setPin('')}
                  className="h-16 rounded-2xl bg-amber-100 text-amber-900 font-bold text-sm"
                >
                  RESET
                </button>
                <button
                  disabled={loading}
                  onClick={() => handleNumpad('0')}
                  className="h-16 rounded-2xl bg-stone-100 hover:bg-stone-200 text-2xl font-bold text-stone-800"
                >
                  0
                </button>
                <button
                  onClick={() => setPin(pin.slice(0, -1))}
                  className="h-16 rounded-2xl bg-stone-200 flex items-center justify-center text-stone-700"
                >
                  <Delete className="w-6 h-6" />
                </button>
              </div>
              <p className="text-center text-xs text-stone-400 mt-4">PIN Default Awal: 123456</p>
            </div>
          ) : (
            <form onSubmit={submitAdminLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-stone-700 mb-1">Email Pemilik</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-3.5 border border-stone-300 rounded-xl text-stone-800"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-stone-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3.5 border border-stone-300 rounded-xl text-stone-800"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-red-700 hover:bg-red-800 text-white font-bold rounded-xl shadow-lg transition"
              >
                {loading ? 'Memeriksa...' : 'Masuk Dashboard Pemilik'}
              </button>
              <p className="text-center text-xs text-stone-400">Default: admin@padang.com / admin123</p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}