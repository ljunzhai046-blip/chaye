import { english, t } from './locale.js';
// 省、市、区县逐级展开。只有打开菜单或恢复已保存地区时才加载数据。
export function createWeatherPicker(onChange) {
  const provinceSelect = document.querySelector('#weather-province');
  const citySelect = document.querySelector('#weather-city');
  const districtSelect = document.querySelector('#weather-district');
  let provinces = [];
  let englishNames = {};
  const label = region => englishNames[region.name] ?? region.name;
  let loading;

  function populate(select, options, placeholder, value = '') {
    const items = options.map((option) => new Option(label(option), option.code));
    select.replaceChildren(new Option(t(placeholder), ''), ...items);
    select.value = value;
    select.disabled = !items.length;
  }

  function findRegion(options, code) {
    return options.find((option) => option.code === code);
  }

  function currentProvince() {
    return findRegion(provinces, provinceSelect.value);
  }

  function currentCity() {
    return findRegion(currentProvince()?.cities ?? [], citySelect.value);
  }

  function selection() {
    const province = currentProvince();
    const city = currentCity();
    if (!city) return null;

    const district = findRegion(city.districts, districtSelect.value);
    const names = [province, city, district].filter(Boolean).map(label);
    return {
      name: [...new Set(names)].join(' · '),
      center: (district ?? city).center,
      codes: [province.code, city.code, district?.code ?? ''],
    };
  }

  function setDistricts(districtCode) {
    const city = currentCity();
    const districts = city?.districts ?? [];
    const placeholder = city ? (districts.length ? '全市 / 选择区县' : '按市级查询') : '选择区县';
    populate(districtSelect, districts, placeholder, districtCode);
  }

  function setCities(cityCode, districtCode) {
    const cities = currentProvince()?.cities ?? [];
    const selectedCode = cityCode || (cities.length === 1 ? cities[0].code : '');
    populate(citySelect, cities, '选择地市', selectedCode);
    setDistricts(districtCode);
  }

  function load() {
    if (!loading) {
      const files = ['assets/weather-regions.json'];
      if (english) files.push('assets/weather-names-en.json');
      loading = Promise.all(files.map(async file => {
        const response = await fetch(new URL(file, import.meta.url));
        if (!response.ok) throw new Error('Weather region data unavailable');
        return response.json();
      }))
        .then(([data, names]) => {
          englishNames = names ?? {};
          provinces = data;
          populate(provinceSelect, provinces, '选择省份');
        })
        .catch((error) => {
          loading = undefined;
          throw error;
        });
    }
    return loading;
  }

  function restore([provinceCode, cityCode, districtCode]) {
    provinceSelect.value = provinceCode;
    setCities(cityCode, districtCode);
    const region = selection();
    // 如果旧代码已不存在，保留可识别选项，等用户确认后再查天气。
    return region?.codes[2] === districtCode ? region : null;
  }

  provinceSelect.addEventListener('change', () => {
    setCities();
    onChange(selection());
  });
  citySelect.addEventListener('change', () => {
    setDistricts();
    onChange(selection());
  });
  districtSelect.addEventListener('change', () => onChange(selection()));

  return { load, selection, restore };
}
