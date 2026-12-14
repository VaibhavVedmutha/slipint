import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { computeBillTotals, computePageTotals, formatNumber } from './calculations';
import type { SlipPage, WholesaleBill } from '../types';

function pdfCurrency(amount: number): string {
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  return `Rs. ${formatted}`;
}

export function formatItemDescription(description: string, size?: string): string {
  const d = (description || '').trim();
  const s = (size || '').trim();
  if (!d && !s) return '—';
  if (s && !d.toLowerCase().includes(s.toLowerCase())) {
    return `${d} ${s}`.trim();
  }
  return d || s;
}

export function exportBillToPdf(bill: WholesaleBill, pages: SlipPage[]): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const sortedPages = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);
  const grand = computeBillTotals(sortedPages);

  sortedPages.forEach((slipPage, idx) => {
    if (idx > 0) {
      doc.addPage();
    }

    const pt = computePageTotals(slipPage.items);
    let tableStartY = 18;

    if (idx === 0) {
      // Blank handwritten fill-in header ONLY: Party Name, Area, Mob, Transport
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);

      // Row 1: Party Name
      const y1 = 18;
      doc.text('Party Name:', marginX, y1);
      doc.line(marginX + 24, y1 + 1, pageWidth - marginX, y1 + 1);

      // Row 2: Area + Mob
      const y2 = 28;
      const midX = marginX + contentWidth * 0.54;
      doc.text('Area:', marginX, y2);
      doc.line(marginX + 12, y2 + 1, midX - 6, y2 + 1);

      doc.text('Mob:', midX, y2);
      doc.line(midX + 12, y2 + 1, pageWidth - marginX, y2 + 1);

      // Row 3: Transport
      const y3 = 38;
      doc.text('Transport:', marginX, y3);
      doc.line(marginX + 21, y3 + 1, pageWidth - marginX, y3 + 1);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Page ${slipPage.pageNumber} of ${sortedPages.length}`, pageWidth - marginX, 45, {
        align: 'right',
      });

      tableStartY = 48;
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(`Page ${slipPage.pageNumber} of ${sortedPages.length}`, pageWidth - marginX, 14, {
        align: 'right',
      });
      tableStartY = 18;
    }

    const headRow = ['Sr. No.', 'Rate', 'Description', 'Qty', 'Total'];

    const bodyRows = slipPage.items.map((item) => [
      String(item.serialNumber),
      formatNumber(item.rate),
      formatItemDescription(item.description, item.size),
      String(item.quantity),
      pdfCurrency(item.total),
    ]);

    const footRow = [
      '',
      '',
      `Page ${slipPage.pageNumber} Total`,
      String(pt.pageQuantity),
      pdfCurrency(pt.pageAmount),
    ];

    autoTable(doc, {
      startY: tableStartY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      head: [headRow],
      body: bodyRows.length > 0 ? bodyRows : [['', '', 'No items on this page', '0', 'Rs. 0']],
      foot: [footRow],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 9.5,
        cellPadding: 3,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 9,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 9.5,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 16 },
        1: { halign: 'right', cellWidth: 26 },
        2: { halign: 'left' },
        3: { halign: 'right', cellWidth: 24 },
        4: { halign: 'right', cellWidth: 36 },
      },
    });
  });

  // Grand Total at the end of the slip when there are multiple pages
  if (sortedPages.length > 1) {
    const lastTableEnd =
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120;
    const estimatedHeight = 30 + sortedPages.length * 9 + 18;
    let summaryStartY = lastTableEnd + 12;

    if (summaryStartY + estimatedHeight > pageHeight - 16) {
      doc.addPage();
      summaryStartY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Grand Total (All Pages)', marginX, summaryStartY);

    const summaryRows = sortedPages.map((p) => {
      const pt = computePageTotals(p.items);
      return [`Page ${p.pageNumber}`, String(pt.pageQuantity), pdfCurrency(pt.pageAmount)];
    });

    autoTable(doc, {
      startY: summaryStartY + 4,
      margin: { left: marginX, right: marginX, bottom: 18 },
      head: [['Page', 'Total Qty', 'Total']],
      body: summaryRows,
      foot: [
        [
          `GRAND TOTAL (${sortedPages.length} Pages)`,
          String(grand.totalQuantity),
          pdfCurrency(grand.grandTotalAmount),
        ],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 9.5,
        cellPadding: 3,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      footStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 10,
      },
      columnStyles: {
        0: { halign: 'left' },
        1: { halign: 'right', cellWidth: 36 },
        2: { halign: 'right', cellWidth: 44 },
      },
    });
  }

  const stamp = bill.createdAt ? bill.createdAt.slice(0, 10) : 'slip';
  doc.save(`wholesale_slip_${stamp}.pdf`);
}
