import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun, type Icon } from '@phosphor-icons/react';

// WMO hava kodları: https://open-meteo.com/en/docs
const CONDITIONS: [codes: number[], label: string, icon: Icon][] = [
  [[0], 'Açık', Sun],
  [[1], 'Az bulutlu', CloudSun],
  [[2], 'Parçalı bulutlu', CloudSun],
  [[3], 'Kapalı', Cloud],
  [[45, 48], 'Sisli', CloudFog],
  [[51, 53, 55, 56, 57], 'Çisenti', CloudRain],
  [[61, 63, 65, 66, 67], 'Yağmurlu', CloudRain],
  [[71, 73, 75, 77, 85, 86], 'Karlı', CloudSnow],
  [[80, 81, 82], 'Sağanak', CloudRain],
  [[95, 96, 99], 'Gök gürültülü', CloudLightning],
];

export function describeWeather(code: number): { label: string; Icon: Icon } {
  const match = CONDITIONS.find(([codes]) => codes.includes(code));
  return match ? { label: match[1], Icon: match[2] } : { label: 'Bilinmiyor', Icon: Cloud };
}
