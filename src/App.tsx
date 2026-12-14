import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  Contrast,
  Download,
  Eye,
  FilePlus2,
  GraduationCap,
  HelpCircle,
  History,
  ImagePlus,
  Loader2,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LearnAiView } from './components/LearnAiView';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { PreviousSlipsView } from './components/PreviousSlipsView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import {
  extractHandwrittenSlip,
  prepareSlipImageFromFile,
  prepareTrainingPhotoFromDataUrl,
  recheckSlipField,
} from './lib/apiClient';
import {
  computeBillTotals,
  computePageTotals,
  formatMoney,
  generateSafeId,
  parseQuantityNotation,
  recalculateItem,
} from './lib/calculations';
import {
  createBlankBill,
  createBlankPage,
  loadBills,
  loadDictionary,
  loadTrainingPhotos,
  recomputeBill,
  saveBills,
  saveDictionary,
  saveTrainingPhotos,
} from './lib/localStore';
import { exportBillToPdf, formatItemDescription } from './lib/pdfGenerator';
import type {
  DictionaryFieldType,
  HandwritingTerm,
  SlipClarification,
  SlipLineItem,
  SlipPage,
  TrainingPhoto,
  WholesaleBill,
} from './types';

type SideSection = 'slip' | 'previous' | 'learn';

export default function App() {
  const [section, setSection] = useState<SideSection>('slip');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dictionary, setDictionary] = useState<HandwritingTerm[]>(() => loadDictionary());
  const [trainingPhotos, setTrainingPhotos] = useState<TrainingPhoto[]>(() => loadTrainingPhotos());
  const [bills, setBills] = useState<WholesaleBill[]>(() => {
    const stored = loadBills();
    if (stored.length > 0) return stored;
    const initial = createBlankBill();
    saveBills([initial]);
    return [initial];
  });

  const [activeBillId, setActiveBillId] = useState<string>(() => {
    const stored = loadBills();
    return stored[0]?.id ?? '';
  });

  const activeBill = useMemo(() => {
    return bills.find((b) => b.id === activeBillId) || bills[0];
  }, [bills, activeBillId]);

  const [selectedPageId, setSelectedPageId] = useState<string>(() => activeBill?.pages[0]?.id ?? '');
  const activePage = useMemo(() => {
    if (!activeBill) return null;
    return activeBill.pages.find((p) => p.id === selectedPageId) || activeBill.pages[0] || null;
  }, [activeBill, selectedPageId]);

  useEffect(() => {
    if (activeBill && (!activePage || !activeBill.pages.some((p) => p.id === selectedPageId))) {
      setSelectedPageId(activeBill.pages[0]?.id ?? '');
    }
  }, [activeBill, activePage, selectedPageId]);

  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);

  // Image viewer state
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [highContrast, setHighContrast] = useState(false);

  // Scanning state
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [userHint, setUserHint] = useState('');
  const [appliedTerms, setAppliedTerms] = useState<string[]>([]);

  // Clarifications state
  const [clarInputs, setClarInputs] = useState<Record<string, string>>({});
  const [clarLearn, setClarLearn] = useState<Record<string, boolean>>({});
  const [recheckingId, setRecheckingId] = useState<string | null>(null);
  const [highlightSerial, setHighlightSerial] = useState<number | null>(null);

  // Save current slip photo as training reference modal
  const [savePhotoModalOpen, setSavePhotoModalOpen] = useState(false);
  const [savePhotoLabel, setSavePhotoLabel] = useState('');
  const [savedPhotoToast, setSavedPhotoToast] = useState(false);

  // Roomy tablet Edit Row modal state
  const [editingRow, setEditingRow] = useState<SlipLineItem | null>(null);
  const [editRate, setEditRate] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editQty, setEditQty] = useState('');

  // Teach word modal from row
  const [teachRow, setTeachRow] = useState<SlipLineItem | null>(null);
  const [teachRaw, setTeachRaw] = useState('');
  const [teachClean, setTeachClean] = useState('');

  // Hidden inputs: current-page vs auto-append-next-page capture!
  const currentCameraRef = useRef<HTMLInputElement | null>(null);
  const currentUploadRef = useRef<HTMLInputElement | null>(null);
  const nextPageCameraRef = useRef<HTMLInputElement | null>(null);
  const nextPageUploadRef = useRef<HTMLInputElement | null>(null);

  const mutateActiveBill = (updater: (bill: WholesaleBill) => WholesaleBill) => {
    setBills((prev) => {
      const targetId = activeBill?.id;
      const next = prev.map((b) => (b.id === targetId ? recomputeBill(updater(b)) : b));
      saveBills(next);
      return next;
    });
  };

  const mutateActivePage = (updater: (page: SlipPage) => SlipPage) => {
    if (!activePage) return;
    mutateActiveBill((bill) => ({
      ...bill,
      pages: bill.pages.map((p) => (p.id === activePage.id ? updater(p) : p)),
    }));
  };

  const handleAddTerm = (input: {
    rawText: string;
    normalizedValue: string;
    fieldType: DictionaryFieldType;
    notes: string;
  }) => {
    setDictionary((prev) => {
      const existingIdx = prev.findIndex(
        (t) =>
          t.rawText.toLowerCase() === input.rawText.toLowerCase() &&
          t.fieldType === input.fieldType
      );
      let next: HandwritingTerm[];
      if (existingIdx !== -1) {
        next = prev.map((t, idx) => (idx === existingIdx ? { ...t, ...input } : t));
      } else {
        const entry: HandwritingTerm = {
          id: generateSafeId('term'),
          rawText: input.rawText,
          normalizedValue: input.normalizedValue,
          fieldType: input.fieldType,
          notes: input.notes,
          createdAt: new Date().toISOString(),
        };
        next = [entry, ...prev];
      }
      saveDictionary(next);
      return next;
    });
  };

  const handleDeleteTerm = (id: string) => {
    setDictionary((prev) => {
      const next = prev.filter((t) => t.id !== id);
      saveDictionary(next);
      return next;
    });
  };

  const handleAddTrainingPhoto = (input: { imageDataUrl: string; mimeType: string; label: string }) => {
    const entry: TrainingPhoto = {
      id: generateSafeId('photo'),
      imageDataUrl: input.imageDataUrl,
      mimeType: input.mimeType,
      label: input.label,
      createdAt: new Date().toISOString(),
    };
    setTrainingPhotos((prev) => {
      const next = [entry, ...prev];
      saveTrainingPhotos(next);
      return next;
    });
  };

  const handleUpdateTrainingPhotoLabel = (id: string, label: string) => {
    setTrainingPhotos((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, label } : p));
      saveTrainingPhotos(next);
      return next;
    });
  };

  const handleDeleteTrainingPhoto = (id: string) => {
    setTrainingPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveTrainingPhotos(next);
      return next;
    });
  };

  // Side menu option 1: New Slip
  const handleNewSlip = () => {
    // If active slip is already completely blank and has 1 page, reuse it cleanly
    const activeIsEmpty =
      activeBill &&
      activeBill.pages.length === 1 &&
      activeBill.pages[0].items.length === 0 &&
      !activeBill.pages[0].localImageUrl;

    if (!activeIsEmpty) {
      const fresh = createBlankBill();
      const next = [fresh, ...bills];
      setBills(next);
      saveBills(next);
      setActiveBillId(fresh.id);
      setSelectedPageId(fresh.pages[0].id);
    }

    setSection('slip');
    setMobileMenuOpen(false);
    setZoom(1);
    setRotation(0);
    setScanError(null);
    setAppliedTerms([]);
  };

  const handleDeleteBill = (billId: string) => {
    setBills((prev) => {
      let next = prev.filter((b) => b.id !== billId);
      if (next.length === 0) {
        next = [createBlankBill()];
      }
      saveBills(next);
      if (billId === activeBill?.id) {
        setActiveBillId(next[0].id);
        setSelectedPageId(next[0].pages[0].id);
      }
      return next;
    });
  };

  const runExtractionOnPrepared = async (
    prepared: { dataUrl: string; base64: string; mimeType: string },
    targetPageId: string,
    targetPageNumber: number,
    hintOverride?: string
  ) => {
    const result = await extractHandwrittenSlip({
      imageBase64: prepared.base64,
      mimeType: prepared.mimeType,
      dictionaryEntries: dictionary,
      trainingPhotos,
      pageNumber: targetPageNumber,
      userHint: hintOverride ?? userHint,
    });

    const mappedItems: SlipLineItem[] = (result.items || []).map((raw, idx) => {
      const mergedDesc = formatItemDescription(raw.description || '', raw.size || '');
      const cleanDesc = mergedDesc === '—' ? '' : mergedDesc;
      const qtyNum = Number(raw.quantity) || parseQuantityNotation(raw.rawQuantity || '').quantity;
      return recalculateItem({
        id: generateSafeId(`row${idx + 1}`),
        serialNumber: idx + 1,
        rate: Number(raw.rate) || 0,
        description: cleanDesc,
        rawDescription: raw.rawDescription || cleanDesc,
        size: '',
        quantity: qtyNum,
        rawQuantity: qtyNum > 0 ? String(qtyNum) : '',
        total: 0,
        confidence: raw.confidence || 'high',
        uncertaintyNote: raw.uncertaintyNote || '',
        dittoFromPrevious: Boolean(raw.dittoFromPrevious),
      });
    });

    const mappedClars: SlipClarification[] = (result.clarifications || [])
      .filter((c) => Number(c.rowSerial) >= 1)
      .map((c, idx) => ({
        id: generateSafeId(`clar${idx + 1}`),
        rowSerial: Number(c.rowSerial),
        field: c.field || 'description',
        rawHandwriting: c.rawHandwriting || '',
        currentGuess: c.currentGuess || '',
        question: c.question || 'Please confirm this handwritten item.',
        suggestions: Array.isArray(c.suggestions) ? c.suggestions : [],
        resolved: false,
        resolvedValue: '',
        learnedTermSaved: false,
      }));

    setAppliedTerms(result.appliedLearnedTerms || []);

    mutateActiveBill((bill) => ({
      ...bill,
      pages: bill.pages.map((p) =>
        p.id === targetPageId
          ? {
              ...p,
              items: mappedItems,
              clarifications: mappedClars,
              localImageUrl: prepared.dataUrl,
              localImageBase64: prepared.base64,
              localImageMimeType: prepared.mimeType,
            }
          : p
      ),
    }));
  };

  /**
   * Handles 1 or multiple slip photos.
   * When `appendMode` is true (e.g., "+ Scan Next Page"), automatically creates a new page first
   * if the current page already has items or an image.
   */
  const handleFilesSelected = async (files: FileList | null, appendMode: boolean) => {
    if (!files || files.length === 0 || !activeBill || !activePage) return;
    setScanning(true);
    setScanError(null);
    try {
      const fileArray = Array.from(files);
      let currentPageId = activePage.id;
      let currentPageNum = activePage.pageNumber;
      let nextPageCount = activeBill.pages.length;

      const currentHasContent = activePage.items.length > 0 || Boolean(activePage.localImageUrl);

      for (let i = 0; i < fileArray.length; i++) {
        const file = fileArray[i];
        const shouldCreateNewPage = (appendMode && currentHasContent && i === 0) || i > 0;

        if (shouldCreateNewPage) {
          nextPageCount += 1;
          const createdPage = createBlankPage(nextPageCount);
          currentPageId = createdPage.id;
          currentPageNum = createdPage.pageNumber;
          mutateActiveBill((b) => ({ ...b, pages: [...b.pages, createdPage] }));
          setSelectedPageId(createdPage.id);
          setZoom(1);
          setRotation(0);
        }

        setScanStatus(
          `Reading Page ${currentPageNum}${
            fileArray.length > 1 ? ` (${i + 1} of ${fileArray.length})` : ''
          }...`
        );

        const prepared = await prepareSlipImageFromFile(file);
        await runExtractionOnPrepared(prepared, currentPageId, currentPageNum);
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not read handwritten slip.');
    } finally {
      setScanning(false);
      setScanStatus('');
      if (currentCameraRef.current) currentCameraRef.current.value = '';
      if (currentUploadRef.current) currentUploadRef.current.value = '';
      if (nextPageCameraRef.current) nextPageCameraRef.current.value = '';
      if (nextPageUploadRef.current) nextPageUploadRef.current.value = '';
    }
  };

  const handleRescanWithHint = async () => {
    if (!activePage?.localImageBase64) return;
    setScanning(true);
    setScanError(null);
    setScanStatus(`Re-reading Page ${activePage.pageNumber}...`);
    try {
      await runExtractionOnPrepared(
        {
          dataUrl: activePage.localImageUrl || '',
          base64: activePage.localImageBase64,
          mimeType: activePage.localImageMimeType || 'image/jpeg',
        },
        activePage.id,
        activePage.pageNumber,
        userHint
      );
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Re-scan failed.');
    } finally {
      setScanning(false);
      setScanStatus('');
    }
  };

  const handleOpenSaveSlipAsTraining = () => {
    if (!activePage?.localImageUrl) return;
    const summaryPairs = activePage.items
      .filter((i) => i.description.trim())
      .map((i) =>
        i.rawDescription && i.rawDescription !== '—' && i.rawDescription !== i.description
          ? `"${i.rawDescription}" = ${i.description}`
          : `${i.serialNumber}. ${i.rate} ${formatItemDescription(i.description, i.size)} Qty ${i.quantity}`
      )
      .slice(0, 12)
      .join('; ');
    setSavePhotoLabel(summaryPairs || '');
    setSavePhotoModalOpen(true);
  };

  const handleConfirmSaveSlipAsTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePage?.localImageUrl || !savePhotoLabel.trim()) return;
    const compact = await prepareTrainingPhotoFromDataUrl(activePage.localImageUrl);
    handleAddTrainingPhoto({
      imageDataUrl: compact.dataUrl,
      mimeType: compact.mimeType,
      label: savePhotoLabel.trim(),
    });
    setSavePhotoModalOpen(false);
    setSavedPhotoToast(true);
    setTimeout(() => setSavedPhotoToast(false), 2600);
  };

  const handleResolveClarification = (clar: SlipClarification, valueOverride?: string) => {
    if (!activePage) return;
    const confirmed = (valueOverride ?? clarInputs[clar.id] ?? clar.currentGuess).trim();
    if (!confirmed) return;

    const shouldLearn = clarLearn[clar.id] !== false;

    mutateActivePage((p) => {
      const nextItems = [...p.items];
      const idx = nextItems.findIndex((it) => it.serialNumber === clar.rowSerial);
      if (idx !== -1) {
        const row = { ...nextItems[idx] };
        if (clar.field === 'description') {
          const oldDesc = row.description;
          row.description = confirmed;
          row.confidence = 'high';
          row.uncertaintyNote = '';
          nextItems[idx] = recalculateItem(row);
          for (let j = idx + 1; j < nextItems.length; j++) {
            if (nextItems[j].dittoFromPrevious && nextItems[j].description === oldDesc) {
              nextItems[j] = recalculateItem({
                ...nextItems[j],
                description: confirmed,
                confidence: 'high',
                uncertaintyNote: '',
              });
            } else {
              break;
            }
          }
        } else if (clar.field === 'rate') {
          const num = parseFloat(confirmed.replace(/[^0-9.]/g, ''));
          if (Number.isFinite(num)) {
            row.rate = num;
            row.confidence = 'high';
            row.uncertaintyNote = '';
            nextItems[idx] = recalculateItem(row);
          }
        } else if (clar.field === 'quantity') {
          const parsed = parseQuantityNotation(confirmed);
          row.quantity = parsed.quantity;
          row.rawQuantity = parsed.rawQuantity;
          row.confidence = 'high';
          row.uncertaintyNote = '';
          nextItems[idx] = recalculateItem(row);
        } else if (clar.field === 'size') {
          const base = row.description.trim();
          row.description = base ? `${base} ${confirmed}` : confirmed;
          row.size = '';
          row.confidence = 'high';
          row.uncertaintyNote = '';
          nextItems[idx] = recalculateItem(row);
        }
      }

      return {
        ...p,
        items: nextItems,
        clarifications: p.clarifications.map((c) =>
          c.id === clar.id
            ? { ...c, resolved: true, resolvedValue: confirmed, learnedTermSaved: shouldLearn }
            : c
        ),
      };
    });

    if (shouldLearn && clar.rawHandwriting.trim()) {
      handleAddTerm({
        rawText: clar.rawHandwriting.trim(),
        normalizedValue: confirmed,
        fieldType: clar.field,
        notes: 'Learned from slip clarification',
      });
    }
  };

  const handleRecheckClar = async (clar: SlipClarification) => {
    if (!activePage?.localImageBase64) return;
    setRecheckingId(clar.id);
    try {
      const note = clarInputs[clar.id] || 'Re-read this handwritten item carefully.';
      const res = await recheckSlipField({
        imageBase64: activePage.localImageBase64,
        mimeType: activePage.localImageMimeType || 'image/jpeg',
        rowSerial: clar.rowSerial,
        field: clar.field,
        currentGuess: clar.currentGuess,
        userNote: note,
        dictionaryEntries: dictionary,
      });
      setClarInputs((prev) => ({ ...prev, [clar.id]: res.revisedValue }));
      mutateActivePage((p) => ({
        ...p,
        clarifications: p.clarifications.map((c) =>
          c.id === clar.id
            ? {
                ...c,
                currentGuess: res.revisedValue,
                question: res.explanation,
                suggestions: Array.from(new Set([res.revisedValue, ...c.suggestions])).slice(0, 4),
              }
            : c
        ),
      }));
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Re-check failed.');
    } finally {
      setRecheckingId(null);
    }
  };

  const handleRowChange = (
    rowId: string,
    field: 'rate' | 'description' | 'quantityText',
    value: string
  ) => {
    mutateActivePage((p) => ({
      ...p,
      items: p.items.map((item) => {
        if (item.id !== rowId) return item;
        if (field === 'rate') {
          const parsed = parseFloat(value);
          return recalculateItem({ ...item, rate: Number.isFinite(parsed) ? parsed : 0 });
        }
        if (field === 'description') {
          return { ...item, description: value, size: '', dittoFromPrevious: false };
        }
        const parsedQty = parseQuantityNotation(value);
        return recalculateItem({
          ...item,
          quantity: parsedQty.quantity,
          rawQuantity: parsedQty.rawQuantity,
        });
      }),
    }));
  };

  const createEmptyItemRow = (serialNumber: number): SlipLineItem =>
    recalculateItem({
      id: generateSafeId('row'),
      serialNumber,
      rate: 0,
      description: '',
      rawDescription: '',
      size: '',
      quantity: 0,
      rawQuantity: '',
      total: 0,
      confidence: 'high',
      uncertaintyNote: '',
    });

  const handleInsertRowAt = (insertIndex: number) => {
    if (!activePage) return;
    const newRow = createEmptyItemRow(insertIndex + 1);
    mutateActivePage((p) => {
      const next = [...p.items];
      const clamped = Math.max(0, Math.min(insertIndex, next.length));
      next.splice(clamped, 0, newRow);
      return {
        ...p,
        items: next.map((item, idx) => ({ ...item, serialNumber: idx + 1 })),
      };
    });
  };

  const handleAddItemRow = () => {
    if (!activePage) return;
    handleInsertRowAt(activePage.items.length);
  };

  const handleOpenEditRow = (row: SlipLineItem) => {
    const mergedDesc = formatItemDescription(row.description, row.size);
    setEditingRow(row);
    setEditRate(row.rate ? String(row.rate) : '');
    setEditDesc(mergedDesc === '—' ? '' : mergedDesc);
    setEditQty(row.quantity ? String(row.quantity) : '');
  };

  const handleSaveEditRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    const parsedRate = parseFloat(editRate);
    const parsedQty = parseQuantityNotation(editQty);
    mutateActivePage((p) => ({
      ...p,
      items: p.items.map((item) =>
        item.id === editingRow.id
          ? recalculateItem({
              ...item,
              rate: Number.isFinite(parsedRate) ? parsedRate : 0,
              description: editDesc.trim(),
              size: '',
              quantity: parsedQty.quantity,
              rawQuantity: parsedQty.rawQuantity,
              confidence: 'high',
              uncertaintyNote: '',
              dittoFromPrevious: false,
            })
          : item
      ),
    }));
    setEditingRow(null);
  };

  const handleDeleteRow = (rowId: string) => {
    mutateActivePage((p) => ({
      ...p,
      items: p.items
        .filter((item) => item.id !== rowId)
        .map((item, idx) => ({ ...item, serialNumber: idx + 1 })),
    }));
  };

  const handleAddBlankPage = () => {
    if (!activeBill) return;
    const created = createBlankPage(activeBill.pages.length + 1);
    mutateActiveBill((b) => ({ ...b, pages: [...b.pages, created] }));
    setSelectedPageId(created.id);
    setZoom(1);
    setRotation(0);
  };

  const handleDeletePage = () => {
    if (!activeBill || !activePage || activeBill.pages.length <= 1) return;
    const remaining = activeBill.pages.filter((p) => p.id !== activePage.id);
    mutateActiveBill((b) => ({ ...b, pages: remaining }));
    setSelectedPageId(remaining[0].id);
  };

  const activePageTotals = useMemo(
    () =>
      activePage
        ? computePageTotals(activePage.items)
        : { pageQuantity: 0, pageAmount: 0, pageRateSum: 0 },
    [activePage]
  );

  const grandTotals = useMemo(
    () =>
      activeBill
        ? computeBillTotals(activeBill.pages)
        : {
            pageCount: 0,
            totalItems: 0,
            totalQuantity: 0,
            grandTotalAmount: 0,
            totalRateSum: 0,
            unresolvedClarifications: 0,
          },
    [activeBill]
  );

  const unresolvedOnPage = activePage
    ? activePage.clarifications.filter((c) => !c.resolved)
    : [];

  if (!activeBill || !activePage) return null;

  const currentPageHasData = activePage.items.length > 0 || Boolean(activePage.localImageUrl);

  const renderSideMenuContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900">
          LedgerSlip
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close menu"
          className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Strictly 3 Side Menu Options: New Slip, Previous Slips, Learn (Train AI) */}
      <nav className="flex-1 p-3 space-y-2">
        <button
          type="button"
          onClick={handleNewSlip}
          className={`w-full min-h-[52px] px-4 flex items-center gap-3 text-sm font-semibold rounded-xl transition-colors ${
            section === 'slip'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FilePlus2 className="w-5 h-5 shrink-0" />
          <span className="whitespace-nowrap">New Slip</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSection('previous');
            setMobileMenuOpen(false);
          }}
          className={`w-full min-h-[52px] px-4 flex items-center justify-between gap-2 text-sm font-semibold rounded-xl transition-colors ${
            section === 'previous'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span className="flex items-center gap-3 whitespace-nowrap">
            <History className="w-5 h-5 shrink-0" />
            <span>Previous Slips</span>
          </span>
          <span
            className={`font-mono-tabular text-xs ${
              section === 'previous' ? 'text-slate-300' : 'text-slate-400'
            }`}
          >
            {bills.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSection('learn');
            setMobileMenuOpen(false);
          }}
          className={`w-full min-h-[52px] px-4 flex items-center justify-between gap-2 text-sm font-semibold rounded-xl transition-colors ${
            section === 'learn'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span className="flex items-center gap-3 whitespace-nowrap">
            <GraduationCap className="w-5 h-5 shrink-0" />
            <span>Learn (Train)</span>
          </span>
          <span
            className={`font-mono-tabular text-xs ${
              section === 'learn' ? 'text-slate-300' : 'text-slate-400'
            }`}
          >
            {trainingPhotos.length + dictionary.length}
          </span>
        </button>
      </nav>

      <div className="p-3.5 border-t border-slate-100 space-y-2.5">
        <PWAInstallButton />
        <p className="text-xs text-slate-500 leading-relaxed px-1">
          Print header leaves blank space for Party Name, Area, Mob & Transport.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Persistent Tablet / Desktop Side Menu (224px) */}
      <aside className="hidden md:flex md:flex-col w-[224px] shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {renderSideMenuContent()}
      </aside>

      {/* Slide-Over Side Menu on Narrow Portrait Screens */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white h-full border-r border-slate-200">
            {renderSideMenuContent()}
          </aside>
        </div>
      )}

      {/* Hidden File & Camera Inputs */}
      <input
        ref={currentCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files, false)}
      />
      <input
        ref={currentUploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files, false)}
      />
      <input
        ref={nextPageCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files, true)}
      />
      <input
        ref={nextPageUploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files, true)}
      />

      {/* Main Tablet Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Tablet Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open side menu"
              className="md:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-xl"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div className="min-w-0">
              <div className="font-display text-base font-bold text-slate-900 truncate">
                {section === 'slip'
                  ? `Slip · Page ${activePage.pageNumber} of ${activeBill.pages.length}`
                  : section === 'previous'
                  ? 'Previous Slips'
                  : 'Learn (Train AI)'}
              </div>
              {section === 'slip' && (
                <div className="text-xs text-slate-500 font-mono-tabular truncate">
                  {grandTotals.totalItems} items · Qty {grandTotals.totalQuantity} ·{' '}
                  <span className="font-semibold text-slate-900">
                    {formatMoney(grandTotals.grandTotalAmount)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {section === 'slip' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPdfPreviewOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 min-h-[44px] text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
              >
                <Eye className="w-4 h-4" />
                <span className="hidden sm:inline">Preview</span>
              </button>
              <button
                type="button"
                onClick={() => exportBillToPdf(activeBill, activeBill.pages)}
                className="inline-flex items-center gap-2 px-4 min-h-[44px] text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-5 max-w-[1360px] w-full mx-auto">
          {section === 'previous' ? (
            <PreviousSlipsView
              bills={bills}
              activeBillId={activeBill.id}
              onOpenBill={(bill) => {
                setActiveBillId(bill.id);
                setSelectedPageId(bill.pages[0]?.id ?? '');
                setSection('slip');
                setZoom(1);
                setRotation(0);
              }}
              onNewSlip={handleNewSlip}
              onDownloadPdf={(bill) => exportBillToPdf(bill, bill.pages)}
              onDeleteBill={handleDeleteBill}
            />
          ) : section === 'learn' ? (
            <LearnAiView
              trainingPhotos={trainingPhotos}
              dictionary={dictionary}
              onAddTrainingPhoto={handleAddTrainingPhoto}
              onUpdateTrainingPhotoLabel={handleUpdateTrainingPhotoLabel}
              onDeleteTrainingPhoto={handleDeleteTrainingPhoto}
              onAddTerm={handleAddTerm}
              onDeleteTerm={handleDeleteTerm}
            />
          ) : (
            <div className="space-y-4">
              {/* Effortless Multi-Page Bar & One-Tap Next-Page Camera Controls */}
              <section className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {activeBill.pages.map((p) => {
                    const selected = p.id === activePage.id;
                    const pending = p.clarifications.filter((c) => !c.resolved).length;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedPageId(p.id);
                          setZoom(1);
                          setRotation(0);
                        }}
                        className={`min-h-[44px] px-4 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap flex items-center gap-2 ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>Page {p.pageNumber}</span>
                        <span
                          className={`font-mono-tabular text-xs ${
                            selected ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          ({p.items.length})
                        </span>
                        {pending > 0 && (
                          <AlertCircle
                            className={`w-4 h-4 ${selected ? 'text-amber-300' : 'text-amber-600'}`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* One-tap Add Multiple Pages buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => nextPageCameraRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4" />
                    {currentPageHasData ? `+ Scan Page ${activeBill.pages.length + 1}` : 'Click Photo'}
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => nextPageUploadRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4" />
                    {currentPageHasData ? '+ Add Page Photos' : 'Upload Photos'}
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={handleAddBlankPage}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Blank Page
                  </button>
                </div>
              </section>

              {/* Main Tablet Split Workspace: Left Slip Photo + Right Editable Ledger & Totals */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT: Slip Photo Viewer */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                  <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      Page {activePage.pageNumber} Photo
                    </span>
                    <div className="flex items-center gap-1">
                      {activePage.localImageUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
                            aria-label="Zoom out"
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg"
                          >
                            <ZoomOut className="w-4 h-4" />
                          </button>
                          <span className="text-xs font-mono-tabular text-slate-500 w-9 text-center">
                            {Math.round(zoom * 100)}%
                          </span>
                          <button
                            type="button"
                            onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                            aria-label="Zoom in"
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg"
                          >
                            <ZoomIn className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRotation((r) => (r + 90) % 360)}
                            aria-label="Rotate photo"
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg"
                          >
                            <RotateCw className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setHighContrast((c) => !c)}
                            aria-label="Boost ink contrast"
                            className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg ${
                              highContrast
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Contrast className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      {activeBill.pages.length > 1 && (
                        <button
                          type="button"
                          onClick={handleDeletePage}
                          aria-label="Delete this page"
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {activePage.localImageUrl ? (
                    <div className="relative bg-slate-900/5 h-[400px] lg:h-[440px] overflow-auto flex items-center justify-center p-3">
                      <img
                        src={activePage.localImageUrl}
                        alt={`Handwritten slip page ${activePage.pageNumber}`}
                        referrerPolicy="no-referrer"
                        style={{
                          transform: `scale(${zoom}) rotate(${rotation}deg)`,
                          filter: highContrast ? 'contrast(1.45) brightness(1.06)' : undefined,
                        }}
                        className="max-w-full max-h-full object-contain transition-transform duration-150 origin-center rounded"
                      />
                      {scanning && (
                        <div className="absolute inset-0 bg-slate-900/60 flex flex-col items-center justify-center text-white p-6 text-center">
                          <Loader2 className="w-8 h-8 animate-spin mb-3" />
                          <p className="text-base font-semibold">{scanStatus || 'Reading slip...'}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-8 min-h-[320px] bg-slate-50/70 flex flex-col items-center justify-center text-center">
                      {scanning ? (
                        <div className="space-y-3">
                          <Loader2 className="w-9 h-9 text-indigo-700 animate-spin mx-auto" />
                          <p className="text-base font-semibold text-slate-900">
                            {scanStatus || 'Reading handwritten slip...'}
                          </p>
                          <p className="text-xs text-slate-500">
                            Skipping top heading · Reading literal item wording, sizes & quantities
                          </p>
                        </div>
                      ) : (
                        <>
                          <Camera className="w-10 h-10 text-slate-400 mb-3" />
                          <h2 className="font-display text-base font-bold text-slate-900">
                            Scan Page {activePage.pageNumber}
                          </h2>
                          <p className="text-sm text-slate-500 mt-1 max-w-xs leading-relaxed">
                            Click a photo or select multiple slip photos at once to auto-create all pages.
                          </p>
                          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                            <button
                              type="button"
                              onClick={() => currentCameraRef.current?.click()}
                              className="min-h-[48px] inline-flex items-center gap-2 px-5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                            >
                              <Camera className="w-4 h-4" />
                              Click Photo
                            </button>
                            <button
                              type="button"
                              onClick={() => currentUploadRef.current?.click()}
                              className="min-h-[48px] inline-flex items-center gap-2 px-5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
                            >
                              <Upload className="w-4 h-4" />
                              Upload Photos
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Footer Controls under Photo */}
                  <div className="p-3.5 border-t border-slate-200 bg-white space-y-2.5">
                    {scanError && (
                      <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                        {scanError}
                      </div>
                    )}

                    {appliedTerms.length > 0 && (
                      <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                        <span className="font-semibold">AI memory used:</span> {appliedTerms.join(', ')}
                      </div>
                    )}

                    {savedPhotoToast && (
                      <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-2">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Saved to Learn (Train AI) — AI will use this photo on future slips.</span>
                      </div>
                    )}

                    {activePage.localImageUrl && (
                      <>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={userHint}
                            onChange={(e) => setUserHint(e.target.value)}
                            placeholder="Give AI a hint & re-read..."
                            className="flex-1 min-w-0 min-h-[44px] px-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                          />
                          <button
                            type="button"
                            disabled={scanning}
                            onClick={handleRescanWithHint}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
                          >
                            <RefreshCw className="w-4 h-4" />
                            Re-read
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={handleOpenSaveSlipAsTraining}
                            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors"
                          >
                            <ImagePlus className="w-4 h-4" />
                            Save Photo to Train AI
                          </button>
                          <button
                            type="button"
                            disabled={scanning}
                            onClick={() => currentCameraRef.current?.click()}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl"
                          >
                            <Camera className="w-4 h-4" />
                            Retake Page {activePage.pageNumber}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* RIGHT: Clarifications + Editable Unique-Item Ledger + Integrated Totals */}
                <div className="lg:col-span-7 space-y-4">
                  {/* AI Clarifications */}
                  {unresolvedOnPage.length > 0 && (
                    <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <HelpCircle className="w-5 h-5 text-amber-700 shrink-0" />
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            {unresolvedOnPage.length} Clarification
                            {unresolvedOnPage.length === 1 ? '' : 's'} Needed
                          </h3>
                        </div>
                        <span className="text-xs text-amber-800">Confirm to update & teach AI</span>
                      </div>

                      <div className="space-y-3">
                        {unresolvedOnPage.map((clar) => {
                          const val = clarInputs[clar.id] ?? clar.currentGuess;
                          const saveMem = clarLearn[clar.id] !== false;
                          const busy = recheckingId === clar.id;

                          return (
                            <div
                              key={clar.id}
                              onMouseEnter={() => setHighlightSerial(clar.rowSerial)}
                              onMouseLeave={() => setHighlightSerial(null)}
                              className="bg-white border border-amber-200 rounded-xl p-4 space-y-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-tabular font-bold text-slate-900">
                                    Line #{clar.rowSerial}
                                  </span>
                                  <span className="text-slate-300">·</span>
                                  <span className="capitalize text-slate-600">{clar.field}</span>
                                  {clar.rawHandwriting && (
                                    <>
                                      <span className="text-slate-300">·</span>
                                      <span className="font-mono-tabular font-semibold text-slate-900">
                                        "{clar.rawHandwriting}"
                                      </span>
                                    </>
                                  )}
                                </div>
                                {activePage.localImageBase64 && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleRecheckClar(clar)}
                                    className="min-h-[36px] px-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-50"
                                  >
                                    {busy ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Sparkles className="w-3.5 h-3.5" />
                                    )}
                                    Re-check
                                  </button>
                                )}
                              </div>

                              <p className="text-sm text-slate-800">{clar.question}</p>

                              {clar.suggestions.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {clar.suggestions.map((sug) => (
                                    <button
                                      key={sug}
                                      type="button"
                                      onClick={() => setClarInputs((p) => ({ ...p, [clar.id]: sug }))}
                                      className={`min-h-[40px] px-3 text-sm rounded-lg border transition-colors ${
                                        val === sug
                                          ? 'bg-indigo-700 text-white border-indigo-700 font-medium'
                                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                                      }`}
                                    >
                                      {sug}
                                    </button>
                                  ))}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <input
                                  type="text"
                                  value={val}
                                  onChange={(e) =>
                                    setClarInputs((p) => ({ ...p, [clar.id]: e.target.value }))
                                  }
                                  placeholder="Type exact item or value..."
                                  className="flex-1 min-w-[180px] min-h-[44px] px-3 text-base border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleResolveClarification(clar)}
                                  className="min-h-[44px] inline-flex items-center gap-2 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl whitespace-nowrap"
                                >
                                  <Check className="w-4 h-4" />
                                  {saveMem ? 'Confirm & Learn' : 'Confirm'}
                                </button>
                              </div>

                              {clar.rawHandwriting && (
                                <label className="inline-flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer pt-0.5">
                                  <input
                                    type="checkbox"
                                    checked={saveMem}
                                    onChange={(e) =>
                                      setClarLearn((p) => ({ ...p, [clar.id]: e.target.checked }))
                                    }
                                    className="w-4 h-4 rounded border-slate-300 text-indigo-700"
                                  />
                                  <span>
                                    Remember "{clar.rawHandwriting}" → "{val || '...'}"
                                  </span>
                                </label>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Editable Unique-Item Bill Table */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        Page {activePage.pageNumber} Items
                      </span>
                      <span className="text-xs text-slate-500">
                        Tap any cell or use row buttons to add above/below, edit, or delete
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                            <th className="py-3 px-2 text-center font-medium w-10">Sr.</th>
                            <th className="py-3 px-2 text-right font-medium w-24">Rate</th>
                            <th className="py-3 px-2 text-left font-medium min-w-[170px]">
                              Description
                            </th>
                            <th className="py-3 px-2 text-right font-medium w-20">Qty</th>
                            <th className="py-3 px-2.5 text-right font-medium w-28">Total</th>
                            <th className="py-3 px-2 text-right font-medium w-40">Row Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activePage.items.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-10 px-4 text-center text-sm text-slate-500"
                              >
                                Click a slip photo to extract items automatically, or tap{' '}
                                <strong>Add Row</strong> below.
                              </td>
                            </tr>
                          ) : (
                            activePage.items.map((row, rowIdx) => {
                              const hasOpenClar = unresolvedOnPage.some(
                                (c) => c.rowSerial === row.serialNumber
                              );
                              const isHighlighted = highlightSerial === row.serialNumber;
                              const displayDesc =
                                row.size.trim() &&
                                !row.description.toLowerCase().includes(row.size.trim().toLowerCase())
                                  ? `${row.description} ${row.size}`.trim()
                                  : row.description;
                              return (
                                <tr
                                  key={row.id}
                                  className={`transition-colors ${
                                    isHighlighted
                                      ? 'bg-amber-100/70'
                                      : hasOpenClar || row.confidence === 'low'
                                      ? 'bg-amber-50/50'
                                      : 'hover:bg-slate-50/70'
                                  }`}
                                >
                                  <td className="py-1.5 px-2 text-center font-mono-tabular text-sm text-slate-500">
                                    {row.serialNumber}
                                  </td>
                                  <td className="py-1.5 px-1">
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      min={0}
                                      step="any"
                                      value={row.rate || ''}
                                      onChange={(e) =>
                                        handleRowChange(row.id, 'rate', e.target.value)
                                      }
                                      placeholder="0"
                                      className="w-full min-h-[42px] text-right font-mono-tabular text-[15px] text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-2 focus:outline-none"
                                    />
                                  </td>
                                  <td className="py-1.5 px-1">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        value={displayDesc}
                                        onChange={(e) =>
                                          handleRowChange(row.id, 'description', e.target.value)
                                        }
                                        placeholder="Item & size (e.g. Sweatshirt 18x22)"
                                        className="w-full min-h-[42px] text-[15px] text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-2 focus:outline-none"
                                      />
                                      {(hasOpenClar || row.confidence !== 'high') && (
                                        <span title={row.uncertaintyNote || 'Verify handwriting'}>
                                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-1">
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      min={0}
                                      step={1}
                                      value={row.quantity || ''}
                                      onChange={(e) =>
                                        handleRowChange(row.id, 'quantityText', e.target.value)
                                      }
                                      placeholder="0"
                                      className="w-full min-h-[42px] text-right font-mono-tabular text-[15px] text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-indigo-500 focus:bg-white rounded-lg px-2 focus:outline-none"
                                    />
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right font-mono-tabular text-[15px] font-semibold text-slate-900 whitespace-nowrap">
                                    {formatMoney(row.total)}
                                  </td>
                                  <td className="py-1.5 px-1.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => handleInsertRowAt(rowIdx)}
                                        title="Add row above"
                                        aria-label="Add row above"
                                        className="min-w-[36px] min-h-[38px] flex items-center justify-center text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg"
                                      >
                                        <ArrowUp className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleInsertRowAt(rowIdx + 1)}
                                        title="Add row below"
                                        aria-label="Add row below"
                                        className="min-w-[36px] min-h-[38px] flex items-center justify-center text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg"
                                      >
                                        <ArrowDown className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditRow(row)}
                                        title="Edit row"
                                        aria-label="Edit row"
                                        className="min-w-[36px] min-h-[38px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                                      >
                                        <Pencil className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteRow(row.id)}
                                        title="Delete row"
                                        aria-label="Delete row"
                                        className="min-w-[36px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slate-900">
                            <td className="py-3 px-2" />
                            <td className="py-3 px-2" />
                            <td className="py-3 px-2 text-left text-xs text-slate-700">
                              Page {activePage.pageNumber} Total
                            </td>
                            <td className="py-3 px-2 text-right font-mono-tabular text-sm whitespace-nowrap">
                              {activePageTotals.pageQuantity}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono-tabular text-sm whitespace-nowrap">
                              {formatMoney(activePageTotals.pageAmount)}
                            </td>
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleAddItemRow}
                        className="min-h-[44px] inline-flex items-center gap-2 px-4 text-sm font-semibold text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        Add Row
                      </button>
                      <span className="text-xs text-slate-400">
                        Use row buttons to add above, add below, edit, or delete
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Print & PDF Preview Modal */}
      {pdfPreviewOpen && (
        <PdfPreviewModal
          bill={activeBill}
          pages={activeBill.pages}
          onClose={() => setPdfPreviewOpen(false)}
        />
      )}

      {/* Tablet-Friendly Edit Row Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditRow}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Edit Row #{editingRow.serialNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                aria-label="Close edit row"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Rate (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[46px] px-3.5 text-base font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[46px] px-3.5 text-base font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Description (include size here if any)
              </label>
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="e.g. Sweatshirt 18x22"
                className="w-full min-h-[46px] px-3.5 text-base border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div className="flex items-center justify-between pt-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  const row = editingRow;
                  setEditingRow(null);
                  setTeachRow(row);
                  setTeachRaw(
                    row.rawDescription && row.rawDescription !== '—'
                      ? row.rawDescription
                      : editDesc || row.description
                  );
                  setTeachClean(editDesc || row.description);
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 rounded-xl"
              >
                <BookOpen className="w-4 h-4" />
                Teach AI Word
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="min-h-[44px] px-4 text-sm font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl"
                >
                  Save Row
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Save Current Slip Photo to AI Training Memory Modal */}
      {savePhotoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSaveSlipAsTraining}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-slate-900">
              Save Slip Photo to Learn (Train AI)
            </h3>
            <p className="text-xs text-slate-500">
              Mention what is written in this photo. AI will visually study it before reading future slips.
            </p>
            <textarea
              rows={4}
              required
              value={savePhotoLabel}
              onChange={(e) => setSavePhotoLabel(e.target.value)}
              placeholder='Example: "Brs = Boys Sweater, Lds Cdg = Ladies Cardigan"'
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSavePhotoModalOpen(false)}
                className="min-h-[44px] px-4 text-sm font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl"
              >
                Save & Train AI
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Teach Word Modal from Row */}
      {teachRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!teachRaw.trim() || !teachClean.trim()) return;
              handleAddTerm({
                rawText: teachRaw.trim(),
                normalizedValue: teachClean.trim(),
                fieldType: 'description',
                notes: '',
              });
              setTeachRow(null);
            }}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-slate-900">
              Teach AI Shorthand Word
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Written on Slip As
              </label>
              <input
                type="text"
                required
                value={teachRaw}
                onChange={(e) => setTeachRaw(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-base font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Confirmed Item Name
              </label>
              <input
                type="text"
                required
                value={teachClean}
                onChange={(e) => setTeachClean(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-base border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTeachRow(null)}
                className="min-h-[44px] px-4 text-sm font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl"
              >
                Save Word
              </button>
            </div>
          </form>
        </div>
      )}
      <OfflineBanner />
    </div>
  );
}
