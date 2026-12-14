import React from 'react';
import { Download, X } from 'lucide-react';
import { computeBillTotals, computePageTotals, formatMoney, formatNumber } from '../lib/calculations';
import { exportBillToPdf, formatItemDescription } from '../lib/pdfGenerator';
import type { SlipPage, WholesaleBill } from '../types';

interface PdfPreviewModalProps {
  bill: WholesaleBill;
  pages: SlipPage[];
  onClose: () => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({ bill, pages, onClose }) => {
  const sortedPages = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);
  const grand = computeBillTotals(sortedPages);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-[#F1F5F9] w-full max-w-4xl max-h-[92vh] rounded-2xl border border-slate-300 flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Print & PDF Preview</h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
              {sortedPages.length} {sortedPages.length === 1 ? 'Page' : 'Pages'} · {grand.totalItems} items · Qty{' '}
              {grand.totalQuantity} · {formatMoney(grand.grandTotalAmount)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportBillToPdf(bill, sortedPages)}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {sortedPages.map((page, idx) => {
            const pt = computePageTotals(page.items);
            return (
              <div
                key={page.id}
                className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-3xl mx-auto"
              >
                {idx === 0 ? (
                  <div className="space-y-4 pb-5">
                    <div className="flex items-end gap-3">
                      <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                        Party Name:
                      </span>
                      <div className="flex-1 border-b border-slate-400 h-5" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-end gap-3">
                        <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                          Area:
                        </span>
                        <div className="flex-1 border-b border-slate-400 h-5" />
                      </div>
                      <div className="flex items-end gap-3">
                        <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                          Mob:
                        </span>
                        <div className="flex-1 border-b border-slate-400 h-5" />
                      </div>
                    </div>
                    <div className="flex items-end gap-3">
                      <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                        Transport:
                      </span>
                      <div className="flex-1 border-b border-slate-400 h-5" />
                    </div>
                    <div className="text-right text-xs text-slate-500 font-mono-tabular">
                      Page {page.pageNumber} of {sortedPages.length}
                    </div>
                  </div>
                ) : (
                  <div className="text-right text-xs text-slate-500 font-mono-tabular pb-3">
                    Page {page.pageNumber} of {sortedPages.length}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-sm border border-slate-200 border-collapse">
                    <thead>
                      <tr className="bg-slate-900 text-white text-xs">
                        <th className="py-2.5 px-3 text-center font-medium w-16 border-r border-slate-700">Sr. No.</th>
                        <th className="py-2.5 px-3 text-right font-medium w-24 border-r border-slate-700">Rate</th>
                        <th className="py-2.5 px-3 text-left font-medium border-r border-slate-700">Description</th>
                        <th className="py-2.5 px-3 text-right font-medium w-24 border-r border-slate-700">Qty</th>
                        <th className="py-2.5 px-3 text-right font-medium w-32">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {page.items.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-xs text-slate-400">
                            No items on Page {page.pageNumber}
                          </td>
                        </tr>
                      ) : (
                        page.items.map((item) => (
                          <tr key={item.id} className="even:bg-slate-50/70">
                            <td className="py-2 px-3 text-center font-mono-tabular text-xs text-slate-500 border-r border-slate-200">
                              {item.serialNumber}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-tabular text-slate-900 border-r border-slate-200">
                              {formatNumber(item.rate)}
                            </td>
                            <td className="py-2 px-3 text-left text-slate-900 border-r border-slate-200">
                              {formatItemDescription(item.description, item.size)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-tabular text-slate-800 border-r border-slate-200">
                              {item.quantity}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-tabular font-medium text-slate-900">
                              {formatMoney(item.total)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-300 font-semibold text-slate-900">
                        <td className="py-2.5 px-3 border-r border-slate-200" />
                        <td className="py-2.5 px-3 border-r border-slate-200" />
                        <td className="py-2.5 px-3 text-left text-xs border-r border-slate-200">
                          Page {page.pageNumber} Total
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular text-sm border-r border-slate-200">
                          {pt.pageQuantity}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular text-sm">
                          {formatMoney(pt.pageAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })}

          {sortedPages.length > 1 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-3xl mx-auto">
              <h3 className="font-display text-base font-bold text-slate-900 mb-3">
                Grand Total (All Pages)
              </h3>
              <table className="w-full text-sm border border-slate-200 border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-xs">
                    <th className="py-2.5 px-3 text-left font-medium border-r border-slate-700">Page</th>
                    <th className="py-2.5 px-3 text-right font-medium w-32 border-r border-slate-700">Total Qty</th>
                    <th className="py-2.5 px-3 text-right font-medium w-36">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedPages.map((p) => {
                    const pt = computePageTotals(p.items);
                    return (
                      <tr key={p.id}>
                        <td className="py-2 px-3 text-slate-900 border-r border-slate-200">
                          Page {p.pageNumber}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-slate-900 border-r border-slate-200">
                          {pt.pageQuantity}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-medium text-slate-900">
                          {formatMoney(pt.pageAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-900 text-white font-semibold">
                    <td className="py-3 px-3 border-r border-slate-700">
                      GRAND TOTAL ({sortedPages.length} Pages)
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular border-r border-slate-700">
                      {grand.totalQuantity}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-base">
                      {formatMoney(grand.grandTotalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
