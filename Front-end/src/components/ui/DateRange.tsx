import { TextInput } from './Field';

interface DateRangeProps {
  from: string;
  to: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
}

/** فلتر الفترة: "من تاريخ" و"إلى تاريخ" بعناوين ظاهرة عشان يتفهموا */
export default function DateRange({ from, to, onFromChange, onToChange }: DateRangeProps) {
  return (
    <>
      <label className="flex items-center gap-1.5">
        <span className="shrink-0 text-xs font-medium text-sage-600">من</span>
        <TextInput type="date" value={from} onChange={(e) => onFromChange(e.target.value)} className="w-40" aria-label="من تاريخ" />
      </label>
      <label className="flex items-center gap-1.5">
        <span className="shrink-0 text-xs font-medium text-sage-600">إلى</span>
        <TextInput type="date" value={to} onChange={(e) => onToChange(e.target.value)} className="w-40" aria-label="إلى تاريخ" />
      </label>
    </>
  );
}
