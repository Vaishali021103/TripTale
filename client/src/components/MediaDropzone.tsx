import { useEffect, useMemo, useRef, useState } from 'react';
import { UploadCloud, X, Film, Image as ImageIcon, AlertCircle } from 'lucide-react';

export interface SelectedMediaFile {
  id: string;
  file: File;
  previewUrl: string;
  kind: 'image' | 'video';
}

interface MediaDropzoneProps {
  files: SelectedMediaFile[];
  onFilesChange: (next: SelectedMediaFile[]) => void;
  maxFileSizeMb?: number;
  maxFiles?: number;
  disabled?: boolean;
}

const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'video/webm',
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaDropzone({
  files,
  onFilesChange,
  maxFileSizeMb = 50,
  maxFiles = 20,
  disabled = false,
}: MediaDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      // Cleanup happens on explicit removal or page leave
    };
  }, []);

  const totalSizeLabel = useMemo(
    () => formatBytes(files.reduce((acc, f) => acc + f.file.size, 0)),
    [files]
  );

  function addIncomingFiles(fileList: FileList | null) {
    if (!fileList || disabled) return;
    setValidationError(null);

    const maxBytes = maxFileSizeMb * 1024 * 1024;
    const errors: string[] = [];
    const additions: SelectedMediaFile[] = [];

    for (const file of Array.from(fileList)) {
      if (files.length + additions.length >= maxFiles) {
        errors.push(`Maximum ${maxFiles} files per upload batch.`);
        break;
      }
      if (!ACCEPTED_TYPES.has(file.type.toLowerCase())) {
        errors.push(`"${file.name}" is not a supported format (JPG, PNG, WEBP, MP4, MOV, WEBM).`);
        continue;
      }
      if (file.size > maxBytes) {
        errors.push(`"${file.name}" exceeds the ${maxFileSizeMb}MB limit.`);
        continue;
      }

      additions.push({
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        previewUrl: URL.createObjectURL(file),
        kind: file.type.startsWith('video/') ? 'video' : 'image',
      });
    }

    if (errors.length > 0) {
      setValidationError(errors[0]);
    }
    if (additions.length > 0) {
      onFilesChange([...files, ...additions]);
    }
  }

  function removeFile(id: string) {
    const target = files.find((f) => f.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    onFilesChange(files.filter((f) => f.id !== id));
  }

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload travel photos and videos"
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          addIncomingFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all ${
          isDragging
            ? 'border-lavender-500 bg-lavender-50/70'
            : 'border-stone-300 bg-surface hover:border-stone-400 hover:bg-stone-50/70'
        } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-lavender-50 text-lavender-600">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-base font-semibold text-charcoal">
          Drop your travel photos and videos here
        </p>
        <p className="mt-1 text-sm text-muted">
          or <span className="font-medium text-lavender-600 underline underline-offset-4">browse files</span> from your device
        </p>
        <p className="mt-3 text-xs text-muted">
          Supported: JPG, PNG, WEBP, MP4, MOV, WEBM • Max {maxFileSizeMb}MB per file • Up to {maxFiles} files
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          disabled={disabled}
          accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(e) => {
            addIncomingFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {validationError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {files.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>{files.length} file{files.length === 1 ? '' : 's'} queued ({totalSizeLabel})</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                files.forEach((f) => URL.revokeObjectURL(f.previewUrl));
                onFilesChange([]);
              }}
              className="text-stone-500 hover:text-charcoal"
            >
              Clear all
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {files.map((item) => (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-sm"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-stone-100">
                  {item.kind === 'image' ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <video
                      src={item.previewUrl}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeFile(item.id)}
                  aria-label={`Remove ${item.file.name}`}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-charcoal/80 text-white opacity-90 transition hover:bg-charcoal"
                >
                  <X className="h-3.5 w-3.5" />
                </button>

                <div className="flex items-center gap-1.5 px-2.5 py-2 text-xs">
                  {item.kind === 'video' ? (
                    <Film className="h-3.5 w-3.5 shrink-0 text-lavender-600" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-peach-500" />
                  )}
                  <span className="truncate font-medium text-charcoal">{item.file.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-muted">
                    {formatBytes(item.file.size)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
