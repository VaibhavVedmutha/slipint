import React from 'react';
import { AlertCircle, Download, FileText, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { formatMoney } from '../lib/calculations';
import { formatSlipTimestamp } from '../lib/localStore';
import type { WholesaleBill } from '../types';

interface PreviousSlipsViewProps {
  bills: WholesaleBill[];
  activeBillId: string;
  onOpenBill: (bill: WholesaleBill) => void;
  onNewSlip: () => void;
  onDownloadPdf: (bill: WholesaleBill) => void;
  onDeleteBill: (billId: string) => void;
}

export const PreviousSlipsView: React.FC<PreviousSlipsViewProps> = ({
  bills,
  activeBillId,
  onOpenBill,
  onNewSlip,
  onDownloadPdf,
  onDeleteBill,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Previous Slips</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {bills.length} {bills.length === 1 ? 'slip' : 'slips'} saved locally on this tablet. Tap any slip to open and edit.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewSlip}
          className="inline-flex items-center gap-2 px-5 min-h-[48px] text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Slip
        </button>
      </div>

      {bills.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <FileText className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <p className="text-base font-semibold text-slate-900">No slips yet</p>
          <p className="text-sm text-slate-500 mt-1">
            Tap New Slip to scan or enter your first handwritten order slip.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bills.map((bill, idx) => {
            const isCurrent = bill.id === activeBillId;
            const previewItems = bill.pages
              .flatMap((p) => p.items)
              .map((it) => it.description)
              .filter(Boolean)
              .slice(0, 4)
              .join(', ');

            return (
              <div
                key={bill.id}
                className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isCurrent ? 'border-indigo-400 bg-indigo-50/20' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenBill(bill)}
                  className="text-left space-y-2 w-full"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold text-slate-900">
                      {formatSlipTimestamp(bill.updatedAt) || `Slip ${bills.length - idx}`}
                    </span>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-indigo-700">Open Now</span>
                    )}
                  </div>

                  <div className="text-sm text-slate-600 font-mono-tabular">
                    {bill.pageCount} {bill.pageCount === 1 ? 'Page' : 'Pages'} · {bill.totalItems} items · Qty{' '}
                    {bill.totalQuantity}
                  </div>

                  <div className="text-xs text-slate-500 truncate">
                    {previewItems || 'Empty slip — tap to scan photo'}
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-lg font-bold text-slate-900">
                      {formatMoney(bill.grandTotalAmount)}
                    </span>
                    {bill.unresolvedClarifications > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                        <AlertCircle className="w-4 h-4" />
                        {bill.unresolvedClarifications} to confirm
                      </span>
                    )}
                  </div>
                </button>

                <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBill(bill)}
                    className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-3 text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                  >
                    <FolderOpen className="w-4 h-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadPdf(bill)}
                    className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-3 text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBill(bill.id)}
                    aria-label="Delete slip"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
