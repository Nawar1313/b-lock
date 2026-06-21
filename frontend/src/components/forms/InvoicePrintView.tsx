import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatDateTime, formatMoney } from '@/utils/format';
import type { Invoice } from '@/types';

interface Props {
  invoice: Invoice;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
}

/**
 * Print-only invoice receipt. Hidden during normal page rendering and
 * revealed only via the @media print rule in globals.css. The print
 * button just calls window.print() — the browser handles the rest.
 *
 * The QR encodes a compact payload that another system (e.g. an
 * accountant's phone) can scan to verify the invoice number, total and
 * date — useful when the customer keeps a physical copy.
 */
export function InvoicePrintView({ invoice, storeName, storeAddress, storePhone }: Props) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const payload = JSON.stringify({
      code: invoice.code,
      total: invoice.total,
      issued: invoice.issued_at,
      store: storeName,
    });
    QRCode.toDataURL(payload, { width: 140, margin: 0, color: { dark: '#000000', light: '#ffffff' } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [invoice, storeName]);

  return (
    <div className="print-area">
      {/* Header strip with store branding */}
      <div style={{
        textAlign: 'center',
        borderBottom: '3px double #000',
        paddingBottom: 16,
        marginBottom: 18,
      }}>
        {/* "B" tile as logo placeholder. Replace with <img src={...} /> once
            the store_logo setting is wired. */}
        <div style={{
          display: 'inline-flex',
          width: 56, height: 56,
          alignItems: 'center', justifyContent: 'center',
          background: '#000', color: '#fff',
          borderRadius: 14,
          fontSize: 26, fontWeight: 800,
          marginBottom: 8,
          fontFamily: '"Space Grotesk", "Noto Kufi Arabic", sans-serif',
        }}>B</div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{storeName || 'Block بقالة'}</h1>
        {storeAddress && <div style={{ fontSize: 12, marginTop: 2 }}>{storeAddress}</div>}
        {storePhone && <div style={{ fontSize: 12, direction: 'ltr', display: 'inline-block', marginTop: 2 }}>{storePhone}</div>}
      </div>

      {/* Meta */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 18,
        fontSize: 13,
        gap: 20,
      }}>
        <div style={{ flex: 1 }}>
          <div style={{ marginBottom: 6 }}>
            <strong>رقم الفاتورة: </strong>
            <span style={{ direction: 'ltr', display: 'inline-block', fontFamily: '"Space Grotesk", "Noto Kufi Arabic", monospace' }}>{invoice.code}</span>
          </div>
          <div style={{ marginBottom: 6 }}>
            <strong>التاريخ: </strong>
            {formatDateTime(invoice.issued_at)}
          </div>
          <div>
            <strong>العميل: </strong>{invoice.customer}
          </div>
        </div>
        {qrDataUrl && (
          <div style={{ textAlign: 'center' }}>
            <img src={qrDataUrl} alt="QR" style={{ width: 90, height: 90, display: 'block' }} />
            <div style={{ fontSize: 9, color: '#555', marginTop: 4 }}>امسح للتحقق</div>
          </div>
        )}
      </div>

      {/* Items */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 8 }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #000' }}>
            <th style={{ textAlign: 'right', padding: '8px 6px' }}>المنتج</th>
            <th style={{ textAlign: 'center', padding: '8px 6px', width: 60 }}>الكمية</th>
            <th style={{ textAlign: 'center', padding: '8px 6px', width: 90 }}>السعر</th>
            <th style={{ textAlign: 'left', padding: '8px 6px', width: 100 }}>الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items?.map((it) => (
            <tr key={it.id} style={{ borderBottom: '1px dashed #999' }}>
              <td style={{ padding: '8px 6px' }}>{it.product?.name || `#${it.product_id}`}</td>
              <td style={{ padding: '8px 6px', textAlign: 'center' }}>{it.qty}</td>
              <td style={{ padding: '8px 6px', textAlign: 'center' }}>{it.unit_price.toFixed(2)}</td>
              <td style={{ padding: '8px 6px', textAlign: 'left' }}>{it.line_total.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals box */}
      <div style={{
        marginTop: 18,
        fontSize: 13,
        background: '#f3f3f3',
        padding: 14,
        borderRadius: 8,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span>المجموع الفرعي:</span>
          <span style={{ fontFamily: '"Space Grotesk", "Noto Kufi Arabic", monospace' }}>{invoice.subtotal.toFixed(2)} ر.س</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span>الضريبة (15%):</span>
          <span style={{ fontFamily: '"Space Grotesk", "Noto Kufi Arabic", monospace' }}>{invoice.tax.toFixed(2)} ر.س</span>
        </div>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          borderTop: '2px solid #000',
          marginTop: 10,
          paddingTop: 10,
          fontWeight: 'bold',
          fontSize: 17,
        }}>
          <span>الإجمالي:</span>
          <span style={{ fontFamily: '"Space Grotesk", "Noto Kufi Arabic", monospace' }}>{formatMoney(invoice.total)}</span>
        </div>
      </div>

      <div style={{
        marginTop: 32,
        textAlign: 'center',
        fontSize: 11,
        color: '#555',
        borderTop: '1px dashed #999',
        paddingTop: 16,
      }}>
        <div style={{ fontWeight: 600, fontSize: 12, color: '#000' }}>شكراً لتسوقكم معنا</div>
        <div style={{ marginTop: 4 }}>نتمنى لكم يوماً سعيداً</div>
      </div>
    </div>
  );
}
