import React, { useRef, useState } from 'react';
import { BookOpen, Camera, ImagePlus, Plus, Trash2, Upload } from 'lucide-react';
import { prepareTrainingPhotoFromFile } from '../lib/apiClient';
import type { DictionaryFieldType, HandwritingTerm, TrainingPhoto } from '../types';

interface LearnAiViewProps {
  trainingPhotos: TrainingPhoto[];
  dictionary: HandwritingTerm[];
  onAddTrainingPhoto: (input: { imageDataUrl: string; mimeType: string; label: string }) => void;
  onUpdateTrainingPhotoLabel: (id: string, label: string) => void;
  onDeleteTrainingPhoto: (id: string) => void;
  onAddTerm: (input: {
    rawText: string;
    normalizedValue: string;
    fieldType: DictionaryFieldType;
    notes: string;
  }) => void;
  onDeleteTerm: (id: string) => void;
}

export const LearnAiView: React.FC<LearnAiViewProps> = ({
  trainingPhotos,
  dictionary,
  onAddTrainingPhoto,
  onUpdateTrainingPhotoLabel,
  onDeleteTrainingPhoto,
  onAddTerm,
  onDeleteTerm,
}) => {
  const [pendingPreview, setPendingPreview] = useState<{ dataUrl: string; mimeType: string } | null>(null);
  const [photoLabel, setPhotoLabel] = useState('');
  const [processing, setProcessing] = useState(false);

  const [rawText, setRawText] = useState('');
  const [normalizedValue, setNormalizedValue] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoPick = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    setProcessing(true);
    try {
      const prepared = await prepareTrainingPhotoFromFile(files[0]);
      setPendingPreview({ dataUrl: prepared.dataUrl, mimeType: prepared.mimeType });
    } finally {
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = '';
      if (cameraRef.current) cameraRef.current.value = '';
    }
  };

  const handleSavePhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPreview || !photoLabel.trim()) return;
    onAddTrainingPhoto({
      imageDataUrl: pendingPreview.dataUrl,
      mimeType: pendingPreview.mimeType,
      label: photoLabel.trim(),
    });
    setPendingPreview(null);
    setPhotoLabel('');
  };

  const handleSaveTerm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() || !normalizedValue.trim()) return;
    onAddTerm({
      rawText: rawText.trim(),
      normalizedValue: normalizedValue.trim(),
      fieldType: 'description',
      notes: '',
    });
    setRawText('');
    setNormalizedValue('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Learn & Train AI</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Add handwriting photos and write what they mean. AI studies these photos every time you scan a new slip.
        </p>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handlePhotoPick(e.target.files)}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handlePhotoPick(e.target.files)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Photo Training Section */}
        <div className="lg:col-span-7 space-y-4">
          <form
            onSubmit={handleSavePhoto}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                1. Add Handwriting Photo
              </h2>
              {pendingPreview && (
                <button
                  type="button"
                  onClick={() => setPendingPreview(null)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 px-2 py-1"
                >
                  Change photo
                </button>
              )}
            </div>

            {pendingPreview ? (
              <div className="h-52 bg-slate-50 border border-slate-200 rounded-xl overflow-hidden flex items-center justify-center p-2">
                <img
                  src={pendingPreview.dataUrl}
                  alt="Handwriting training sample"
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain rounded"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => cameraRef.current?.click()}
                  className="min-h-[52px] inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <Camera className="w-5 h-5" />
                  Click Photo
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[52px] inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  <Upload className="w-5 h-5" />
                  {processing ? 'Preparing...' : 'Upload Photo'}
                </button>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                What is written in this photo?
              </label>
              <textarea
                rows={3}
                required
                value={photoLabel}
                onChange={(e) => setPhotoLabel(e.target.value)}
                placeholder='Example: "Brs = Boys Sweater, Lds Cdg = Ladies Cardigan, s/shor = Shawl, 18x22 = Size"'
                className="w-full px-3.5 py-2.5 text-base border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <button
              type="submit"
              disabled={!pendingPreview || !photoLabel.trim()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl disabled:opacity-40 transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
              Save Photo & Teach AI
            </button>
          </form>

          {/* Saved Photos Grid */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-800">
              Saved Training Photos ({trainingPhotos.length})
            </h3>
            {trainingPhotos.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
                <ImagePlus className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-900">No training photos yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Snap any handwritten sample above and type what it says so AI remembers your shop's handwriting.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {trainingPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 flex gap-4 items-start"
                  >
                    <div className="w-24 h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                      <img
                        src={photo.imageDataUrl}
                        alt={photo.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500">Confirmed Meaning</span>
                        <button
                          type="button"
                          onClick={() => onDeleteTrainingPhoto(photo.id)}
                          aria-label="Delete training photo"
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={photo.label}
                        onChange={(e) => onUpdateTrainingPhotoLabel(photo.id, e.target.value)}
                        className="w-full text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Shorthand Word Memory Section */}
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleSaveTerm}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              2. Shorthand Words ({dictionary.length})
            </h2>
            <p className="text-xs text-slate-500">
              Also learned automatically whenever you confirm a clarification on a slip.
            </p>
            <input
              type="text"
              required
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Written on slip (e.g., Lds Cdg)"
              className="w-full px-3.5 py-2.5 text-base font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <input
              type="text"
              required
              value={normalizedValue}
              onChange={(e) => setNormalizedValue(e.target.value)}
              placeholder="Clean item name (e.g., Ladies Cardigan)"
              className="w-full px-3.5 py-2.5 text-base border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <button
              type="submit"
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              Save Shorthand Word
            </button>
          </form>

          {dictionary.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center">
              <BookOpen className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-500">No shorthand words saved yet.</p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {dictionary.map((term) => (
                <div
                  key={term.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {term.rawText}
                    </span>
                    <span className="text-slate-400 mx-2">→</span>
                    <span className="text-slate-800 font-medium">{term.normalizedValue}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTerm(term.id)}
                    aria-label="Delete word"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
