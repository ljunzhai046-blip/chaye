import { readFile, writeFile } from 'node:fs/promises';

// 输入 ChinaGeoJson 的 DataV info.json，只提取名称、区划代码、层级和公开中心点。
// 用法：node scripts/build-weather-regions.mjs <info.json> <台湾县市 GeoJSON> <台湾乡镇 GeoJSON>
const [inputPath, countiesPath, townsPath] = process.argv.slice(2);
if (!inputPath || !countiesPath || !townsPath) throw new Error('请提供三份区划数据文件');
const readJson = async (path) => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
const [source, counties, towns] = await Promise.all([inputPath, countiesPath, townsPath].map(readJson));
const childrenOf = (region) => source[region.adcode]?.children ?? [];

function compact(region) {
  return {
    code: String(region.adcode),
    name: region.name,
    center: region.center.map((coordinate) => Number(coordinate.toFixed(3))),
  };
}

function cityWithDistricts(city, districts) {
  return { ...compact(city), districts: districts.filter((item) => item.center).map(compact) };
}

// 补充数据只提供边界。取面积最大的一块陆地的外环重心，避免远处小岛影响天气点位。
function approximateCenter(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let largestArea = 0;
  let center;
  for (const [outerRing] of polygons) {
    let area = 0;
    let longitudeSum = 0;
    let latitudeSum = 0;

    // 将首点平移为原点，减少长坐标相乘后的舍入误差。
    const [originX, originY] = outerRing[0];
    for (let index = 1; index < outerRing.length; index += 1) {
      const [x1, y1] = outerRing[index - 1];
      const [x2, y2] = outerRing[index];
      const cross = (x1 - originX) * (y2 - originY) - (x2 - originX) * (y1 - originY);
      area += cross;
      longitudeSum += (x1 + x2 - 2 * originX) * cross;
      latitudeSum += (y1 + y2 - 2 * originY) * cross;
    }
    if (Math.abs(area) > largestArea) {
      largestArea = Math.abs(area);
      center = [originX + longitudeSum / (3 * area), originY + latitudeSum / (3 * area)];
    }
  }
  return center.map((coordinate) => Number(coordinate.toFixed(3)));
}

function taiwanCities() {
  return counties.features.map(({ properties, geometry }) => ({
    code: properties.COUNTYCODE,
    name: properties.COUNTYNAME,
    center: approximateCenter(geometry),
    districts: towns.features
      .filter((feature) => feature.properties.COUNTYNAME === properties.COUNTYNAME)
      .map((feature) => ({
        code: feature.properties.TOWNCODE,
        name: feature.properties.TOWNNAME,
        center: approximateCenter(feature.geometry),
      })),
  }));
}

const regions = source[100000].children.map((province) => {
  if (province.adcode === 710000) {
    return { code: String(province.adcode), name: province.name, cities: taiwanCities() };
  }
  const children = childrenOf(province);
  const cities = children
    .filter((child) => child.level === 'city' && child.center)
    .map((city) => cityWithDistricts(city, childrenOf(city)));
  const directDistricts = children.filter((child) => child.level === 'district');

  // 北京、上海等地由省级直接挂区县，在市级下拉中保留一个同名入口。
  if (!cities.length || directDistricts.length) {
    cities.push(cityWithDistricts(province, directDistricts));
  }
  return { code: String(province.adcode), name: province.name, cities };
});

// 一市一行便于按代码搜索，文件也比原始地图数据小。
const rows = regions.map((province) => {
  const { code, name, cities } = province;
  const provinceHeader = JSON.stringify({ code, name }).slice(0, -1);
  return `  ${provinceHeader},"cities":[\n${cities.map((city) => `    ${JSON.stringify(city)}`).join(',\n')}\n  ]}`;
});
await writeFile(new URL('../dist/assets/weather-regions.json', import.meta.url),
  `[\n${rows.join(',\n')}\n]\n`, 'utf8');
