import React, { useState } from 'react';

export default function FileUploadModal({ isOpen, onClose, onImportSuccess }) {
  const [file, setFile] = useState(null);
  const [broker, setBroker] = useState('groww');
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) {
      setError('Please select a file to upload');
      return;
    }

    setUploading(true);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('broker', broker);

    try {
      const res = await fetch('/api/executions/import', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Import failed');
      }

      setResult(data.result);
      if (onImportSuccess) {
        onImportSuccess(data.result);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  function formatPaise(paise) {
    if (paise === undefined || paise === null) return '—';
    const isNegative = paise < 0;
    const formatted = (Math.abs(paise) / 100).toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
    });
    return isNegative ? `-${formatted}` : formatted;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 sm:p-6 pb-safe shadow-2xl text-slate-900 dark:text-gray-100 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Import Broker Statement</h3>
              <p className="text-xs text-slate-500 dark:text-gray-400">Upload your F&O P&L or trade report</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 text-lg leading-none"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {result ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium text-sm">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                Import Successful!
              </div>
              <p className="mt-1 text-xs text-slate-700 dark:text-gray-300">
                Processed <span className="font-semibold text-slate-900 dark:text-white">{result.totalParsed}</span> executions.
                Imported <span className="font-semibold text-emerald-700 dark:text-emerald-400">{result.importedCount}</span> new fills, skipped <span className="font-semibold text-slate-500 dark:text-gray-400">{result.skippedCount}</span> duplicates.
              </p>
            </div>

            {result.reportSummary && (
              <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-4 space-y-2 text-xs">
                <div className="flex justify-between border-b border-slate-200 dark:border-gray-800/80 pb-1.5">
                  <span className="text-slate-600 dark:text-gray-400">Report Realised Gross P&L</span>
                  <span className={`font-semibold ${result.reportSummary.realisedPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {formatPaise(result.reportSummary.realisedPnlPaise)}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-200 dark:border-gray-800/80 pb-1.5">
                  <span className="text-slate-600 dark:text-gray-400">Total Charges Deducted</span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    {formatPaise(result.reportSummary.totalChargesPaise)}
                  </span>
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-slate-800 dark:text-gray-300 font-medium">Net Realized P&L</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatPaise(result.reportSummary.realisedPnlPaise - result.reportSummary.totalChargesPaise)}
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={onClose}
              className="w-full rounded-lg bg-emerald-600 dark:bg-emerald-500 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 dark:hover:bg-emerald-600"
            >
              Done & View Dashboard
            </button>
          </div>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={handleUpload}>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">
                Select Broker
              </label>
              <select
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-slate-800 dark:text-gray-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="groww">Groww (F&amp;O P&amp;L Statement CSV)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">
                Upload File (.csv / .xlsx)
              </label>
              <div className="relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950/60 p-6 hover:border-slate-400 dark:hover:border-gray-700 transition">
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => setFile(e.target.files[0])}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <svg className="w-8 h-8 text-slate-400 dark:text-gray-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                {file ? (
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{file.name}</p>
                ) : (
                  <>
                    <p className="text-xs font-medium text-slate-700 dark:text-gray-300">Click or drag & drop file here</p>
                    <p className="text-[10px] text-slate-500 dark:text-gray-500 mt-0.5">Supports Groww CSV and XLSX statements</p>
                  </>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 dark:border-gray-800 px-3 py-2 text-xs text-slate-600 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-gray-800 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading || !file}
                className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 dark:hover:bg-emerald-600 disabled:opacity-50"
              >
                {uploading ? 'Processing File...' : 'Upload & Import'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
