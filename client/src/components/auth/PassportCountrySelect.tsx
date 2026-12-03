import { useTranslation } from 'react-i18next';
import { registerCopy } from '@/i18n';
import { pagesPassport } from '@/i18n/pagesPassport';
import { PASSPORT_COUNTRIES, type PassportCountry } from '@/lib/passportNumber';

registerCopy(pagesPassport);

/** Country that issued the passport; decides the number format (lib/passportNumber). */
export const PassportCountrySelect = ({ value, onChange, id, className = 'input' }: { value: PassportCountry; onChange: (c: PassportCountry) => void; id?: string; className?: string }) => {
  const { t } = useTranslation();
  return (
    <select id={id} className={className} aria-label={t('passportNumber.country')} value={value} onChange={(e) => onChange(e.target.value as PassportCountry)}>
      {PASSPORT_COUNTRIES.map((c) => (
        <option key={c} value={c}>
          {t(`passportNumber.countries.${c}`)}
        </option>
      ))}
    </select>
  );
};
