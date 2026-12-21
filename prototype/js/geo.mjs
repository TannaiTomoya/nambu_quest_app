// みちのく潮風トレイルQ&A集 別添6（PDF p.57）の駐車場代表点。施設入口や歩行経路ではない。
export const sites = [
  [40.41014927, 141.7155781], // 種市駅南側
  [40.40623622, 141.7195175], // ウニーク
  [40.40267244, 141.7196147], // 種市海浜公園
  // 公式アクセス図と地理院地図・空中写真から読図した旧宿戸中学校の建物周辺。
  [40.36791, 141.74757], // ヒロノット（施設入口の実測座標ではない）
];

export const radius = 120;
export const maxAccuracy = 60;

const radians = degrees => degrees * Math.PI / 180;

export function metres([lat, lon], [lat2, lon2]) {
  const haversine = Math.sin(radians(lat2 - lat) / 2) ** 2
    + Math.cos(radians(lat)) * Math.cos(radians(lat2))
    * Math.sin(radians(lon2 - lon) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export function withinSite(distance, accuracy) {
  return Number.isFinite(accuracy) && accuracy > 0 && accuracy <= maxAccuracy
    && Number.isFinite(distance) && distance >= 0 && distance + accuracy <= radius;
}

// GeolocationCoordinates の値を保存したり、結果に含めたりしない。
export function measure({ latitude, longitude, accuracy }) {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
      !Number.isFinite(accuracy) || accuracy <= 0) return null;

  const distances = sites.map(point => metres([latitude, longitude], point));
  const closest = distances.indexOf(Math.min(...distances));
  return { distances, closest, arrived: withinSite(distances[closest], accuracy) };
}
