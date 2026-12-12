// Utilitas Cetak Struk Termal ESC/POS via Web Bluetooth (Tablet Chrome) & Fallback Browser Print
let bluetoothDevice: any = null;
let printCharacteristic: any = null;

export async function connectBluetoothPrinter(): Promise<string> {
  if (typeof navigator === 'undefined' || !(navigator as any).bluetooth) {
    throw new Error('Browser ini tidak mendukung Web Bluetooth. Gunakan Google Chrome di Tablet Android.');
  }

  bluetoothDevice = await (navigator as any).bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb'],
  });

  const server = await bluetoothDevice.gatt.connect();
  const service = await server.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
  const characteristics = await service.getCharacteristics();
  printCharacteristic = characteristics.find((c: any) => c.properties.write || c.properties.writeWithoutResponse);

  return bluetoothDevice.name || 'Printer iWare Terhubung';
}

export async function printReceiptESC(trx: any) {
  const escLines: string[] = [
    '\x1B\x40', // Init printer
    '\x1B\x61\x01', // Align Center
    '\x1B\x45\x01RM. RAMA JUO\nMASAKAN PADANG\x1B\x45\x00\n',
    'Jl. Raya Sukahati No.38, Sukahati\n',
    'Kec. Cibinong, Kab. Bogor\n',
    'Jawa Barat 16913\n',
    '--------------------------------\n',
    '\x1B\x61\x00', // Align Left
    `No   : ${trx.receipt_number}\n`,
    `Mode : ${trx.order_type.toUpperCase()} ${trx.table_number ? '(Meja ' + trx.table_number + ')' : ''}\n`,
    `Kasir: ${trx.kasir?.name || 'Kasir'}\n`,
    `Tgl  : ${new Date(trx.created_at).toLocaleString('id-ID')}\n`,
    '--------------------------------\n',
  ];

  const plainLines: string[] = [
    '       RM. RAMA JUO\n',
    '      MASAKAN PADANG\n',
    'Jl. Raya Sukahati No.38, Sukahati\n',
    '   Kec. Cibinong, Kab. Bogor\n',
    '       Jawa Barat 16913\n',
    '--------------------------------\n',
    `No   : ${trx.receipt_number}\n`,
    `Mode : ${trx.order_type.toUpperCase()} ${trx.table_number ? '(Meja ' + trx.table_number + ')' : ''}\n`,
    `Kasir: ${trx.kasir?.name || 'Kasir'}\n`,
    `Tgl  : ${new Date(trx.created_at).toLocaleString('id-ID')}\n`,
    '--------------------------------\n',
  ];

  // Kelompokkan berdasarkan BundleGroup (misal Bungkus #1, Bungkus #2)
  const grouped: Record<string, any[]> = {};
  (trx.details || []).forEach((d: any) => {
    const key = d.bundle_group || 'Pesanan';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(d);
  });

  Object.entries(grouped).forEach(([group, items]) => {
    if (group !== 'Pesanan') {
      escLines.push(`\x1B\x45\x01[${group}]\x1B\x45\x00\n`);
      plainLines.push(`[${group}]\n`);
    }
    items.forEach((item: any) => {
      const name = item.product?.name || 'Menu';
      const sub = (item.unit_price * item.quantity).toLocaleString('id-ID');
      const itemBlock =
        `${name}\n` +
        `  ${item.quantity} x ${item.unit_price.toLocaleString('id-ID')} = Rp ${sub}\n` +
        (item.notes ? `  *${item.notes}\n` : '');
      escLines.push(itemBlock);
      plainLines.push(itemBlock);
    });
  });

  escLines.push('--------------------------------\n');
  escLines.push(`\x1B\x45\x01TOTAL   : Rp ${trx.total_amount.toLocaleString('id-ID')}\x1B\x45\x00\n`);
  escLines.push(`METODE  : ${trx.payment_method.toUpperCase()}\n`);

  plainLines.push('--------------------------------\n');
  plainLines.push(`TOTAL   : Rp ${trx.total_amount.toLocaleString('id-ID')}\n`);
  plainLines.push(`METODE  : ${trx.payment_method.toUpperCase()}\n`);

  if (trx.payment_method === 'cash') {
    const cashBlock =
      `TUNAI   : Rp ${(trx.cash_tendered || 0).toLocaleString('id-ID')}\n` +
      `KEMBALI : Rp ${(trx.change_amount || 0).toLocaleString('id-ID')}\n`;
    escLines.push(cashBlock);
    plainLines.push(cashBlock);
  }

  escLines.push('--------------------------------\n');
  escLines.push('\x1B\x61\x01Terima Kasih - Salamaik Makan!\n\n\n\n');

  plainLines.push('--------------------------------\n');
  plainLines.push(' Terima Kasih - Salamaik Makan!\n');

  if (printCharacteristic) {
    const encoder = new TextEncoder();
    const data = encoder.encode(escLines.join(''));
    // Kirim per chunk 100 byte agar buffer Bluetooth printer iWare tidak penuh
    for (let i = 0; i < data.length; i += 100) {
      await printCharacteristic.writeValue(data.slice(i, i + 100));
    }
  } else {
    const win = window.open('', '_blank', 'width=320,height=600');
    if (win) {
      win.document.write(`
        <html>
          <head>
            <title>Struk ${trx.receipt_number}</title>
            <style>
              @page { margin: 4mm; }
              body { font-family: 'Courier New', monospace; font-size: 12px; width: 58mm; margin: 0 auto; color: #000; }
              pre { white-space: pre-wrap; margin: 0; line-height: 1.35; }
            </style>
          </head>
          <body><pre>${plainLines.join('')}</pre></body>
        </html>
      `);
      win.document.close();
      win.print();
      win.close();
    }
  }
}