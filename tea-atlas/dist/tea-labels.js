import { englishTeaNames } from './tea-catalogue.js';
import { english } from './locale.js';
// 仅声明本站这六张普洱卡的展示类型；山头名称本身并不限定生熟工艺。
const puerKinds = new Map([
  ['老班章', '生'],
  ['冰岛普洱', '生'],
  ['易武普洱', '生'],
  ['景迈普洱', '生'],
  ['昔归普洱', '生'],
  ['普洱熟茶', '熟'],
]);

export function teaDisplayName(name) {
  const kind = puerKinds.get(name);
  const label = englishTeaNames.get(name);
  if (english && label) {
    return kind === '生' ? label + ' (raw)' : label;
  }
  return kind ? `（${kind}）${name}` : name;
}

export function puerKind(name) {
  return puerKinds.get(name) || '';
}
