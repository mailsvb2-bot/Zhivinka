// Manual story props use existing motions, never untrained classifier outputs.
export const treasures = {
    chest: ['Сундук', '🗝️', 'friend', 'Ключ повернулся. Щёлк! В сундуке засверкали золотые монетки. На самом дне лежала карта. Куда она нас приведёт?'],
    door: ['Дверь', '🚪', 'house', 'Дверь тихонько скрипнула. За ней оказался целый город на облаке. Кто нас там встречает?'],
    castle: ['Замок', '🏰', 'house', 'Ворота замка открылись. Маленький дракон пригласил друзей в гости. Что мы ему подарим?'],
    key: ['Ключ', '🔑', 'friend', 'Ключик подпрыгнул и тихо зазвенел. Что же он открывает?'],
    boat: ['Лодка', '⛵', 'fish', 'Парус наполнился ветром. Лодка помчалась к далёкому острову. Кто живёт на берегу?'],
    bridge: ['Мост', '🌉', 'house', 'Мостик перекинулся через ручей. На другом берегу кто-то машет нам лапкой. Кто это?'],
    map: ['Карта', '🗺️', 'friend', 'На карте проступила тропинка. Она вела прямо к старому дубу. Что спрятано под его корнями?'],
    crown: ['Корона', '👑', 'heart', 'Корона засветилась. Сегодня можно исполнить одно доброе желание. Что ты загадаешь?'],
    gift: ['Подарок', '🎁', 'friend', 'Ленточка развязалась сама. В коробке кто-то зашуршал. Кто же там спрятался?'],
    book: ['Книга', '📖', 'friend', 'Стоило открыть книгу, как из неё выпорхнула сказка! Кого мы встретим на первой странице?'],
    lantern: ['Фонарик', '🏮', 'sunny', 'Фонарик осветил тропинку. На снегу видны крошечные следы. Чьи они?'],
    rocket: ['Ракета', '🚀', 'plane', 'Три, два, один! Ракета взлетела так высоко, что Земля стала похожа на бусинку. Куда полетим?'],
    planet: ['Планета', '🪐', 'heart', 'На маленькой планете вместо дождя летели разноцветные конфетти. Кто устроил праздник?'],
    moon: ['Луна', '🌙', 'heart', 'Луна улыбнулась и протянула серебряную ниточку. Что мы свяжем из неё?'],
    rainbow: ['Радуга', '🌈', 'heart', 'Радуга стала горкой. Ух, как быстро мы скатились прямо в сад! Что там растёт?'],
    umbrella: ['Зонтик', '☂️', 'balloon', 'Ветер подхватил зонтик, и друзья полетели над лужами. Где мы приземлимся?'],
    scarf: ['Шарф', '🧣', 'friend', 'Шарфик согрел малыша. Он высунул нос и тихонько чихнул. Чем мы его угостим?'],
    cake: ['Торт', '🎂', 'food', 'На торте зажглись свечки. Кто пришёл на день рождения?'],
    dragon: ['Дракон', '🐉', 'butterfly', 'Дракончик чихнул, и вместо огня из носа вылетели мыльные пузыри. Что мы увидим внутри самого большого?'],
    whale: ['Кит', '🐳', 'fish', 'Кит подбросил друзей на фонтане к самым облакам. Как теперь спуститься вниз?'],
    mouse: ['Мышка', '🐭', 'friend', 'Мышка принесла маленький ключик. Давай найдём, что он открывает!'],
    bird: ['Птичка', '🐦', 'butterfly', 'Птичка запела. К ней на ветку прилетел новый друг. Как ты думаешь, кто это?'],
    carrot: ['Морковка', '🥕', 'food', 'Морковка выросла выше зайчика. Давай позовём кого-нибудь на помощь!'],
    island: ['Остров', '🏝️', 'tree', 'На острове под пальмой из песка торчал блестящий уголок. Что мы раскопаем?']
};
export function isTreasure(value) { return Object.hasOwn(treasures, value); }
export const suggestions = {
    friend: ['chest', 'door', 'castle'], key: ['chest', 'door', 'castle'], mouse: ['chest', 'door', 'castle'],
    chest: ['island', 'castle', 'bridge'], map: ['chest', 'key', 'book'], island: ['chest', 'key', 'crown'],
    sunny: ['boat', 'rocket', 'bridge'], storm: ['umbrella', 'castle', 'door'], cat: ['moon', 'castle', 'chest'],
    rabbit: ['carrot', 'mouse', 'gift'], bear: ['rainbow', 'moon', 'crown'], house: ['mouse', 'dragon', 'bird'],
    fish: ['rocket', 'rainbow', 'bridge'], balloon: ['cake', 'carrot', 'gift'], car: ['scarf', 'lantern', 'castle'],
    food: ['mouse', 'dragon', 'bird'], star: ['planet', 'moon', 'rocket'], heart: ['bird', 'dragon', 'mouse'],
    tree: ['bird', 'mouse', 'dragon'], flower: ['rainbow', 'gift', 'crown'], plane: ['gift', 'crown', 'book'],
    butterfly: ['bridge', 'boat', 'rainbow'], boat: ['whale', 'bird', 'dragon'], castle: ['gift', 'cake', 'crown'],
    rocket: ['planet', 'moon', 'island'], gift: ['mouse', 'dragon', 'bird'], door: ['dragon', 'bird', 'mouse'],
    bridge: ['mouse', 'bird', 'dragon'], lantern: ['mouse', 'dragon', 'bird'], moon: ['scarf', 'gift', 'crown'],
    scarf: ['cake', 'carrot', 'gift'], cake: ['dragon', 'bird', 'mouse'], umbrella: ['island', 'castle', 'bridge'],
    whale: ['umbrella', 'rainbow', 'boat'], planet: ['dragon', 'bird', 'mouse'], carrot: ['mouse', 'dragon', 'bird'],
    book: ['dragon', 'whale', 'mouse'], rainbow: ['carrot', 'gift', 'book'], dragon: ['planet', 'island', 'castle'],
    crown: ['rainbow', 'gift', 'book'], bird: ['dragon', 'mouse', 'whale']
};
export function propScripts() {
    return Object.fromEntries(Object.entries(treasures).map(([id, entry]) => ['prop-' + id, entry[3]]));
}
