import { useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const formatSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/**
 * Resume file picker with drag and drop. The real control is a native file
 * input, so it works with a keyboard and assistive technology.
 */
export function ResumeInput({ file, onChange, error, label = 'Resume', disabled }) {
  const id = useId();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled && event.dataTransfer.files[0]) onChange(event.dataTransfer.files[0]);
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-gray-900">{label}</label>
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'relative rounded-2xl border border-dashed px-4 py-6 text-center transition-colors focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/20',
          dragging ? 'border-emerald-600 bg-emerald-50' : 'border-gray-300 bg-white hover:border-gray-400',
          error && 'border-rose-500',
          disabled && 'opacity-60'
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept=".pdf,.docx,.txt"
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-help`}
          onChange={(event) => { if (event.target.files[0]) onChange(event.target.files[0]); }}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
        {file ? (
          <p className="text-sm text-gray-900">
            <span className="font-medium break-all">{file.name}</span>
            <span className="text-gray-600"> · {formatSize(file.size)} · </span>
            <span className="text-emerald-700 underline underline-offset-2">Change</span>
          </p>
        ) : (
          <p className="text-sm text-gray-600">
            <span className="font-medium text-emerald-700 underline underline-offset-2">Choose a file</span> or drop it here
          </p>
        )}
        <p id={`${id}-help`} className="mt-1 text-[13px] text-gray-600">PDF, DOCX or TXT, up to 5 MB</p>
      </div>
      {error && <p className="text-[13px] text-rose-700">{error}</p>}
    </div>
  );
}
