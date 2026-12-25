import { useEffect, useMemo, useState, type InputHTMLAttributes } from "react";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { parsePhone } from "@/lib/phone";

/** Dial codes offered first (default Azerbaijan); any other valid +E.164 number can still be typed in full. */
export const PHONE_COUNTRIES = [
  { iso: "AZ", dial: "994" },
  { iso: "DE", dial: "49" },
  { iso: "TR", dial: "90" },
  { iso: "GE", dial: "995" },
  { iso: "UA", dial: "380" },
  { iso: "RU", dial: "7" },
  { iso: "KZ", dial: "7" },
  { iso: "UZ", dial: "998" },
  { iso: "PK", dial: "92" },
  { iso: "IN", dial: "91" },
  { iso: "BD", dial: "880" },
  { iso: "NG", dial: "234" },
  { iso: "EG", dial: "20" },
  { iso: "PL", dial: "48" },
  { iso: "GB", dial: "44" },
  { iso: "US", dial: "1" },
] as const;

/** Splits a stored E.164 value into country (longest matching dial code) and national digits. */
export const splitE164 = (value: string): { iso: string; national: string } => {
  const v = value.trim();
  if (!v.startsWith("+")) return { iso: "AZ", national: v };
  const digits = v.slice(1).replace(/\D/g, "");
  const hit = [...PHONE_COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => digits.startsWith(c.dial));
  if (!hit) return { iso: "AZ", national: v }; // unknown prefix: keep the full "+…" in the box
  // "7": Russia unless the number is Kazakh (6xx / 7xx national).
  const iso = hit.dial === "7" && /^7[67]/.test(digits) ? "KZ" : hit.iso;
  return { iso, national: digits.slice(hit.dial.length) };
};

/** Composes the E.164 value; empty national part → ''. A typed "+…" is taken as a full international number. */
export const composeE164 = (iso: string, national: string): string => {
  const n = national.trim();
  if (!n) return "";
  if (n.startsWith("+") || n.startsWith("00")) return n;
  const dial = PHONE_COUNTRIES.find((c) => c.iso === iso)?.dial ?? "994";
  const digits = n.replace(/\D/g, "").replace(/^0+/, "");
  return digits ? `+${dial}${digits}` : "";
};

export type PhoneFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & {
  id: string;
  /** E.164 value ("+4915112345678") or '' */
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  selectClassName?: string;
  /** Icon drawn inside the number input (left); pass a matching pl-10 in className. */
  icon?: LucideIcon;
};

/** Country-code select + national number; the parent always gets (and stores) the E.164 string. */
export const PhoneField = ({
  id,
  value,
  onChange,
  invalid,
  className,
  selectClassName,
  icon: Icon,
  ...rest
}: PhoneFieldProps) => {
  const { t, i18n } = useTranslation();
  const initial = useMemo(() => splitE164(value), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [iso, setIso] = useState(initial.iso);
  const [national, setNational] = useState(initial.national);

  // External changes (form reset, loaded profile) that differ from what we last emitted.
  useEffect(() => {
    if (value !== composeE164(iso, national)) {
      const s = splitE164(value);
      setIso(s.iso);
      setNational(s.national);
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const names = useMemo(() => {
    try {
      return new Intl.DisplayNames([i18n.language || "az"], { type: "region" });
    } catch {
      return null;
    }
  }, [i18n.language]);

  const emit = (nextIso: string, nextNational: string) =>
    onChange(composeE164(nextIso, nextNational));

  return (
    <div className="flex flex-col gap-2 min-[420px]:flex-row">
      <select
        aria-label={t("ui.phone.country")}
        title={names?.of(iso) ?? undefined}
        className={clsx(
          "input w-full shrink-0 min-[420px]:w-[7.75rem]",
          selectClassName,
        )}
        value={iso}
        onChange={(e) => {
          setIso(e.target.value);
          emit(e.target.value, national);
        }}
      >
        {PHONE_COUNTRIES.map((c) => (
          <option key={c.iso} value={c.iso}>
            {c.iso} +{c.dial}
          </option>
        ))}
      </select>
      <div className="relative min-w-0 flex-1">
        {Icon && (
          <Icon
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
        )}
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          maxLength={40}
          placeholder="50 123 45 67"
          {...rest}
          className={clsx(
            "input w-full min-w-0",
            invalid && "border-danger",
            className,
          )}
          value={national}
          onChange={(e) => {
            setNational(e.target.value);
            emit(iso, e.target.value);
          }}
          onBlur={(e) => {
            const r = parsePhone(composeE164(iso, national));
            if (r.ok) {
              const s = splitE164(r.value);
              setIso(s.iso);
              setNational(s.national);
            }
            rest.onBlur?.(e);
          }}
          aria-invalid={invalid || undefined}
        />
      </div>
    </div>
  );
};
