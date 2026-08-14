import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

/**
 * Campo numérico que deixa apagar tudo (não força "1" ou "0" enquanto digita).
 * O valor só é normalizado quando o campo perde o foco ou ao enviar.
 */
export function NumberField({
  id,
  value,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  onChange,
  onCommit,
  className,
  placeholder,
}: {
  id?: string;
  value: number | null;
  min?: number;
  max?: number;
  onChange: (value: number | null) => void;
  onCommit?: (value: number) => void;
  className?: string;
  placeholder?: string;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));

  useEffect(() => {
    const current = text === "" ? null : Number(text);
    if (current !== value) setText(value === null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleChange = (raw: string) => {
    const negative = min < 0 && raw.trim().startsWith("-");
    const digits = (negative ? "-" : "") + raw.replace(/[^\d]/g, "");
    setText(digits);
    onChange(digits === "" || digits === "-" ? null : Number(digits));
  };

  const handleBlur = () => {
    if (text === "" || text === "-") {
      setText(String(min));
      onChange(min);
      onCommit?.(min);
      return;
    }
    const clamped = Math.min(max, Math.max(min, Number(text)));
    setText(String(clamped));
    onChange(clamped);
    onCommit?.(clamped);
  };

  return (
    <Input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      className={className}
      value={text}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={handleBlur}
    />
  );
}
