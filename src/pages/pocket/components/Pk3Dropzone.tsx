import { AlertCircle, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

interface Pk3DropzoneProps {
  onFileSelected: (file: File) => void;
  error: string | null;
}

export function Pk3Dropzone({ onFileSelected, error }: Pk3DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <div className='space-y-4'>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
          isDragging
            ? 'border-[#0d9488] bg-[#dcf1f1]/60 scale-[1.01]'
            : 'border-teal-300 bg-white/85 hover:border-[#0d9488] hover:bg-[#dcf1f1]/30'
        }`}
      >
        <input
          ref={inputRef}
          type='file'
          accept='.pk3'
          className='hidden'
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className='mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-teal-100 text-[#0d9488]'>
          <Upload className='h-7 w-7' />
        </div>
        <h2 className='text-lg font-bold text-[#115e59]'>點擊或拖放上傳 .pk3 檔案</h2>
        <p className='mt-2 text-sm text-slate-600'>
          支援第三世代（紅寶石 / 藍寶石 / 綠寶石 / 火紅 / 葉綠）的 .pk3 檔案
        </p>
        <p className='mt-1 text-xs text-slate-400'>
          所有運算皆於瀏覽器本地執行，不會上傳檔案至伺服器
        </p>
      </div>

      {error && (
        <div className='flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800'>
          <AlertCircle className='mt-0.5 h-5 w-5 shrink-0 text-red-600' />
          <div>
            <p className='font-semibold'>無法讀取檔案</p>
            <p className='mt-0.5'>{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
