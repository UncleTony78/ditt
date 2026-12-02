"use client";

import { useEffect } from "react";

/** Opens the print dialog straight away; the bar itself never prints. */
export function PrintBar({ title }: { title: string }) {
  useEffect(() => {
    document.title = title;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [title]);

  return (
    <div className="print__bar type">
      <span>
        To save a PDF, choose <b>Save as PDF</b> as the printer.
      </span>
      <span className="print__spacer" />
      <button type="button" className="btn btn--solid" onClick={() => window.print()}>
        Print or save as PDF
      </button>
      <button type="button" className="btn" onClick={() => window.close()}>
        Close
      </button>
    </div>
  );
}
