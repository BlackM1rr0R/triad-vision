import { describe, expect, it } from 'vitest';
import { GERMAN_MISSIONS, missionGroupOf, missionGroups } from './germanMissions';
import { isAppointmentTz, tzForPlace } from './appointmentTz';

describe('German missions', () => {
  it('lists the missions of the international candidates with their IANA zones', () => {
    expect(missionGroupOf('PK')?.tz).toBe('Asia/Karachi');
    expect(missionGroupOf('IN')?.missions).toHaveLength(5);
    expect(missionGroupOf('NG')?.tz).toBe('Africa/Lagos');
    expect(missionGroupOf('BD')?.tz).toBe('Asia/Dhaka');
    expect(missionGroupOf('EG')?.tz).toBe('Africa/Cairo');
    expect(missionGroupOf('PH')?.tz).toBe('Asia/Manila');
    expect(missionGroupOf('KE')?.tz).toBe('Africa/Nairobi');
    expect(missionGroupOf('OTHER')).toBeNull();
  });

  it('every mission name, in every language, resolves to its group zone (the stored appointment zone)', () => {
    for (const g of GERMAN_MISSIONS) {
      expect(isAppointmentTz(g.tz)).toBe(true);
      for (const m of g.missions) for (const name of Object.values(m)) expect([g.code, tzForPlace(name)]).toEqual([g.code, g.tz]);
    }
  });

  it('puts the home country first (Azerbaijan by default)', () => {
    expect(missionGroups('en', '')[0].country).toBe('Azerbaijan');
    expect(missionGroups('en', '', 'IN')[0].country).toBe('India');
    expect(missionGroups('en', 'lagos').map((g) => g.options[0].label)).toEqual(['German Consulate General Lagos']);
  });
});
