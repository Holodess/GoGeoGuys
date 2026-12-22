import { PackId } from './types.js';

export interface BankTarget {
  text: string;
  shortLabel: string;
}

export const TARGET_PACKS: Record<PackId, BankTarget[]> = {
  classic: [
    { text: 'Чихуахуа на поводке или на руках', shortLabel: 'Чихуахуа' },
    { text: 'Красная машина Toyota', shortLabel: 'Toyota' },
    { text: 'Ребёнок на велосипеде', shortLabel: 'Велосипед' },
    { text: 'Жёлтое такси на оживлённой улице', shortLabel: 'Такси' },
    { text: 'Граффити с животным или персонажем', shortLabel: 'Граффити' },
    { text: 'Фонтан на городской площади', shortLabel: 'Фонтан' },
    { text: 'Красный почтовый ящик или будка', shortLabel: 'Будка' },
    { text: 'Трамвай на перекрёстке', shortLabel: 'Трамвай' },
    { text: 'Ресторан с уличными столиками под навесом', shortLabel: 'Терраса' },
    { text: 'Уличный цветочный киоск', shortLabel: 'Цветы' },
    { text: 'Курьер с большой сумкой доставки', shortLabel: 'Курьер' },
    { text: 'Большие уличные часы на здании', shortLabel: 'Часы' },
    { text: 'Человек с зонтом в солнечную погоду', shortLabel: 'Зонт' },
    { text: 'Вывеска с котом или собакой', shortLabel: 'Вывеска' },
    { text: 'Мост с арками через реку', shortLabel: 'Мост' },
    { text: 'Автомат с напитками на улице', shortLabel: 'Автомат' }
  ],
  cars: [
    { text: 'Жёлтое такси на оживлённой улице', shortLabel: 'Такси' },
    { text: 'Полицейская машина с мигалкой', shortLabel: 'Полиция' },
    { text: 'Машина скорой помощи', shortLabel: 'Скорая' },
    { text: 'Кабриолет с откинутой крышей', shortLabel: 'Кабриолет' },
    { text: 'Пожарная машина', shortLabel: 'Пожарная' },
    { text: 'Жёлтый школьный автобус', shortLabel: 'Автобус' },
    { text: 'Красный двухэтажный автобус', shortLabel: 'Даблдекер' },
    { text: 'Винтажный ретро-автомобиль', shortLabel: 'Ретро-авто' },
    { text: 'Две одинаковые машины рядом', shortLabel: 'Близнецы' },
    { text: 'Фиолетовая или салатовая машина', shortLabel: 'Яркое авто' },
    { text: 'Фургон с мороженым', shortLabel: 'Мороженое' },
    { text: 'Оранжевый строительный экскаватор', shortLabel: 'Экскаватор' },
    { text: 'Белый лимузин или свадебная машина', shortLabel: 'Лимузин' },
    { text: 'Мотоцикл или скутер с доставкой', shortLabel: 'Скутер' },
    { text: 'Машина автошколы с наклейкой', shortLabel: 'Автошкола' },
    { text: 'Эвакуатор с автомобилем на платформе', shortLabel: 'Эвакуатор' }
  ],
  animals: [
    { text: 'Собака на поводке на прогулке', shortLabel: 'Собака' },
    { text: 'Кошка на подоконнике или крыше машины', shortLabel: 'Кошка' },
    { text: 'Голуби, окружившие скамейку', shortLabel: 'Голуби' },
    { text: 'Лошадь в поле или у дороги', shortLabel: 'Лошадь' },
    { text: 'Корова на пастбище', shortLabel: 'Корова' },
    { text: 'Чайка у воды или на фонаре', shortLabel: 'Чайка' },
    { text: 'Статуя животного на улице', shortLabel: 'Статуя' },
    { text: 'Овцы или козы на холме', shortLabel: 'Овцы' },
    { text: 'Утки в городском пруду', shortLabel: 'Утки' },
    { text: 'Вывеска ветеринарной клиники', shortLabel: 'Ветклиника' },
    { text: 'Собака, сидящая у входа в магазин', shortLabel: 'У входа' },
    { text: 'Необычный дорожный знак с животным', shortLabel: 'Знак' },
    { text: 'Зоомагазин с витриной', shortLabel: 'Зоомагазин' },
    { text: 'Котёнок или щенок на руках', shortLabel: 'Питомец' },
    { text: 'Статуя с птицей на голове', shortLabel: 'Птица' },
    { text: 'Граффити с животным на стене', shortLabel: 'Граффити' }
  ],
  city: [
    { text: 'Розовая витрина пекарни или кафе', shortLabel: 'Пекарня' },
    { text: 'Велопарковка с 5+ велосипедами', shortLabel: 'Велопарк' },
    { text: 'Уличный музыкант с гитарой', shortLabel: 'Музыкант' },
    { text: 'Книжный магазин с витриной', shortLabel: 'Книжный' },
    { text: 'Уличный цветочный киоск', shortLabel: 'Цветы' },
    { text: 'Велосипед с корзинкой для цветов', shortLabel: 'Корзинка' },
    { text: 'Мост с арками через реку', shortLabel: 'Мост' },
    { text: 'Трамвайная остановка в центре', shortLabel: 'Трамвай' },
    { text: 'Старинная башня с часами', shortLabel: 'Башня' },
    { text: 'Узкий переулок с брусчаткой', shortLabel: 'Брусчатка' },
    { text: 'Уличные гирлянды над дорогой', shortLabel: 'Гирлянды' },
    { text: 'Кинотеатр с яркой афишей', shortLabel: 'Кинотеатр' },
    { text: 'Магазин виниловых пластинок или комиксов', shortLabel: 'Винил' },
    { text: 'Лодка или яхта у городской набережной', shortLabel: 'Яхта' },
    { text: 'Дерево, растущее посреди тротуара', shortLabel: 'Дерево' },
    { text: 'Скейтпарк или баскетбольная площадка', shortLabel: 'Спорт' }
  ],
  hardcore: [
    { text: 'Человек, который машет камере Google', shortLabel: 'Привет!' },
    { text: 'Человек в костюме или маске', shortLabel: 'Костюм' },
    { text: 'Свадебная фотосессия на улице', shortLabel: 'Свадьба' },
    { text: 'Колесо обозрения на горизонте', shortLabel: 'Колесо' },
    { text: 'Поезд на железнодорожном переезде', shortLabel: 'Поезд' },
    { text: 'Паром с автомобилями у причала', shortLabel: 'Паром' },
    { text: 'Канатная дорога или фуникулёр', shortLabel: 'Канатка' },
    { text: 'Ветряная мельница или ветряк', shortLabel: 'Мельница' },
    { text: 'Американские горки в парке', shortLabel: 'Аттракцион' },
    { text: 'Машина с велосипедом на крыше', shortLabel: 'Вело-крыша' },
    { text: 'Человек на скейте или лонгборде', shortLabel: 'Скейт' },
    { text: 'Человек в деловом костюме на самокате', shortLabel: 'Самокат' },
    { text: 'Человек с огромным чемоданом', shortLabel: 'Чемодан' },
    { text: 'Стадион с открытыми трибунами', shortLabel: 'Стадион' },
    { text: 'Неоновая вывеска на японском или корейском', shortLabel: 'Неон' },
    { text: 'Пальма рядом со светофором', shortLabel: 'Пальма' }
  ],
  cis: [
    { text: 'Панельный дом с застеклёнными балконами', shortLabel: 'Панелька' },
    { text: 'Маршрутка или жёлтая Газель', shortLabel: 'Маршрутка' },
    { text: 'Вывеска «Продукты 24» или «Магазин»', shortLabel: 'Продукты' },
    { text: 'Классическая Лада или Жигули', shortLabel: 'Жигули' },
    { text: 'Гаражный кооператив', shortLabel: 'Гаражи' },
    { text: 'Синий или зелёный забор у стройки', shortLabel: 'Забор' },
    { text: 'Бабушка на лавочке у подъезда', shortLabel: 'Лавочка' },
    { text: 'Троллейбус с рогами на проводах', shortLabel: 'Троллейбус' },
    { text: 'Уличный киоск с шаурмой или самсой', shortLabel: 'Шаурма' },
    { text: 'Жёлтая газовая труба вдоль дома', shortLabel: 'Газ-труба' },
    { text: 'Дворовая детская площадка с горкой', shortLabel: 'Двор' },
    { text: 'Автобусная остановка с мозаикой', shortLabel: 'Остановка' },
    { text: 'Аптека с зелёным светящимся крестом', shortLabel: 'Аптека' },
    { text: 'Советский памятник на площади', shortLabel: 'Памятник' },
    { text: 'Сетевой супермаркет у дома', shortLabel: 'Маркет' },
    { text: 'Ковёр или бельё на балконе', shortLabel: 'Балкон' }
  ]
};

export const TARGETS_BANK: BankTarget[] = Array.from(
  new Map(
    Object.values(TARGET_PACKS)
      .flat()
      .map((item) => [item.text.toLowerCase(), item])
  ).values()
);

export function isValidPackId(id: string | undefined | null): id is PackId {
  return typeof id === 'string' && id in TARGET_PACKS;
}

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
