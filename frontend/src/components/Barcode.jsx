import { hashNum } from "../lib/api";

export const Barcode = ({ id = "", className = "" }) => {
  let h = hashNum(id || "sniffr");
  const bars = Array.from({ length: 34 }, () => { h = (h * 1103515245 + 12345) >>> 0; return 1 + (h % 4); });
  const code = `snf-${String(hashNum(id) % 100000).padStart(5, "0")}-paw`;
  return (
    <div data-testid="pet-barcode-footer" className={`flex items-end gap-2 ${className}`}>
      <div className="flex items-end h-6 gap-[1.5px]">
        {bars.map((w, i) => <span key={i} style={{ width: w, height: i % 7 === 0 ? 24 : 20 }} className="bg-[var(--text)] block" />)}
      </div>
      <div className="leading-none">
        <div className="f-mono text-[16px] text-[var(--text-muted)]">pet id</div>
        <div className="f-mono text-[16px] font-bold">{code}</div>
      </div>
    </div>
  );
};
