/* Changelog — the in-app "What's new" modal ships these entries (build.js: the newest 5).
   Newest first; add a new entry on top each release. Bullets are localized. Older
   releases live in English only in src/changelog-archive.md, which build.js appends to
   CHANGELOG.md; when this list grows past 5, move the oldest entry's English bullets
   there (the release skill says how). */
const CHANGELOG = [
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
        'Справжня акустична гітара: записані ноти сталевих струн замість синтезованої струни, метроном клацає, як дерев\'яна коробочка, відповіді м\'яко дзвенять або стукають, а в «Налаштування ▸ Звук» є окрема гучність гітари, метронома й ефектів.'] },
  { v:'2.20.0', date:'2026-12-25',
    en:['Keys and scales are spelled the way they are written: C♯ major reads D♭ major, C Dorian shares its notes with B♭ major, C minor pentatonic is C E♭ F G B♭, and Lydian\'s raised fourth is ♯4.',
        'Every chord, from sus4 to 7♯9, now has the movable E- and A-shape grips guitarists use, and no shape leaves out the 3rd or the 7th.',
        'The progression and Rhythm guitar strum real chord shapes that stay near each other on the neck, the band keeps time in a background tab, and the tuner reads strings tuned below Drop D.'],
    uk:['Тональності й гами записано так, як їх пишуть музиканти: C♯ мажор тепер D♭ мажор, C дорійський має ті самі ноти, що й B♭ мажор, мінорна пентатоніка від C — це C E♭ F G B♭, а підвищена кварта лідійського ладу — ♯4.',
        'Кожен акорд, від sus4 до 7♯9, тепер має пересувні аплікатури від шостої й п\'ятої струни, якими грають гітаристи, і жодна аплікатура не пропускає терцію чи септиму.',
        'Прогресія й «Ритм-гітара» грають справжніми аплікатурами, що тримаються поруч на грифі, гурт не збивається з ритму у фоновій вкладці, а тюнер чує струни, налаштовані нижче за Drop D.'] },
  { v:'2.19.0', date:'2026-10-13',
    en:['The tuner and Settings now sit in the app header, Harmony switches between Chord tones, Triads and Arpeggio in one row above the neck, and on a phone the neck sits higher.',
        'One metronome: "Click with ▶" in the tempo sheet (or M) clicks along with the chord, your progression or a drill, and Practice opens on a "Next up" card in place of timed sessions.',
        'The key panel names modes correctly with their own key signature, Scales can show the current chord over the scale, and the circle of fifths uses the same colours as the neck.'],
    uk:['Тюнер і налаштування тепер у шапці застосунку, «Акорди» перемикаються між тонами акорду, тризвуками й арпеджіо в одному рядку над грифом, а на телефоні гриф стоїть вище.',
        'Один метроном: «Клік із ▶» у вікні темпу (або M) клацає разом з акордом, твоєю прогресією чи вправою, а «Практика» відкривається карткою «Наступне» замість занять із таймером.',
        'Панель тональності правильно називає лади з їхніми ключовими знаками, «Гами» можуть показати поточний акорд поверх гами, а коло квінт має ті самі кольори, що й гриф.'] },
  { v:'2.18.0', date:'2026-10-13',
    en:['One row above the neck now holds the key (with the circle of fifths as its picker), the chord, the tempo, a single ▶ for the chord or your progression with an optional band, the tuner and Settings — and drills use the same row.',
        'Rhythm guitar replaces Strumming and Comp: play a pattern or your own rhythm over a chord or a progression, and your earlier strumming and comping history carries over.',
        'Timing is now scored on how close you land, one-minute changes takes any two chords you pick, the ear drills start with a few intervals and widen as you master them, and each Practice card shows your last result and when it is due.'],
    uk:['Один рядок над грифом тепер містить тональність (з колом квінт для вибору), акорд, темп, одну кнопку ▶ для акорду чи твоєї прогресії з гуртом за бажанням, тюнер і налаштування — і вправи користуються тим самим рядком.',
        '«Ритм-гітара» замінює «Бій» і «Акомпанемент»: грай малюнок або свій ритм над акордом чи прогресією, а попередня історія з бою й акомпанементу зберігається.',
        'Таймінг тепер оцінюється за тим, наскільки точно ти влучаєш, «Зміна акордів за хвилину» бере будь-які два обрані акорди, вправи на слух починаються з кількох інтервалів і розширюються, коли їх опановуєш, а кожна картка «Практики» показує останній результат і коли час повторити.'] }
];
