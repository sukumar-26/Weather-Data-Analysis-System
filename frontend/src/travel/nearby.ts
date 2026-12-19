export interface MapPoint {
  name: string;
  latitude: number;
  longitude: number;
}

export interface NearbyPlace extends MapPoint {
  id: string;
  description: string;
  category: string;
  views_7d: number | null;
  url: string;
  distance_km?: number;
  snapshot_date?: string;
}
