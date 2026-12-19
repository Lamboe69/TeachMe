import { useId, useState } from 'react';
import { FileText, UploadCloud, X } from 'lucide-react';
import { Field } from '@/components/ui/Form';
import { cn } from '@/utils/cn';

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** Drop zone for lecture notes. Files add up, so photos can be picked one at a time. */
export function NotesPicker({ files, onChange, error, disabled }: {
  files: File[];
  onChange: (files: File[]) => void;
  error?: string | undefined;
  disabled: boolean;
}) {
  const id = useId();
  const [dragging, setDragging] = useState(false);

  const add = (picked: FileList | null) => {
    const fresh = [...(picked ?? [])].filter((f) => !files.some((have) => have.name === f.name && have.size === f.size));
    if (fresh.length) onChange([...files, ...fresh]);
  };

  return (
    <Field label="Your lecture notes" htmlFor={id} error={error} required>
      <label
        htmlFor={id}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (!disabled) add(e.dataTransfer.files); }}
        className={cn(
          'flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition focus-within:border-cobalt-400',
          disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-volt-400/60 hover:bg-volt-400/5',
          dragging ? 'border-volt-400 bg-volt-400/10' : error ? 'border-rose-400/60' : 'border-white/15 bg-white/[0.02]',
        )}
      >
        <input
          id={id}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.txt"
          className="sr-only"
          disabled={disabled}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = ''; // so a removed file can be picked again
          }}
        />
        <span className="icon-tile icon-tile-volt h-12 w-12"><UploadCloud className="h-6 w-6" aria-hidden="true" /></span>
        <span className="text-sm text-white/75">
          <span className="font-semibold text-volt-400">{files.length ? 'Add more files' : 'Choose files'}</span> or drop them here
        </span>
        <span id={`${id}-help`} className="text-xs text-white/55">
          Slides, typed notes or clear photos. PDF, JPG, PNG or text, up to 5 files. 5 MB each, 15 MB in total.
        </span>
      </label>
      {files.length ? (
        <ul className="space-y-2 pt-1.5" aria-label="Chosen files">
          {files.map((file) => (
            <li key={`${file.name}-${file.size}`} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] py-1.5 pl-4 pr-1.5 text-sm">
              <FileText className="h-4 w-4 shrink-0 text-volt-400" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-white">{file.name}</span>
              <span className="num shrink-0 text-xs text-white/55">{size(file.size)}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${file.name}`}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white"
                onClick={() => onChange(files.filter((f) => f !== file))}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </Field>
  );
}
