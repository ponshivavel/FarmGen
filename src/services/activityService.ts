import { RecentActivityItem } from '../types/farm';
import { IS_DEMO_MODE } from '../config/constants';

/**
 * Activity Service
 * Logs farm events, satellite passes, sensor updates, and price refresh cycles.
 */
export async function getRecentActivity(): Promise<RecentActivityItem[]> {
  await new Promise((res) => setTimeout(res, 100));

  if (IS_DEMO_MODE) {
    return [
      {
        id: 'act-1',
        title: 'Weather forecast updated',
        date: '20 Aug 2026',
        type: 'weather',
        description: '7-day forecast refreshed from meteorological models',
      },
      {
        id: 'act-2',
        title: 'Market price updated',
        date: '20 Aug 2026',
        type: 'market',
        description: 'Karur Mandi tomato arrivals priced at ₹2,850/qtl',
      },
      {
        id: 'act-3',
        title: 'Satellite analysis completed',
        date: '18 Aug 2026',
        type: 'satellite',
        description: 'Sentinel-2 multispectral vegetation index calculated at 0.70',
      },
      {
        id: 'act-4',
        title: 'Farm boundary saved',
        date: '17 Aug 2026',
        type: 'farm',
        description: '4.2 acres polygon calibrated for Green Valley Farm',
      },
    ];
  }

  return [];
}
