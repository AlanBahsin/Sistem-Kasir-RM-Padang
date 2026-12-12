'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { connectBluetoothPrinter, printReceiptESC } from '@/lib/printer';
import {
  Printer, Plus, Minus, Trash2, Utensils, ShoppingBag,
  Users, Bike, Wallet, LogOut, CheckCircle2, Receipt, History, Ban, MessageSquarePlus
} from 'lucide-react';

interface CartItem {
  product: any;
  quantity: number;
  unitPrice: number;
  bundleGroup: string;
  notes: string;
}

export default function KasirTabletPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [category, setCategory] = useState('Semua');
  const [orderType, setOrderType] = useState<'rames' | 'bungkus' | 'hidang' | 'ojol'>('rames');
  const [tableNumber, setTableNumber] = useState('');
  const [activeBungkus, setActiveBungkus] = useState('Bungkus #1');
  const [bungkusCount, setBungkusCount] = useState(1);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [printerStatus, setPrinterStatus] = useState('Hubungkan Printer');

  // Modal Checkout
  const [showPayModal, setShowPayModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris' | 'transfer'>('cash');
  const [cashTendered, setCashTendered] = useState<number>(0);

  // Modal Meja Hidang Aktif, Riwayat & Void, Pengeluaran Kas, & Blind Closing
  const [openTables, setOpenTables] = useState<any[]>([]);
  const [recentTrxs, setRecentTrxs] = useState<any[]>([]);
  const [activeModal, setActiveModal] = useState<'none' | 'tables' | 'history' | 'expense' | 'closing'>('none');
  const [expForm, setExpForm] = useState({ category: 'Bahan Baku', description: '', amount: '' });
  const [closingForm, setClosingForm] = useState({ initial_cash: '200000', actual_cash: '', notes: '' });

  useEffect(() => {
    const saved = localStorage.getItem('pos_user');
    if (!saved) {
      router.push('/');
      return;
    }
    setUser(JSON.parse(saved));
    fetchProducts();
    fetchOpenTables();
    fetchRecentTrxs();
  }, []);

  const fetchProducts = async () => {
    const res = await api.get('/products');
    setProducts(res.data.data || []);
  };

  const fetchOpenTables = async () => {
    const res = await api.get('/transactions?status=open_table');
    setOpenTables(res.data.data || []);
  };

  const fetchRecentTrxs = async () => {
    const res = await api.get('/transactions?status=paid');
    setRecentTrxs(res.data.data || []);
  };

  const handleConnectPrinter = async () => {
    try {
      const name = await connectBluetoothPrinter();
      setPrinterStatus(name);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const addToCart = (product: any) => {
    if (product.daily_stock <= 0) {
      alert('Stok harian menu ini sudah habis!');
      return;
    }

    let price = orderType === 'ojol' ? product.price_ojol : product.price_dine_in;
    if (product.is_dynamic_price) {
      const custom = prompt(`Masukkan harga ${product.name} sesuai ukuran (Rp):`, String(price));
      if (!custom) return;
      price = Number(custom) || price;
    }

    const group = orderType === 'bungkus' ? activeBungkus : 'Pesanan';

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.product.id === product.id && item.bundleGroup === group && item.unitPrice === price
      );
      if (existingIdx > -1) {
        const updated = [...prev];
        updated[existingIdx].quantity += 1;
        return updated;
      }
      return [...prev, { product, quantity: 1, unitPrice: price, bundleGroup: group, notes: '' }];
    });
  };

  const updateQty = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item, i) => (i === index ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const editItemNote = (index: number) => {
    const current = cart[index].notes;
    const next = prompt(
      `Catatan khusus untuk ${cart[index].product.name} (misal: Kuah dipisah, Sambal ijo banyak, Nasi setengah):`,
      current
    );
    if (next === null) return;
    setCart((prev) =>
      prev.map((item, i) => (i === index ? { ...item, notes: next.trim() } : item))
    );
  };

  const totalAmount = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  const handleProcessOrder = async (isOpenTable = false) => {
    if (cart.length === 0) return;
    if (orderType === 'hidang' && !tableNumber.trim()) {
      alert('Masukkan nomor meja untuk pesanan Hidang!');
      return;
    }

    try {
      const payload = {
        order_type: orderType,
        table_number: orderType === 'hidang' ? tableNumber : '',
        payment_method: isOpenTable ? 'cash' : paymentMethod,
        cash_tendered: isOpenTable ? 0 : cashTendered,
        status: isOpenTable ? 'open_table' : 'paid',
        details: cart.map((c) => ({
          product_id: c.product.id,
          bundle_group: orderType === 'bungkus' ? c.bundleGroup : 'Pesanan',
          quantity: c.quantity,
          unit_price: c.unitPrice,
          notes: c.notes,
        })),
      };

      const res = await api.post('/transactions', payload);
      const trx = res.data.data;

      if (!isOpenTable) {
        await printReceiptESC(trx);
      } else {
        alert(`Meja ${tableNumber} berhasil dicatat! Pelanggan bayar setelah selesai makan.`);
      }

      setCart([]);
      setTableNumber('');
      setBungkusCount(1);
      setActiveBungkus('Bungkus #1');
      setShowPayModal(false);
      setCashTendered(0);
      fetchProducts();
      fetchOpenTables();
      fetchRecentTrxs();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal memproses transaksi');
    }
  };

  const handleSettleTable = async (trx: any) => {
    const method = prompt('Metode bayar (cash / qris / transfer):', 'cash') || 'cash';
    let cash = trx.total_amount;
    if (method === 'cash') {
      const inputCash = prompt(
        `Total Rp ${trx.total_amount.toLocaleString('id-ID')}. Uang diterima (Rp):`,
        String(trx.total_amount)
      );
      if (!inputCash) return;
      cash = Number(inputCash);
    }
    const res = await api.post(`/transactions/${trx.id}/settle`, {
      payment_method: method,
      cash_tendered: cash,
    });
    await printReceiptESC(res.data.data);
    fetchOpenTables();
    fetchRecentTrxs();
  };

  const handleVoidTrx = async (trx: any) => {
    const reason = prompt(`Alasan pembatalan struk ${trx.receipt_number} (wajib diisi untuk audit pemilik):`);
    if (!reason || !reason.trim()) return;
    try {
      await api.post(`/transactions/${trx.id}/void`, { reason });
      alert('Transaksi berhasil dibatalkan & stok telah dikembalikan.');
      fetchProducts();
      fetchRecentTrxs();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Gagal membatalkan transaksi');
    }
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/expenses', {
      category: expForm.category,
      description: expForm.description,
      amount: Number(expForm.amount),
      fund_source: 'laci_kasir',
    });
    alert('Pengeluaran dari laci kasir berhasil dicatat!');
    setExpForm({ category: 'Bahan Baku', description: '', amount: '' });
    setActiveModal('none');
  };

  const submitClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/shift-closing', {
      initial_cash: Number(closingForm.initial_cash),
      actual_cash: Number(closingForm.actual_cash),
      notes: closingForm.notes,
    });
    alert(res.data.message);
    localStorage.clear();
    router.push('/');
  };

  const categories = ['Semua', 'Paket', 'Daging', 'Ayam', 'Ikan', 'Sayur', 'Minuman', 'Lainnya'];
  const filteredProducts = products.filter((p) => category === 'Semua' || p.category === category);

  return (
    <div className="h-screen flex flex-col bg-stone-100 text-stone-900 overflow-hidden select-none">
      {/* Top Navbar Tablet */}
      <header className="bg-red-800 text-white px-4 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <div>
            <div className="font-bold text-base tracking-wide leading-tight">RM. RAMA JUO MASAKAN PADANG</div>
            <div className="text-[11px] text-red-200">Jl. Raya Sukahati No.38, Cibinong, Kab. Bogor</div>
          </div>
          <span className="text-xs bg-red-950 px-3 py-1 rounded-full text-amber-300">
            Kasir: {user?.name}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => { fetchOpenTables(); setActiveModal('tables'); }}
            className="px-3 py-2 bg-amber-500 text-stone-950 font-bold rounded-xl text-xs flex items-center gap-1.5"
          >
            <Users className="w-4 h-4" /> Meja Hidang ({openTables.length})
          </button>
          <button
            onClick={() => { fetchRecentTrxs(); setActiveModal('history'); }}
            className="px-3 py-2 bg-red-700 hover:bg-red-600 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <History className="w-4 h-4" /> Riwayat & Void
          </button>
          <button
            onClick={() => setActiveModal('expense')}
            className="px-3 py-2 bg-red-700 hover:bg-red-600 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Wallet className="w-4 h-4" /> Kas Keluar
          </button>
          <button
            onClick={() => setActiveModal('closing')}
            className="px-3 py-2 bg-red-700 hover:bg-red-600 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Receipt className="w-4 h-4" /> Tutup Shift
          </button>
          <button
            onClick={handleConnectPrinter}
            className="px-3 py-2 bg-stone-900 text-emerald-400 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> {printerStatus}
          </button>
          <button
            onClick={() => { localStorage.clear(); router.push('/'); }}
            className="p-2 bg-red-950 rounded-xl text-red-200"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Split Screen Tablet */}
      <div className="flex-1 flex overflow-hidden">
        {/* KIRI: Daftar Lauk (65%) */}
        <div className="w-[65%] flex flex-col p-4 overflow-hidden">
          <div className="flex gap-2 overflow-x-auto pb-3">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap transition ${
                  category === cat
                    ? 'bg-red-700 text-white shadow'
                    : 'bg-white text-stone-700 hover:bg-stone-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto grid grid-cols-3 gap-3 pr-1">
            {filteredProducts.map((p) => {
              const displayPrice = orderType === 'ojol' ? p.price_ojol : p.price_dine_in;
              return (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 active:scale-95 transition text-left flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start gap-1">
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                        {p.category}
                      </span>
                      <span className={`text-xs font-bold ${p.daily_stock <= 5 ? 'text-red-600' : 'text-stone-500'}`}>
                        Stok: {p.daily_stock}
                      </span>
                    </div>
                    <h3 className="font-bold text-stone-900 text-base mt-2 leading-snug">{p.name}</h3>
                  </div>
                  <div className="mt-3 pt-2 border-t border-stone-100 flex justify-between items-center">
                    <span className="font-extrabold text-red-700 text-base">
                      Rp {displayPrice.toLocaleString('id-ID')}
                    </span>
                    {p.is_dynamic_price && (
                      <span className="text-[10px] bg-stone-800 text-white px-1.5 py-0.5 rounded">Ukuran</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* KANAN: Keranjang & Mode Layanan (35%) */}
        <div className="w-[35%] bg-white border-l border-stone-200 flex flex-col">
          <div className="p-3 bg-stone-50 border-b border-stone-200 grid grid-cols-4 gap-1.5">
            {[
              { id: 'rames', label: 'Rames', icon: Utensils },
              { id: 'bungkus', label: 'Bungkus', icon: ShoppingBag },
              { id: 'hidang', label: 'Hidang', icon: Users },
              { id: 'ojol', label: 'Ojol', icon: Bike },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setOrderType(m.id as any)}
                  className={`py-2.5 rounded-xl flex flex-col items-center gap-1 text-xs font-bold transition ${
                    orderType === m.id
                      ? 'bg-red-700 text-white shadow'
                      : 'bg-white text-stone-700 border border-stone-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {orderType === 'bungkus' && (
            <div className="px-3 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
              <div className="flex gap-1 overflow-x-auto">
                {Array.from({ length: bungkusCount }, (_, i) => `Bungkus #${i + 1}`).map((b) => (
                  <button
                    key={b}
                    onClick={() => setActiveBungkus(b)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${
                      activeBungkus === b ? 'bg-amber-600 text-white' : 'bg-white text-amber-900 border border-amber-300'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  const next = bungkusCount + 1;
                  setBungkusCount(next);
                  setActiveBungkus(`Bungkus #${next}`);
                }}
                className="px-2.5 py-1 bg-stone-900 text-white rounded-lg text-xs font-bold whitespace-nowrap"
              >
                + Bungkus
              </button>
            </div>
          )}

          {orderType === 'hidang' && (
            <div className="px-3 py-2 bg-blue-50 border-b border-blue-200 flex items-center gap-2">
              <span className="text-xs font-bold text-blue-900">Nomor Meja:</span>
              <input
                type="text"
                placeholder="Contoh: 04"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                className="flex-1 px-3 py-1.5 bg-white border border-blue-300 rounded-lg text-sm font-bold text-stone-900"
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {cart.length === 0 ? (
              <div className="h-full flex items-center justify-center text-stone-400 text-sm">
                Sentuh menu lauk di sebelah kiri
              </div>
            ) : (
              cart.map((item, idx) => (
                <div key={idx} className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex-1">
                      {orderType === 'bungkus' && item.bundleGroup !== 'Pesanan' && (
                        <span className="text-[10px] font-bold bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded mr-1.5">
                          {item.bundleGroup}
                        </span>
                      )}
                      <span className="font-bold text-sm text-stone-900">{item.product.name}</span>
                      <div className="text-xs text-stone-600 mt-0.5">
                        Rp {(item.unitPrice * item.quantity).toLocaleString('id-ID')}
                      </div>

                      {/* Tombol & Tampilan Catatan per Item */}
                      {item.notes ? (
                        <button
                          onClick={() => editItemNote(idx)}
                          className="mt-1.5 text-left text-[11px] font-semibold bg-amber-100 text-amber-950 px-2 py-0.5 rounded-md inline-flex items-center gap-1"
                        >
                          <MessageSquarePlus className="w-3 h-3" /> *{item.notes}
                        </button>
                      ) : (
                        <button
                          onClick={() => editItemNote(idx)}
                          className="mt-1 text-[11px] font-semibold text-stone-500 hover:text-red-700 inline-flex items-center gap-1"
                        >
                          <MessageSquarePlus className="w-3 h-3" /> + Catatan (kuah/sambal)
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateQty(idx, -1)}
                        className="w-8 h-8 rounded-lg bg-white border border-stone-300 flex items-center justify-center"
                      >
                        {item.quantity === 1 ? <Trash2 className="w-4 h-4 text-red-600" /> : <Minus className="w-4 h-4" />}
                      </button>
                      <span className="font-bold text-sm w-5 text-center text-stone-900">{item.quantity}</span>
                      <button
                        onClick={() => updateQty(idx, 1)}
                        className="w-8 h-8 rounded-lg bg-red-700 text-white flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 bg-stone-900 text-white">
            <div className="flex justify-between items-center mb-3">
              <span className="text-stone-300 text-sm">Total Tagihan</span>
              <span className="text-2xl font-extrabold text-amber-400">
                Rp {totalAmount.toLocaleString('id-ID')}
              </span>
            </div>

            {orderType === 'hidang' ? (
              <button
                disabled={cart.length === 0}
                onClick={() => handleProcessOrder(true)}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 disabled:bg-stone-700 rounded-2xl font-bold text-base transition"
              >
                Simpan ke Meja (Bayar Nanti)
              </button>
            ) : (
              <button
                disabled={cart.length === 0}
                onClick={() => { setCashTendered(totalAmount); setShowPayModal(true); }}
                className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-700 rounded-2xl font-bold text-base transition"
              >
                Bayar & Cetak Struk
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MODAL PEMBAYARAN */}
      {showPayModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 text-stone-900">
            <h2 className="text-xl font-bold">Pembayaran Pesanan</h2>
            <div className="p-4 bg-stone-100 rounded-2xl flex justify-between items-center">
              <span className="text-stone-700 font-semibold">Total Bayar</span>
              <span className="text-2xl font-extrabold text-red-700">
                Rp {totalAmount.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['cash', 'qris', 'transfer'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`py-3 rounded-xl font-bold uppercase text-sm border ${
                    paymentMethod === m ? 'bg-red-700 text-white border-red-700' : 'border-stone-300 text-stone-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {paymentMethod === 'cash' && (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-stone-600 uppercase">Uang Tunai Diterima</label>
                <input
                  type="number"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(Number(e.target.value))}
                  className="w-full p-3 border border-stone-300 rounded-xl text-xl font-bold text-stone-900"
                />
                <div className="grid grid-cols-4 gap-2">
                  {[totalAmount, 20000, 50000, 100000].map((nom, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCashTendered(nom)}
                      className="py-2 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-bold text-stone-800"
                    >
                      {idx === 0 ? 'Uang Pas' : `${nom / 1000}rb`}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-sm font-bold pt-2 border-t">
                  <span>Kembalian:</span>
                  <span className="text-emerald-700">
                    Rp {Math.max(0, cashTendered - totalAmount).toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowPayModal(false)}
                className="flex-1 py-3.5 bg-stone-200 text-stone-800 font-bold rounded-xl"
              >
                Batal
              </button>
              <button
                disabled={paymentMethod === 'cash' && cashTendered < totalAmount}
                onClick={() => handleProcessOrder(false)}
                className="flex-1 py-3.5 bg-emerald-600 disabled:bg-stone-300 text-white font-bold rounded-xl flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-5 h-5" /> Selesai & Cetak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MEJA HIDANG AKTIF */}
      {activeModal === 'tables' && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 text-stone-900">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">Daftar Meja Hidang (Belum Bayar)</h2>
              <button onClick={() => setActiveModal('none')} className="text-stone-600 font-bold">Tutup</button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {openTables.length === 0 ? (
                <p className="text-stone-500 text-sm text-center py-6">Tidak ada meja aktif</p>
              ) : (
                openTables.map((t) => (
                  <div key={t.id} className="p-4 border border-stone-200 rounded-2xl flex justify-between items-center">
                    <div>
                      <div className="font-bold">Meja {t.table_number} ({t.receipt_number})</div>
                      <div className="text-sm font-bold text-red-700">
                        Total: Rp {t.total_amount.toLocaleString('id-ID')}
                      </div>
                    </div>
                    <button
                      onClick={() => handleSettleTable(t)}
                      className="px-4 py-2.5 bg-emerald-600 text-white font-bold rounded-xl text-sm"
                    >
                      Bayar & Cetak
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL RIWAYAT TRANSAKSI, CETAK ULANG & VOID */}
      {activeModal === 'history' && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-4 text-stone-900">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">Riwayat Transaksi Lunas (Cetak Ulang / Void)</h2>
              <button onClick={() => setActiveModal('none')} className="text-stone-600 font-bold">Tutup</button>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {recentTrxs.length === 0 ? (
                <p className="text-stone-500 text-sm text-center py-6">Belum ada transaksi lunas</p>
              ) : (
                recentTrxs.map((t) => (
                  <div key={t.id} className="p-4 border border-stone-200 rounded-2xl flex justify-between items-center gap-3">
                    <div>
                      <div className="font-bold text-sm">
                        {t.receipt_number} • <span className="uppercase text-red-700">{t.order_type}</span>
                      </div>
                      <div className="text-xs text-stone-600">
                        {new Date(t.created_at).toLocaleString('id-ID')} • {t.payment_method.toUpperCase()}
                      </div>
                      <div className="text-sm font-extrabold text-stone-900 mt-0.5">
                        Rp {t.total_amount.toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => printReceiptESC(t)}
                        className="px-3 py-2 bg-stone-900 text-white font-bold rounded-xl text-xs flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Cetak Ulang
                      </button>
                      <button
                        onClick={() => handleVoidTrx(t)}
                        className="px-3 py-2 bg-red-100 hover:bg-red-200 text-red-700 font-bold rounded-xl text-xs flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" /> Void
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL PENGELUARAN KAS */}
      {activeModal === 'expense' && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <form onSubmit={submitExpense} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 text-stone-900">
            <h2 className="text-xl font-bold">Catat Kas Keluar (Laci Kasir)</h2>
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="w-full p-3 border border-stone-300 rounded-xl"
            >
              <option value="Bahan Baku">Belanja Bahan Baku Dadakan (Cabai, Es Batu, dll)</option>
              <option value="Operasional">Operasional (Gas LPG, Plastik, Sabun)</option>
              <option value="Lainnya">Lainnya</option>
            </select>
            <input
              type="text"
              required
              placeholder="Keterangan (misal: Beli Es Batu 2 Kantong)"
              value={expForm.description}
              onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
              className="w-full p-3 border border-stone-300 rounded-xl"
            />
            <input
              type="number"
              required
              placeholder="Nominal (Rp)"
              value={expForm.amount}
              onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
              className="w-full p-3 border border-stone-300 rounded-xl"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setActiveModal('none')} className="flex-1 py-3 bg-stone-200 rounded-xl font-bold">
                Batal
              </button>
              <button type="submit" className="flex-1 py-3 bg-red-700 text-white rounded-xl font-bold">
                Simpan Pengeluaran
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL BLIND CLOSING (TUTUP KAS BUTA) */}
      {activeModal === 'closing' && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <form onSubmit={submitClosing} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 text-stone-900">
            <h2 className="text-xl font-bold">Tutup Shift Kasir (Blind Closing)</h2>
            <p className="text-xs text-stone-600">
              Hitung seluruh uang tunai fisik di dalam laci kasir. Sistem akan mencocokkannya secara otomatis untuk laporan Pemilik.
            </p>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Modal Awal Laci (Rp)</label>
              <input
                type="number"
                required
                value={closingForm.initial_cash}
                onChange={(e) => setClosingForm({ ...closingForm, initial_cash: e.target.value })}
                className="w-full p-3 border border-stone-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Total Uang Fisik di Laci Sekarang (Rp)</label>
              <input
                type="number"
                required
                placeholder="Masukkan jumlah uang yang dihitung"
                value={closingForm.actual_cash}
                onChange={(e) => setClosingForm({ ...closingForm, actual_cash: e.target.value })}
                className="w-full p-3 border border-stone-300 rounded-xl font-bold"
              />
            </div>
            <input
              type="text"
              placeholder="Catatan shift (opsional)"
              value={closingForm.notes}
              onChange={(e) => setClosingForm({ ...closingForm, notes: e.target.value })}
              className="w-full p-3 border border-stone-300 rounded-xl"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setActiveModal('none')} className="flex-1 py-3 bg-stone-200 rounded-xl font-bold">
                Batal
              </button>
              <button type="submit" className="flex-1 py-3 bg-stone-900 text-white rounded-xl font-bold">
                Kirim Laporan & Logout
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}