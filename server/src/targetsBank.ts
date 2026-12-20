export interface BankTarget {
  text: string;
  shortLabel: string;
}

export const TARGETS_BANK: BankTarget[] = [
  { text: 'Чихуахуа на поводке или на руках', shortLabel: 'Чихуахуа' },
  { text: 'Красная машина Toyota', shortLabel: 'Toyota' },
  { text: 'Ребёнок на велосипеде', shortLabel: 'Велосипед' },
  { text: 'Вывеска с котом или собакой', shortLabel: 'Вывеска' },
  { text: 'Жёлтый школьный автобус', shortLabel: 'Автобус' },
  { text: 'Фургон с мороженым', shortLabel: 'Мороженое' },
  { text: 'Человек с зонтом в солнечную погоду', shortLabel: 'Зонт' },
  { text: 'Граффити с животным или персонажем', shortLabel: 'Граффити' },
  { text: 'Две одинаковые машины рядом', shortLabel: 'Близнецы' },
  { text: 'Статуя с птицей на голове', shortLabel: 'Статуя' },
  { text: 'Трамвай на перекрёстке', shortLabel: 'Трамвай' },
  { text: 'Розовая витрина пекарни или кафе', shortLabel: 'Пекарня' },
  { text: 'Собака, сидящая у входа в магазин', shortLabel: 'Собака' },
  { text: 'Курьер с большой сумкой доставки', shortLabel: 'Курьер' },
  { text: 'Красный двухэтажный автобус', shortLabel: 'Даблдекер' },
  { text: 'Уличный музыкант с гитарой', shortLabel: 'Музыкант' },
  { text: 'Кошка на подоконнике или крыше машины', shortLabel: 'Кошка' },
  { text: 'Полицейская машина с мигалкой', shortLabel: 'Полиция' },
  { text: 'Человек на скейте или лонгборде', shortLabel: 'Скейт' },
  { text: 'Винтажный ретро-автомобиль', shortLabel: 'Ретро-авто' },
  { text: 'Жёлтое такси на оживлённой улице', shortLabel: 'Такси' },
  { text: 'Кабриолет с откинутой крышей', shortLabel: 'Кабриолет' },
  { text: 'Пожарная машина', shortLabel: 'Пожарная' },
  { text: 'Человек в деловом костюме на самокате', shortLabel: 'Самокат' },
  { text: 'Пальма рядом со светофором', shortLabel: 'Пальма' },
  { text: 'Уличный цветочный киоск', shortLabel: 'Цветы' },
  { text: 'Красный почтовый ящик или будка', shortLabel: 'Будка' },
  { text: 'Мотоцикл с коляской или скутер с доставкой', shortLabel: 'Скутер' },
  { text: 'Большие уличные часы на здании', shortLabel: 'Часы' },
  { text: 'Человек, который машет камере Google', shortLabel: 'Привет!' },
  { text: 'Котёнок или щенок на руках', shortLabel: 'Питомец' },
  { text: 'Оранжевый строительный экскаватор', shortLabel: 'Экскаватор' },
  { text: 'Необычный дорожный знак с животным', shortLabel: 'Знак' },
  { text: 'Ресторан с уличными столиками под навесом', shortLabel: 'Терраса' },
  { text: 'Голуби, окружившие скамейку', shortLabel: 'Голуби' },
  { text: 'Фиолетовая или салатовая машина', shortLabel: 'Яркое авто' },
  { text: 'Велосипед с корзинкой для цветов', shortLabel: 'Корзинка' },
  { text: 'Уличный киоск с шаурмой или тако', shortLabel: 'Стритфуд' },
  { text: 'Фонтан на городской площади', shortLabel: 'Фонтан' },
  { text: 'Магазин виниловых пластинок или комиксов', shortLabel: 'Винил' },
  { text: 'Лодка или яхта у городской набережной', shortLabel: 'Яхта' },
  { text: 'Человек с огромным чемоданом', shortLabel: 'Чемодан' },
  { text: 'Колесо обозрения на горизонте', shortLabel: 'Колесо' },
  { text: 'Мост с арками через реку', shortLabel: 'Мост' },
  { text: 'Белый лимузин или свадебная машина', shortLabel: 'Лимузин' },
  { text: 'Светофор со смешным человечком', shortLabel: 'Светофор' },
  { text: 'Неоновая вывеска на японском или корейском', shortLabel: 'Неон' },
  { text: 'Скейтпарк или баскетбольная площадка', shortLabel: 'Спорт' },
  { text: 'Автомат с напитками на улице', shortLabel: 'Автомат' },
  { text: 'Дерево, растущее прямо посреди тротуара', shortLabel: 'Дерево' }
];

export function makeShortLabel(text: string): string {
  const clean = text.trim();
  if (!clean) return 'Цель';
  const words = clean.split(/\s+/);
  if (clean.length <= 13) return clean;
  const first = words[0];
  if (first.length >= 4 && first.length <= 13) return first;
  if (words.length >= 2 && (words[0] + ' ' + words[1]).length <= 14) {
    return words[0] + ' ' + words[1];
  }
  return clean.slice(0, 12) + '…';
}
