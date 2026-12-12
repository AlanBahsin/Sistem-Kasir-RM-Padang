'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import * as XLSX from 'xlsx';
import {
  Award, Download, Edit3, KeyRound, LogOut, Percent, Plus,
  RotateCcw, ShieldAlert, Trash2, TrendingUp, UserPlus, UtensilsCrossed
} from 'lucide-react';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [summary, setSummary] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [tab, setTab] = useState<'laporan' | 'menu' | 'akun'>('laporan');

  // State Modal Tambah Menu Lauk
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [newMenu, setNewMenu] = useState({
    name: '',
    category: 'Daging',
    price_dine_in: '',
    price_ojol: '',
    daily_stock: '30',
    is_dynamic_price: false,
  });

  // State Modal Edit Menu & Harga Satuan
  const [editingProduct, setEditingProduct] = useState<any>(null);

  // State Modal Penyesuaian Harga Massal (Inflasi / Diskon)
  const [showBulkPrice, setShowBulkPrice] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    category: 'Semua',
    mode: 'nominal' as 'nominal' | 'percent',
    direction: 'up' as 'up' | 'down',
    value: '',
  });
  const [bulkLoading, setBulkLoading] = useState(false);

  // State Form Ganti Email & Password Admin
  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [profileLoading, setProfileLoading] = useState(false);

  // State Tambah Kasir Baru
  const [newKasir, setNewKasir] = useState({ name: '', pin: '' });

  useEffect(() => {
    const saved = localStorage.getItem('pos_user');
    if (!saved || JSON.parse(saved).role !== 'admin') {
      router.push('/');
      return;
    }
    const parsedUser = JSON.parse(saved);
    setProfileForm((prev) => ({
      ...prev,
      name: parsedUser.name || 'Pemilik Restoran',
      email: parsedUser.email || 'admin@padang.com',
    }));
    fetchSummary();
    fetchProducts();
    fetchUsers();
  }, [period]);

  const fetchSummary = async () => {
    const res = await api.get(`/admin/reports/summary?period=${period}`);
    setSummary(res.data);
  };

  const fetchProducts = async () => {
    const res = await api.get('/products');
    setProducts(res.data.data || []);
  };

  const fetchUsers = async () => {
    const res = await api.get('/admin/users');
    setUsers(res.data.data || []);
  };

  const handleUpdateStock = async (id: number, currentStock: number) => {
    const next = prompt('Masukkan jumlah stok baru hari ini:', String(currentStock));
    if (next === null) return;
    await api.patch(`/products/${id}/stock`, { daily_stock: Number(next) });
    fetchProducts();
  };

  const handleResetAllStocks = async () => {
    const input = prompt(
      `Reset stok seluruh (${products.length}) menu sekaligus ke jumlah porsi yang sama.\nMasukkan jumlah porsi default pagi ini:`,
      '30'
    );
    if (input === null) return;
    const stockVal = Number(input);
    if (isNaN(stockVal) || stockVal < 0) {
      alert('Jumlah stok tidak valid!');
      return;
    }
    await Promise.all(
      products.map((p) => api.patch(`/products/${p.id}/stock`, { daily_stock: stockVal }))
    );
    alert(`Seluruh stok menu berhasil di-reset ke ${stockVal} porsi!`);
    fetchProducts();
  };

  const handleCreateMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/admin/products', {
      name: newMenu.name,
      category: newMenu.category,
      price_dine_in: Number(newMenu.price_dine_in),
      price_ojol: Number(newMenu.price_ojol),
      daily_stock: Number(newMenu.daily_stock),
      is_dynamic_price: newMenu.is_dynamic_price,
    });
    setNewMenu({
      name: '',
      category: 'Daging',
      price_dine_in: '',
      price_ojol: '',
      daily_stock: '30',
      is_dynamic_price: false,
    });
    setShowAddMenu(false);
    fetchProducts();
  };

  const handleSaveEditMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      await api.put(`/admin/products/${editingProduct.id}`, {
        name: editingProduct.name,
        category: editingProduct.category,
        price_dine_in: Number(editingProduct.price_dine_in),
        price_ojol: Number(editingProduct.price_ojol),
        daily_stock: Number(editingProduct.daily_stock),
        is_dynamic_price: Boolean(editingProduct.is_dynamic_price),
      });
      setEditingProduct(null);
      fetchProducts();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal memperbarui menu & harga');
    }
  };

  const handleApplyBulkPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    const numVal = Number(bulkForm.value);
    if (!numVal || numVal <= 0) {
      alert('Masukkan nilai kenaikan/penurunan yang valid!');
      return;
    }

    const targets = products.filter(
      (p) => bulkForm.category === 'Semua' || p.category === bulkForm.category
    );

    if (targets.length === 0) {
      alert('Tidak ada menu pada kategori tersebut.');
      return;
    }

    const sign = bulkForm.direction === 'up' ? 1 : -1;
    const labelAksi = bulkForm.direction === 'up' ? 'Menaikkan' : 'Menurunkan';
    const labelNilai =
      bulkForm.mode === 'nominal' ? `Rp ${numVal.toLocaleString('id-ID')}` : `${numVal}%`;

    if (
      !confirm(
        `${labelAksi} harga ${targets.length} menu (${bulkForm.category}) sebesar ${labelNilai}?`
      )
    ) {
      return;
    }

    setBulkLoading(true);
    try {
      await Promise.all(
        targets.map((p) => {
          const calcNewPrice = (oldPrice: number) => {
            if (bulkForm.mode === 'nominal') {
              return Math.max(0, oldPrice + sign * numVal);
            }
            const raw = oldPrice * (1 + (sign * numVal) / 100);
            return Math.max(0, Math.round(raw / 500) * 500);
          };

          return api.put(`/admin/products/${p.id}`, {
            name: p.name,
            category: p.category,
            price_dine_in: calcNewPrice(p.price_dine_in),
            price_ojol: calcNewPrice(p.price_ojol),
            daily_stock: p.daily_stock,
            is_dynamic_price: p.is_dynamic_price,
          });
        })
      );
      alert('Harga massal berhasil diperbarui!');
      setShowBulkPrice(false);
      setBulkForm({ ...bulkForm, value: '' });
      fetchProducts();
    } catch (err: any) {
      alert('Terjadi kesalahan saat memperbarui harga massal.');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleDeleteMenu = async (id: number, name: string) => {
    if (!confirm(`Hapus menu "${name}"?`)) return;
    await api.delete(`/admin/products/${id}`);
    fetchProducts();
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileForm.new_password && profileForm.new_password !== profileForm.confirm_password) {
      alert('Konfirmasi password baru tidak cocok!');
      return;
    }

    setProfileLoading(true);
    try {
      const res = await api.put('/admin/profile', {
        name: profileForm.name,
        email: profileForm.email,
        current_password: profileForm.current_password,
        new_password: profileForm.new_password,
      });
      alert(res.data.message + ' Silakan login kembali menggunakan email/password baru.');
      localStorage.clear();
      router.push('/');
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal memperbarui akun');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleCreateKasir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(newKasir.pin)) {
      alert('PIN kasir wajib 6 digit angka!');
      return;
    }
    try {
      await api.post('/admin/kasirs', newKasir);
      alert(`Akun kasir "${newKasir.name}" berhasil ditambahkan!`);
      setNewKasir({ name: '', pin: '' });
      fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal menambah kasir');
    }
  };

  const handleResetKasirPin = async (kasir: any) => {
    const pinBaru = prompt(`Masukkan PIN baru (6 digit angka) untuk ${kasir.name}:`);
    if (!pinBaru) return;
    if (!/^\d{6}$/.test(pinBaru)) {
      alert('PIN harus tepat 6 digit angka!');
      return;
    }
    try {
      await api.put(`/admin/kasirs/${kasir.id}`, { pin: pinBaru });
      alert(`PIN untuk ${kasir.name} berhasil diubah!`);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal mengubah PIN');
    }
  };

  const handleToggleKasirStatus = async (kasir: any) => {
    const nextStatus = !kasir.is_active;
    await api.put(`/admin/kasirs/${kasir.id}`, { is_active: nextStatus });
    fetchUsers();
  };

  const exportToExcel = () => {
    if (!summary) return;
    const wb = XLSX.utils.book_new();
    const summarySheet = XLSX.utils.json_to_sheet([
      {
        Restoran: 'RM. Rama Juo Masakan Padang',
        Alamat: 'Jl. Raya Sukahati No.38, Sukahati, Kec. Cibinong, Kabupaten Bogor, Jawa Barat 16913',
        Periode: period.toUpperCase(),
        Omzet_Kotor: summary.total_revenue,
        Pendapatan_Tunai: summary.cash_revenue,
        Pendapatan_NonTunai: summary.non_cash_revenue,
        Total_Pengeluaran: summary.total_expense,
        Laba_Bersih: summary.net_profit,
        Jumlah_Transaksi: summary.transaction_count,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan Keuangan');

    if (summary.top_items?.length) {
      const topSheet = XLSX.utils.json_to_sheet(
        summary.top_items.map((item: any, i: number) => ({
          Peringkat: i + 1,
          Nama_Lauk: item.product_name,
          Kategori: item.category,
          Porsi_Terjual: item.total_qty,
          Total_Omzet_Lauk: item.total_revenue,
        }))
      );
      XLSX.utils.book_append_sheet(wb, topSheet, 'Lauk Terlaris');
    }

    if (summary.shift_closings?.length) {
      const closingSheet = XLSX.utils.json_to_sheet(
        summary.shift_closings.map((c: any) => ({
          Waktu_Tutup: new Date(c.closed_at).toLocaleString('id-ID'),
          Kasir: c.kasir?.name,
          Modal_Awal: c.initial_cash,
          Seharusnya_Sistem: c.expected_cash,
          Uang_Fisik_Kasir: c.actual_cash,
          Selisih: c.difference,
          Catatan: c.notes,
        }))
      );
      XLSX.utils.book_append_sheet(wb, closingSheet, 'Rekap Tutup Kas');
    }

    XLSX.writeFile(wb, `Laporan_RM_Rama_Juo_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const kasirList = users.filter((u) => u.role === 'kasir');

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <header className="bg-stone-900 text-white px-6 py-4 flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold">Dashboard Pemilik — RM. Rama Juo Masakan Padang</h1>
          <p className="text-xs text-stone-300">
            Jl. Raya Sukahati No.38, Sukahati, Kec. Cibinong, Kabupaten Bogor, Jawa Barat 16913
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('laporan')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 ${
              tab === 'laporan' ? 'bg-red-700 text-white' : 'bg-stone-800 text-stone-200'
            }`}
          >
            <TrendingUp className="w-4 h-4" /> Keuangan & Audit
          </button>
          <button
            onClick={() => setTab('menu')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 ${
              tab === 'menu' ? 'bg-red-700 text-white' : 'bg-stone-800 text-stone-200'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" /> Stok & Menu Lauk
          </button>
          <button
            onClick={() => { fetchUsers(); setTab('akun'); }}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 ${
              tab === 'akun' ? 'bg-red-700 text-white' : 'bg-stone-800 text-stone-200'
            }`}
          >
            <KeyRound className="w-4 h-4" /> Akun & PIN Kasir
          </button>
          <button
            onClick={() => { localStorage.clear(); router.push('/'); }}
            className="px-3 py-2 bg-stone-800 text-red-400 rounded-xl"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {tab === 'laporan' && summary && (
          <>
            <div className="flex justify-between items-center">
              <div className="flex gap-2">
                {[
                  { id: 'daily', label: 'Hari Ini' },
                  { id: 'weekly', label: '7 Hari Terakhir' },
                  { id: 'monthly', label: '30 Hari Terakhir' },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setPeriod(p.id as any)}
                    className={`px-4 py-2 rounded-xl font-bold text-sm ${
                      period === p.id ? 'bg-red-700 text-white' : 'bg-white text-stone-700 border border-stone-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                onClick={exportToExcel}
                className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl text-sm flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Export Excel (.xlsx)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-200">
                <div className="text-xs font-bold text-stone-500 uppercase">Omzet Kotor</div>
                <div className="text-2xl font-extrabold text-stone-900 mt-1">
                  Rp {summary.total_revenue.toLocaleString('id-ID')}
                </div>
                <div className="text-xs text-stone-600 mt-1">{summary.transaction_count} transaksi lunas</div>
              </div>
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-200">
                <div className="text-xs font-bold text-stone-500 uppercase">Tunai vs QRIS/Transfer</div>
                <div className="text-sm font-bold text-emerald-700 mt-2">
                  Tunai: Rp {summary.cash_revenue.toLocaleString('id-ID')}
                </div>
                <div className="text-sm font-bold text-blue-700">
                  Non-Tunai: Rp {summary.non_cash_revenue.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-200">
                <div className="text-xs font-bold text-stone-500 uppercase">Total Pengeluaran</div>
                <div className="text-2xl font-extrabold text-red-600 mt-1">
                  Rp {summary.total_expense.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="bg-emerald-900 text-white p-5 rounded-2xl shadow-sm">
                <div className="text-xs font-bold text-emerald-300 uppercase">Laba Bersih</div>
                <div className="text-2xl font-extrabold mt-1">
                  Rp {summary.net_profit.toLocaleString('id-ID')}
                </div>
              </div>
            </div>

            {/* Tabel Lauk Terlaris (Best Seller) */}
            <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-5">
              <h2 className="font-bold text-stone-900 flex items-center gap-2 mb-3">
                <Award className="w-5 h-5 text-amber-600" /> Peringkat Lauk Terlaris (Best Seller)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-stone-800">
                  <thead className="bg-stone-100 text-stone-700 text-xs uppercase font-bold">
                    <tr>
                      <th className="p-3 w-16">Rank</th>
                      <th className="p-3">Nama Lauk / Menu</th>
                      <th className="p-3">Kategori</th>
                      <th className="p-3">Terjual</th>
                      <th className="p-3">Total Omzet Menu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {(summary.top_items || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-stone-500">
                          Belum ada data penjualan menu pada periode ini
                        </td>
                      </tr>
                    ) : (
                      (summary.top_items || []).map((item: any, idx: number) => (
                        <tr key={item.product_id} className="hover:bg-stone-50">
                          <td className="p-3 font-extrabold text-red-700">#{idx + 1}</td>
                          <td className="p-3 font-bold text-stone-900">{item.product_name}</td>
                          <td className="p-3 text-stone-700">{item.category}</td>
                          <td className="p-3 font-bold text-emerald-700">{item.total_qty} porsi</td>
                          <td className="p-3 font-semibold text-stone-900">
                            Rp {item.total_revenue.toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabel Rekap Blind Closing */}
            <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-5">
              <h2 className="font-bold text-stone-900 mb-3">Rekap Tutup Shift Kasir (Blind Closing)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-stone-800">
                  <thead className="bg-stone-100 text-stone-700 text-xs uppercase font-bold">
                    <tr>
                      <th className="p-3">Waktu Tutup</th>
                      <th className="p-3">Kasir</th>
                      <th className="p-3">Hitungan Sistem</th>
                      <th className="p-3">Setoran Fisik Kasir</th>
                      <th className="p-3">Selisih</th>
                      <th className="p-3">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {(summary.shift_closings || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-stone-500">
                          Belum ada laporan tutup shift hari ini
                        </td>
                      </tr>
                    ) : (
                      (summary.shift_closings || []).map((c: any) => (
                        <tr key={c.id}>
                          <td className="p-3">{new Date(c.closed_at).toLocaleString('id-ID')}</td>
                          <td className="p-3 font-bold">{c.kasir?.name}</td>
                          <td className="p-3">Rp {c.expected_cash.toLocaleString('id-ID')}</td>
                          <td className="p-3 font-bold">Rp {c.actual_cash.toLocaleString('id-ID')}</td>
                          <td className={`p-3 font-bold ${c.difference < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                            Rp {c.difference.toLocaleString('id-ID')}
                          </td>
                          <td className="p-3 text-stone-600">{c.notes || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Audit Log Keamanan */}
            <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-5">
              <h2 className="font-bold text-red-700 flex items-center gap-2 mb-3">
                <ShieldAlert className="w-5 h-5" /> Log Audit Aktivitas Sensitif (Void & Kas Keluar)
              </h2>
              <div className="space-y-2">
                {(summary.audit_logs || []).length === 0 ? (
                  <p className="text-sm text-stone-500">Belum ada aktivitas void atau pengeluaran laci kasir.</p>
                ) : (
                  (summary.audit_logs || []).map((log: any) => (
                    <div key={log.id} className="p-3 bg-red-50 border border-red-200 rounded-xl flex justify-between text-sm">
                      <div>
                        <span className="font-bold text-stone-900">{log.kasir?.name}</span>
                        <span className="text-stone-700 font-medium"> — {log.item_detail}</span>
                        <div className="text-xs text-stone-600 mt-0.5">Alasan: {log.reason}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-red-700">Rp {log.amount.toLocaleString('id-ID')}</div>
                        <div className="text-xs text-stone-600">{new Date(log.created_at).toLocaleString('id-ID')}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'menu' && (
          <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-5">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <div>
                <h2 className="font-bold text-stone-900">Daftar Menu Lauk, Harga & Stok Harian</h2>
                <p className="text-xs text-stone-500">
                  Atur harga satuan, penyesuaian harga massal, atau reset stok seluruh menu setiap pagi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleResetAllStocks}
                  className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-white rounded-xl text-sm font-bold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" /> Reset Stok Pagi
                </button>
                <button
                  onClick={() => setShowBulkPrice(true)}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-stone-950 rounded-xl text-sm font-bold flex items-center gap-1.5"
                >
                  <Percent className="w-4 h-4" /> Naik / Turun Harga Massal
                </button>
                <button
                  onClick={() => setShowAddMenu(true)}
                  className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white rounded-xl text-sm font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Tambah Lauk Baru
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left text-stone-800">
                <thead className="bg-stone-100 text-stone-700 text-xs uppercase font-bold">
                  <tr>
                    <th className="p-3">Nama Lauk</th>
                    <th className="p-3">Kategori</th>
                    <th className="p-3">Harga Makan/Bungkus</th>
                    <th className="p-3">Harga Ojol</th>
                    <th className="p-3">Sisa Stok</th>
                    <th className="p-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-stone-50">
                      <td className="p-3 font-bold text-stone-900">{p.name}</td>
                      <td className="p-3 text-stone-700 font-medium">{p.category}</td>
                      <td className="p-3 text-stone-800 font-semibold">Rp {p.price_dine_in.toLocaleString('id-ID')}</td>
                      <td className="p-3 text-stone-800 font-semibold">Rp {p.price_ojol.toLocaleString('id-ID')}</td>
                      <td className="p-3 font-bold text-stone-900">{p.daily_stock} porsi</td>
                      <td className="p-3 flex items-center gap-2">
                        <button
                          onClick={() => setEditingProduct({ ...p })}
                          className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-lg text-xs font-bold flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit Harga
                        </button>
                        <button
                          onClick={() => handleUpdateStock(p.id, p.daily_stock)}
                          className="px-3 py-1.5 bg-stone-900 hover:bg-stone-700 text-white rounded-lg text-xs font-bold"
                        >
                          Stok
                        </button>
                        <button
                          onClick={() => handleDeleteMenu(p.id, p.name)}
                          className="p-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg"
                          title="Hapus Menu"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'akun' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* PANEL KIRI: AKUN PEMILIK */}
            <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
              <h2 className="text-lg font-bold text-stone-900 mb-1">Pengaturan Akun Pemilik</h2>
              <p className="text-xs text-stone-500 mb-5">
                Ubah email atau password login Dashboard Pemilik.
              </p>
              <form onSubmit={handleUpdateProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">Nama Pemilik / Admin</label>
                  <input
                    type="text"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="w-full p-3 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">Email Login Baru</label>
                  <input
                    type="email"
                    required
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    className="w-full p-3 border border-stone-300 rounded-xl"
                  />
                </div>
                <hr className="border-stone-200" />
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">Password Lama (Wajib diisi)</label>
                  <input
                    type="password"
                    required
                    placeholder="Masukkan password saat ini"
                    value={profileForm.current_password}
                    onChange={(e) => setProfileForm({ ...profileForm, current_password: e.target.value })}
                    className="w-full p-3 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    Password Baru (Kosongkan jika hanya ganti email)
                  </label>
                  <input
                    type="password"
                    placeholder="Minimal 6 karakter"
                    value={profileForm.new_password}
                    onChange={(e) => setProfileForm({ ...profileForm, new_password: e.target.value })}
                    className="w-full p-3 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">Konfirmasi Password Baru</label>
                  <input
                    type="password"
                    placeholder="Ulangi password baru"
                    value={profileForm.confirm_password}
                    onChange={(e) => setProfileForm({ ...profileForm, confirm_password: e.target.value })}
                    className="w-full p-3 border border-stone-300 rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  disabled={profileLoading}
                  className="w-full py-3.5 bg-red-700 hover:bg-red-800 text-white font-bold rounded-xl shadow transition"
                >
                  {profileLoading ? 'Menyimpan...' : 'Simpan Perubahan Akun Pemilik'}
                </button>
              </form>
            </div>

            {/* PANEL KANAN: MANAJEMEN AKUN & PIN KASIR */}
            <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 space-y-6">
              <div>
                <h2 className="text-lg font-bold text-stone-900 mb-1">Kelola Akun & PIN Kasir</h2>
                <p className="text-xs text-stone-500">
                  Reset PIN kasir jika lupa atau nonaktifkan kasir yang sudah tidak bertugas.
                </p>
              </div>

              <div className="space-y-3">
                {kasirList.map((k) => (
                  <div
                    key={k.id}
                    className="p-4 border border-stone-200 rounded-xl flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-stone-900">{k.name}</div>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded ${
                          k.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {k.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleResetKasirPin(k)}
                        className="px-3 py-1.5 bg-stone-900 hover:bg-stone-700 text-white rounded-lg text-xs font-bold"
                      >
                        Ganti PIN
                      </button>
                      <button
                        onClick={() => handleToggleKasirStatus(k)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                          k.is_active
                            ? 'bg-red-100 text-red-700 hover:bg-red-200'
                            : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                        }`}
                      >
                        {k.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <hr className="border-stone-200" />

              <form onSubmit={handleCreateKasir} className="space-y-3">
                <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-red-700" /> Tambah Kasir Baru
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Nama (misal: Kasir Shift 2)"
                    value={newKasir.name}
                    onChange={(e) => setNewKasir({ ...newKasir, name: e.target.value })}
                    className="p-3 border border-stone-300 rounded-xl text-sm"
                  />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="PIN 6 Digit Angka"
                    value={newKasir.pin}
                    onChange={(e) => setNewKasir({ ...newKasir, pin: e.target.value.replace(/\D/g, '') })}
                    className="p-3 border border-stone-300 rounded-xl text-sm font-bold"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 bg-stone-900 hover:bg-stone-800 text-white font-bold rounded-xl text-sm"
                >
                  + Tambah Akun Kasir
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* MODAL TAMBAH MENU LAUK BARU */}
      {showAddMenu && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCreateMenu} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 text-stone-900">
            <h2 className="text-xl font-bold">Tambah Menu Lauk / Item Baru</h2>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Nama Menu / Item</label>
              <input
                type="text"
                required
                placeholder="Contoh: Kerupuk Jangek / Es Batu"
                value={newMenu.name}
                onChange={(e) => setNewMenu({ ...newMenu, name: e.target.value })}
                className="w-full p-3 border border-stone-300 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Kategori</label>
                <select
                  value={newMenu.category}
                  onChange={(e) => setNewMenu({ ...newMenu, category: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl"
                >
                  <option value="Paket">Paket</option>
                  <option value="Daging">Daging</option>
                  <option value="Ayam">Ayam</option>
                  <option value="Ikan">Ikan</option>
                  <option value="Sayur">Sayur</option>
                  <option value="Minuman">Minuman</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Stok Harian</label>
                <input
                  type="number"
                  required
                  value={newMenu.daily_stock}
                  onChange={(e) => setNewMenu({ ...newMenu, daily_stock: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Harga Makan/Bungkus (Rp)</label>
                <input
                  type="number"
                  required
                  placeholder="18000"
                  value={newMenu.price_dine_in}
                  onChange={(e) => setNewMenu({ ...newMenu, price_dine_in: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Harga Ojol (Rp)</label>
                <input
                  type="number"
                  required
                  placeholder="22000"
                  value={newMenu.price_ojol}
                  onChange={(e) => setNewMenu({ ...newMenu, price_ojol: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={newMenu.is_dynamic_price}
                onChange={(e) => setNewMenu({ ...newMenu, is_dynamic_price: e.target.checked })}
              />
              Harga dinamis sesuai ukuran (seperti Kepala Kakap)
            </label>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddMenu(false)}
                className="flex-1 py-3 bg-stone-200 font-bold rounded-xl"
              >
                Batal
              </button>
              <button type="submit" className="flex-1 py-3 bg-red-700 text-white font-bold rounded-xl">
                Simpan Menu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL EDIT HARGA & DETAIL MENU SATUAN */}
      {editingProduct && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSaveEditMenu} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 text-stone-900">
            <h2 className="text-xl font-bold">Edit Harga & Detail Menu</h2>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Nama Menu / Item</label>
              <input
                type="text"
                required
                value={editingProduct.name}
                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                className="w-full p-3 border border-stone-300 rounded-xl font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Kategori</label>
                <select
                  value={editingProduct.category}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl"
                >
                  <option value="Paket">Paket</option>
                  <option value="Daging">Daging</option>
                  <option value="Ayam">Ayam</option>
                  <option value="Ikan">Ikan</option>
                  <option value="Sayur">Sayur</option>
                  <option value="Minuman">Minuman</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Stok Harian</label>
                <input
                  type="number"
                  required
                  value={editingProduct.daily_stock}
                  onChange={(e) => setEditingProduct({ ...editingProduct, daily_stock: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Harga Makan/Bungkus (Rp)</label>
                <input
                  type="number"
                  required
                  value={editingProduct.price_dine_in}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price_dine_in: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl font-bold text-red-700"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">Harga Ojol (Rp)</label>
                <input
                  type="number"
                  required
                  value={editingProduct.price_ojol}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price_ojol: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-xl font-bold text-red-700"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={editingProduct.is_dynamic_price}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, is_dynamic_price: e.target.checked })
                }
              />
              Harga dinamis sesuai ukuran (seperti Kepala Kakap)
            </label>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="flex-1 py-3 bg-stone-200 font-bold rounded-xl"
              >
                Batal
              </button>
              <button type="submit" className="flex-1 py-3 bg-red-700 text-white font-bold rounded-xl">
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PENYESUAIAN HARGA MASSAL (INFLASI / DISKON) */}
      {showBulkPrice && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleApplyBulkPrice} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 text-stone-900">
            <h2 className="text-xl font-bold">Naik / Turun Harga Massal</h2>
            <p className="text-xs text-stone-600">
              Ubah harga Makan/Bungkus sekaligus harga Ojol secara serentak (otomatis dibulatkan ke kelipatan Rp 500 jika memakai persentase).
            </p>

            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Target Kategori Menu</label>
              <select
                value={bulkForm.category}
                onChange={(e) => setBulkForm({ ...bulkForm, category: e.target.value })}
                className="w-full p-3 border border-stone-300 rounded-xl font-semibold"
              >
                <option value="Semua">Semua Menu ({products.length} item)</option>
                <option value="Paket">Kategori Paket</option>
                <option value="Daging">Kategori Daging</option>
                <option value="Ayam">Kategori Ayam</option>
                <option value="Ikan">Kategori Ikan</option>
                <option value="Sayur">Kategori Sayur</option>
                <option value="Minuman">Kategori Minuman</option>
                <option value="Lainnya">Kategori Lainnya</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBulkForm({ ...bulkForm, direction: 'up' })}
                className={`py-2.5 rounded-xl font-bold text-sm border ${
                  bulkForm.direction === 'up'
                    ? 'bg-red-700 text-white border-red-700'
                    : 'bg-white text-stone-700 border-stone-300'
                }`}
              >
                Naikkan Harga (+)
              </button>
              <button
                type="button"
                onClick={() => setBulkForm({ ...bulkForm, direction: 'down' })}
                className={`py-2.5 rounded-xl font-bold text-sm border ${
                  bulkForm.direction === 'down'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-stone-700 border-stone-300'
                }`}
              >
                Turunkan Harga (-)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBulkForm({ ...bulkForm, mode: 'nominal' })}
                className={`py-2 rounded-xl font-bold text-xs border ${
                  bulkForm.mode === 'nominal'
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-100 text-stone-700 border-stone-200'
                }`}
              >
                Nominal Rupiah (Rp)
              </button>
              <button
                type="button"
                onClick={() => setBulkForm({ ...bulkForm, mode: 'percent' })}
                className={`py-2 rounded-xl font-bold text-xs border ${
                  bulkForm.mode === 'percent'
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-100 text-stone-700 border-stone-200'
                }`}
              >
                Persentase (%)
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">
                {bulkForm.mode === 'nominal' ? 'Nominal Perubahan (Rp)' : 'Persentase Perubahan (%)'}
              </label>
              <input
                type="number"
                required
                min={1}
                placeholder={bulkForm.mode === 'nominal' ? 'Contoh: 2000' : 'Contoh: 10'}
                value={bulkForm.value}
                onChange={(e) => setBulkForm({ ...bulkForm, value: e.target.value })}
                className="w-full p-3 border border-stone-300 rounded-xl text-lg font-bold"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBulkPrice(false)}
                className="flex-1 py-3 bg-stone-200 font-bold rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={bulkLoading}
                className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-xl"
              >
                {bulkLoading ? 'Memproses...' : 'Terapkan ke Menu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}