/* Changelog — the in-app "What's new" modal ships these entries (build.js: the newest 5).
   Newest first; add a new entry on top each release. Bullets are localized. Older
   releases live in English only in src/changelog-archive.md, which build.js appends to
   CHANGELOG.md; when this list grows past 5, move the oldest entry's English bullets
   there (the release skill says how). */
const CHANGELOG = [
  { v:'3.1.0', date:'2026-12-26',
    en:['Eight levels lead from one chord to ii–V–I in every key: each has a goal, a key and a tempo, steps from the drills, and a jam over the band that opens the next level once you land 75% of the changes twice in a row.',
        'Today follows your level: a warm-up, something due for review, two open steps from different groups and the jam, each opened in the level\'s key, tempo and stage; ‹ › picks any level.',
        'New drills: Find the note on the guitar, Improvise within limits (one note, two, three, one string), Improvise over the changes in stages, and Echo the phrase, which plays the phrase again after a miss instead of showing it; Name notes is retired.'],
    uk:['Вісім рівнів ведуть від одного акорду до ii–V–I у всіх тональностях: у кожного є мета, тональність і темп, кроки з вправ і джем під гурт, який відкриває наступний рівень, коли двічі поспіль влучаєш у 75% змін.',
        '«Сьогодні» йде за твоїм рівнем: розминка, повторення того, що чекає, два непройдені кроки з різних груп і джем, і кожен відкривається в тональності, темпі й етапі рівня; ‹ › обирає будь-який рівень.',
        'Нові вправи: «Знайди ноту на гітарі», «Імпровізація з обмеженням» (одна нота, дві, три, одна струна), «Імпровізація над гармонією» з етапами і «Повтори фразу», яка після промаху грає фразу ще раз, а не показує її; «Назви ноти на грифі» прибрано.'] },
  { v:'3.0.3', date:'2026-12-26',
    en:['Degrees on the neck and Scale degrees by ear keep the level you reached: one slip brings that degree back for review instead of narrowing the round again.',
        'Scale degrees by ear says which note the guitar played, even one outside the buttons, and Triads on strings checks the mic\'s three notes as a tap is checked: in the asked inversion, on the named strings, inside one hand, with the notes it heard shown.',
        'The Fretboard run hears the notes, not only the beat: a slot counts only when you play the path\'s note on time, and the panel counts the wrong ones.'],
    uk:['«Ступені й октави» та «Ступені на слух» тримають досягнутий рівень: одна помилка повертає цей ступінь на повторення, а не звужує раунд знову.',
        '«Ступені на слух» кажуть, яку ноту зіграла гітара, навіть якщо її немає серед кнопок, а «Тризвуки на струнах» перевіряють три ноти з мікрофона так само, як дотик: потрібне обернення, на названих струнах, в одній позиції руки, і показують, що почули.',
        '«Пробіжка грифом» чує ноти, а не лише удар: долю зараховано, тільки коли вчасно зіграно ноту зі шляху, а панель рахує неправильні.'] },
  { v:'3.0.2', date:'2026-12-26',
    en:['The microphone scores you honestly: room hum is no longer heard as a note, a note left ringing answers one question only, and on speakers the timing drills stop sounding on the beats they score, so the app no longer grades its own click.',
        'Switching the mic on asks for it right away and says "Listening" only once it is really on; if it can\'t start, the drill says why and carries on unscored, and the latency asks to be measured again after you change headphones.',
        'Stop silences the band at once, the screen stays on during drills, the day\'s goal counts runs of 8 bars or more, number and letter keys no longer leave a drill and work in a Ukrainian layout, and Settings ▸ Display can turn them off.'],
    uk:['Мікрофон оцінює чесно: гул у кімнаті більше не чується як нота, нота, що дзвенить, відповідає лише на одне питання, а у вправах на таймінг застосунок не звучить на долях, які оцінює, тож більше не ставить оцінку власному клацанню.',
        'Мікрофон вмикається одразу після натискання й пише «Слухаю», лише коли справді слухає; якщо він не запустився, вправа пояснює чому й іде далі без оцінки, а після зміни навушників просить переміряти затримку.',
        '«Стоп» одразу глушить гурт, екран не гасне під час вправ, у ціль дня йдуть прогони від 8 тактів, цифри й літери більше не викидають із вправи й працюють в українській розкладці, а в Налаштуваннях ▸ Показ їх можна вимкнути.'] },
  { v:'3.0.1', date:'2026-12-26',
    en:['On a phone, Settings and the key, chord and tempo sheets open over the screen on Today instead of at the bottom of the page, and they start shut.',
        'Chord shapes read "up the neck · fret 2", D is fingered 1-3-2, and rows that scroll sideways on a phone, such as the chord pairs, keep each button on one line.',
        'Settings says whether the recorded or the synthesized guitar is playing, scrollbars are dark, and Today no longer repeats the reason under Start.'],
    uk:['На телефоні налаштування та вікна тональності, акорду й темпу на «Сьогодні» відкриваються поверх екрана, а не внизу сторінки, і на старті закриті.',
        'Аплікатури підписано «вище по грифу · лад 2», D грається пальцями 1-3-2, а ряди, що гортаються вбік на телефоні, як-от пари акордів, тримають кожну кнопку в один рядок.',
        'Налаштування кажуть, яка гітара грає, записана чи синтезована, смуги прокрутки темні, а «Сьогодні» більше не повторює причину під кнопкою «Почати».'] },
  { v:'3.0.0', date:'2026-12-26',
    en:['A new look: calmer dark colours, rounded buttons, line icons in place of emoji, and a wooden neck whose notes sit on the strings; it fills the screen at a tap and stands upright when you hold the phone upright.',
        'Today opens the app: a daily goal of three drills that fills a ring and celebrates when you reach it, your streak and a plan with one Start button; drills fit one phone screen while they run.',
        'A real acoustic guitar: recorded steel-string notes replace the synthesized string, the metronome clicks like a wood block, answers chime or knock softly, and Settings ▸ Sound has separate Guitar, Click and Effects volumes.'],
    uk:['Новий вигляд: спокійніші темні кольори, заокруглені кнопки, лінійні іконки замість емодзі та дерев\'яний гриф, на якому ноти лежать на струнах; одним дотиком він розгортається на весь екран і стає вертикальним, коли тримаєш телефон рівно.',
        'Програма відкривається на «Сьогодні»: денна ціль у три вправи заповнює кільце й святкує, коли її досягнуто, а поруч серія днів і план з однією кнопкою «Почати»; під час вправи все вміщається в один екран телефона.',
        'Справжня акустична гітара: записані ноти сталевих струн замість синтезованої струни, метроном клацає, як дерев\'яна коробочка, відповіді м\'яко дзвенять або стукають, а в «Налаштування ▸ Звук» є окрема гучність гітари, метронома й ефектів.'] }
];
