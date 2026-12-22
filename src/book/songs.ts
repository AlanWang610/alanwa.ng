// The songs of the book: one per chapter. Titles, keys, metres, tempo words, credits and opening
// phrases are as settled against the recordings; the words under each phrase are the song's own
// first line, one character to a sung note (the build stops if the count does not fit).
import { bars, svg, wordsFor } from './jianpu';

export type SongKey = 'workouts' | 'teaching' | 'projects' | 'photography' | 'writing' | 'reading';

export interface Song {
  key: SongKey;
  title: string; // the song
  zh: string; // the page name
  en: string;
  url: string;
  keySig: string;
  metre: [number, number];
  tempo: string;
  credits: string[]; // name, role, name, role…
  phrase: string;
  words: string;
}

export const SONGS: Song[] = [
  {
    key: 'workouts', title: '鄉間的小路', zh: '運動', en: 'Workouts', url: '/workouts/',
    keySig: 'G', metre: [2, 4], tempo: '中速', credits: ['葉佳修', '詞曲', '齊　豫', '唱'],
    phrase: '3 _03 | 3 _6,6, | 1 _(6,5,) | 6, - |', words: '走在鄉間的小路上',
  },
  {
    key: 'teaching', title: '童年', zh: '教學', en: 'Teaching', url: '/teaching/',
    keySig: 'F', metre: [4, 4], tempo: '稍快　天真地', credits: ['羅大佑', '詞曲', '張艾嘉', '唱'],
    phrase: '0 _3,5, (5, _5,)3, | _6,(6, _7,)6, 6, _6,5, | 1 _(11) _16, _(16,) | 5, - - - |', words: '池塘邊的榕樹上知了在聲聲叫著夏天',
  },
  {
    key: 'projects', title: '赤足走在田埂上', zh: '專案', en: 'Projects', url: '/projects/',
    keySig: 'D', metre: [2, 4], tempo: '中速稍快', credits: ['葉佳修', '詞曲', '葉佳修', '唱'],
    phrase: '_5 5 _5 | _65 =(32)_1 | _6,.=1 _11 | _32 _16, |', words: '黃昏的小村道上灑落一地細碎殘陽',
  },
  {
    key: 'photography', title: '讓我們看雲去', zh: '攝影', en: 'Photography', url: '/photography/',
    keySig: 'D', metre: [4, 4], tempo: '稍快', credits: ['鍾麗莉', '詞', '黃大城', '曲', '陳明韶', '唱'],
    phrase: "_5(5 5) _05 _5.=5 | _3(3 3) 0 _33 | _6(6 6) _0(6 _6)6 | 7 _1'.=(7 7) 0 |", words: '女孩為什麼哭泣難道心中藏著不如意',
  },
  {
    key: 'writing', title: '長空下的獨白', zh: '寫作', en: 'Writing', url: '/writing/',
    keySig: 'C', metre: [4, 4], tempo: '中速稍快', credits: ['陳雲山', '詞曲', '包美聖', '唱'],
    phrase: '_01 | 5 _5.=6 _53 _21 | 3 3 - _01 | 5 _5.=6 _53 _21 | 2 2 - 0 |', words: '我願是那長空一朵雲彩不願變成雨點飄落下來',
  },
  {
    key: 'reading', title: '秋詩篇篇', zh: '書單', en: 'Reading Log', url: '/reading-log/',
    keySig: 'C', metre: [4, 4], tempo: '稍慢', credits: ['劉家昌', '詞曲', '銀　霞', '唱'],
    phrase: "1'. _7 6 _(51) | 2 - - - | 7. _6 5 =(2321) | 3 - - - |", words: '深秋楓又紅秋去留殘夢',
  },
];

export const song = (key: SongKey): Song => SONGS.find((s) => s.key === key)!;

// space between the characters of a title, in em, by its length: short titles are spread wide
const TITLE_GAP: Record<number, number> = { 2: 3.2, 3: 1.0, 4: 0.7, 5: 0.5, 6: 0.35, 7: 0.2 };
export const titleGap = (title: string): number => TITLE_GAP[[...title].length] ?? 0.3;

/** The opening phrase on a desk page: one line. */
export function phraseDesk(s: Song): string {
  return svg(s.phrase, { width: 448, size: 19, words: s.words });
}

/** On a phone page: a long phrase in 4/4 is too dense for one line of 354 px and prints over two. */
export function phrasePhone(s: Song): string {
  const b = bars(s.phrase);
  const line = (from: number, to: number) =>
    svg(b.slice(from, to).join(' | ') + ' |', { width: 354, size: 17, words: wordsFor(s.phrase, s.words, from, to) });
  if (s.metre[0] !== 4) return line(0, b.length);
  const cut = b.length - 2; // a pick-up bar stays with the first line
  return line(0, cut) + line(cut, b.length);
}

/** 4 0 4 as a bar of notation, for the missing page. */
export const LOST = svg('4 0 4 - ||', { width: 300, size: 50 });
