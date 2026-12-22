import { prisma } from '../../db.js';
import { cached } from '../cache.js';
import { openVacancyWhere } from '../vacancies.js';
import { getMapSettings, publicMap } from './map.js';

/**
 * Home counters: workers placed (the public placement map total: approved / arrived cases + admin-entered past placements,
 * cities with at least 3 workers only, same switch as the map) and the open vacancies people can apply to now.
 * Counts only, no personal data. `placed` is null when the map is off or has nothing to show.
 */
export interface HomeStats {
  placed: number | null;
  vacancies: number;
  /** Admin label "since <year>" for the placed figure (growth map settings); left out when there is none. */
  sinceYear?: number;
}

export const publicHomeStats = (): Promise<HomeStats> =>
  cached('growth:home-stats', async () => {
    const [map, vacancies, settings] = await Promise.all([publicMap(), prisma.vacancy.count({ where: openVacancyWhere() }), getMapSettings()]);
    const placed = map.enabled && map.total > 0 ? map.total : null;
    return { placed, vacancies, ...(placed !== null && settings.sinceYear ? { sinceYear: settings.sinceYear } : {}) };
  });
