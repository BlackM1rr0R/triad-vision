import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { registerCopy } from '@/i18n';
import { pagesPassport } from '@/i18n/pagesPassport';
import { PASSPORT_COUNTRIES, type PassportCountry } from '@/lib/passportNumber';

registerCopy(pagesPassport);

/**
 * Country that issued the passport; decides the number format (lib/passportNumber).
 * Own chevron with `appearance-none`: a native select ignores padding-left in Safari / iOS, so a leading field icon
 * (Register: `pl-10`) overlapped the first letter. Spacing around the field goes on `wrapperClassName`.
 */
export const PassportCountrySelect = ({
  value,
  onChange,
  id,
  className = 'input',
  wrapperClassName,
}: {
  value: PassportCountry;
  onChange: (c: PassportCountry) => void;
  id?: string;
  className?: string;
  wrapperClassName?: string;
}) => {
  const { t } = useTranslation();
  return (
    <div className={clsx('relative', wrapperClassName)}>
      <select id={id} className={clsx(className, 'cursor-pointer appearance-none pr-10')} aria-label={t('passportNumber.country')} value={value} onChange={(e) => onChange(e.target.value as PassportCountry)}>
        {PASSPORT_COUNTRIES.map((c) => (
          <option key={c} value={c}>
            {t(`passportNumber.countries.${c}`)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  );
};
