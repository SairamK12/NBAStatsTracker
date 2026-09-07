import React, { useState, useEffect } from 'react';

export default function ApiKeyModal({ apiKey, onSave, onClose }) {
  const [value, setValue] = useState(apiKey || '');

  useEffect(() => {
    const handler = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleSave = () => {
    onSave(value.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl">
        <h2 className="text-xl font-bold text-white mb-1">API Key Setup</h2>
        <p className="text-slate-400 text-sm mb-5">
          This app uses the{' '}
          <span className="text-orange-400 font-medium">balldontlie.io</span> API.
          Sign up for a free key at{' '}
          <span className="font-mono text-orange-400 text-xs">balldontlie.io</span>
          {' '}— no credit card required.
        </p>

        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSave()}
          placeholder="Paste your API key here..."
          className="w-full bg-slate-700 text-white rounded-xl px-4 py-3 text-sm border border-slate-600 focus:border-orange-500 focus:outline-none mb-4 placeholder-slate-500"
          autoFocus
        />

        <div className="flex gap-3">
          <button
            onClick={handleSave}
            className="flex-1 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-semibold py-2.5 rounded-xl transition-colors"
          >
            Save Key
          </button>
          <button
            onClick={onClose}
            className="flex-1 bg-slate-700 hover:bg-slate-600 text-white font-semibold py-2.5 rounded-xl transition-colors"
          >
            Cancel
          </button>
        </div>

        <p className="text-slate-600 text-xs mt-4 text-center">
          Stored in your browser only — never sent anywhere else.
        </p>
      </div>
    </div>
  );
}
