'use client';

import { PrinterIcon } from 'lucide-react';

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn-primary btn-sm inline-flex">
      <PrinterIcon className="h-4 w-4" /> Print receipt
    </button>
  );
}
