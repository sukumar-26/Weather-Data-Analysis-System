export function coordinateLabel(latitude: number, longitude: number): string {
  return `${Math.abs(latitude).toFixed(4)}° ${latitude < 0 ? "S" : "N"}, ${Math.abs(longitude).toFixed(4)}° ${longitude < 0 ? "W" : "E"}`;
}

export function bearingFrom(lat1: number, lon1: number, lat2: number, lon2: number): { degrees: number; direction: string } | null {
  if (Math.abs(lat1 - lat2) < 0.00001 && Math.abs(lon1 - lon2) < 0.00001) return null;
  const rad = (n: number) => n * Math.PI / 180;
  const delta = rad(lon2 - lon1);
  const y = Math.sin(delta) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(delta);
  const angle = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return { degrees: Math.round(angle) % 360, direction: directions[Math.round(angle / 45) % 8] };
}
