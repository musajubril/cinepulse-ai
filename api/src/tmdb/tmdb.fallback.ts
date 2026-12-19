import { NormalizedMediaDetail, NormalizedMediaItem, toTmdbImageUrl } from './tmdb.schemas';

interface FallbackCatalogEntry {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  tagline: string;
  overview: string;
  posterPath: string;
  backdropPath: string;
  releaseYear: string;
  runtimeMinutes: number;
  seasons: number | null;
  voteAverage: number;
  voteCount: number;
  genres: string[];
  originalLanguage: string;
  directorOrCreator: string;
  cast: Array<{ id: number; name: string; character: string }>;
  moodKeywords: string[];
}

export const FALLBACK_CATALOG: FallbackCatalogEntry[] = [
  {
    id: 693134,
    mediaType: 'movie',
    title: 'Dune: Part Two',
    tagline: 'Long live the fighters.',
    overview:
      'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family, facing a choice between the love of his life and the fate of the known universe.',
    posterPath: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    backdropPath: '/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg',
    releaseYear: '2024',
    runtimeMinutes: 166,
    seasons: null,
    voteAverage: 8.2,
    voteCount: 6420,
    genres: ['Science Fiction', 'Adventure', 'Drama'],
    originalLanguage: 'en',
    directorOrCreator: 'Denis Villeneuve',
    cast: [
      { id: 1190668, name: 'Timothée Chalamet', character: 'Paul Atreides' },
      { id: 505710, name: 'Zendaya', character: 'Chani' },
      { id: 933238, name: 'Rebecca Ferguson', character: 'Lady Jessica' },
    ],
    moodKeywords: ['epic', 'atmospheric', 'sci-fi', 'grand', 'immersive'],
  },
  {
    id: 496243,
    mediaType: 'movie',
    title: 'Parasite',
    tagline: 'Act like you own the place.',
    overview:
      'All unemployed, Ki-taek’s family takes peculiar interest in the wealthy and glamorous Parks for their livelihood until they get entangled in an unexpected incident.',
    posterPath: '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
    backdropPath: '/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg',
    releaseYear: '2019',
    runtimeMinutes: 132,
    seasons: null,
    voteAverage: 8.5,
    voteCount: 18400,
    genres: ['Thriller', 'Drama', 'Comedy'],
    originalLanguage: 'ko',
    directorOrCreator: 'Bong Joon-ho',
    cast: [
      { id: 20738, name: 'Song Kang-ho', character: 'Kim Ki-taek' },
      { id: 1256603, name: 'Choi Woo-shik', character: 'Kim Ki-woo' },
      { id: 1442583, name: 'Park So-dam', character: 'Kim Ki-jeong' },
    ],
    moodKeywords: ['sharp', 'twisty', 'dark comedy', 'thriller', 'social satire'],
  },
  {
    id: 329865,
    mediaType: 'movie',
    title: 'Arrival',
    tagline: 'Why are they here?',
    overview:
      'Taking place after alien crafts land around the world, an expert linguist is recruited by the military to determine whether they come in peace or are a threat.',
    posterPath: '/pEzNVQfdzYDzVK0XqxERIw2x2se.jpg',
    backdropPath: '/yIZ1xendyqKvY3FGeeUYUd5X9Mm.jpg',
    releaseYear: '2016',
    runtimeMinutes: 116,
    seasons: null,
    voteAverage: 7.9,
    voteCount: 17850,
    genres: ['Science Fiction', 'Drama', 'Mystery'],
    originalLanguage: 'en',
    directorOrCreator: 'Denis Villeneuve',
    cast: [
      { id: 9273, name: 'Amy Adams', character: 'Louise Banks' },
      { id: 17604, name: 'Jeremy Renner', character: 'Ian Donnelly' },
      { id: 2178, name: 'Forest Whitaker', character: 'Colonel Weber' },
    ],
    moodKeywords: ['cerebral', 'emotional', 'sci-fi', 'slow burn', 'philosophical'],
  },
  {
    id: 335984,
    mediaType: 'movie',
    title: 'Blade Runner 2049',
    tagline: 'The key to the future is finally unearthed.',
    overview:
      'Thirty years after the events of the first film, a new blade runner, LAPD Officer K, unearths a long-buried secret that has the potential to plunge what’s left of society into chaos.',
    posterPath: '/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
    backdropPath: '/ilRyazdMJwN05exqhwK4tMKBYZs.jpg',
    releaseYear: '2017',
    runtimeMinutes: 164,
    seasons: null,
    voteAverage: 7.6,
    voteCount: 13800,
    genres: ['Science Fiction', 'Drama', 'Mystery'],
    originalLanguage: 'en',
    directorOrCreator: 'Denis Villeneuve',
    cast: [
      { id: 30614, name: 'Ryan Gosling', character: 'K' },
      { id: 3, name: 'Harrison Ford', character: 'Rick Deckard' },
      { id: 224513, name: 'Ana de Armas', character: 'Joi' },
    ],
    moodKeywords: ['noir', 'neon', 'atmospheric', 'melancholic', 'cyberpunk'],
  },
  {
    id: 95396,
    mediaType: 'tv',
    title: 'Severance',
    tagline: 'There’s more to work than life.',
    overview:
      'Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives. When a mysterious colleague appears outside of work, it begins a journey to discover the truth about their jobs.',
    posterPath: '/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg',
    backdropPath: '/ixgFmf1X59PUasa2yOCMW8oyVEz.jpg',
    releaseYear: '2022',
    runtimeMinutes: 52,
    seasons: 2,
    voteAverage: 8.4,
    voteCount: 2150,
    genres: ['Drama', 'Mystery', 'Sci-Fi & Fantasy'],
    originalLanguage: 'en',
    directorOrCreator: 'Dan Erickson / Ben Stiller',
    cast: [
      { id: 36801, name: 'Adam Scott', character: 'Mark Scout' },
      { id: 1090763, name: 'Britt Lower', character: 'Helly R.' },
      { id: 1241, name: 'John Turturro', character: 'Irving Bailiff' },
    ],
    moodKeywords: ['cerebral', 'eerie', 'workplace satire', 'mystery', 'bingeable'],
  },
  {
    id: 545611,
    mediaType: 'movie',
    title: 'Everything Everywhere All at Once',
    tagline: 'The universe is so much bigger than you realize.',
    overview:
      'An aging Chinese immigrant is swept up in an insane adventure, where she alone can save what’s important to her by connecting with the lives she could have led in other universes.',
    posterPath: '/w3LxiVYdWWRvEVdn5RYq6jIqkb1.jpg',
    backdropPath: '/fIwiFha3WPu5nHkBePA4GzEkCA9.jpg',
    releaseYear: '2022',
    runtimeMinutes: 139,
    seasons: null,
    voteAverage: 7.8,
    voteCount: 6850,
    genres: ['Action', 'Adventure', 'Science Fiction', 'Comedy'],
    originalLanguage: 'en',
    directorOrCreator: 'Daniel Kwan & Daniel Scheinert',
    cast: [
      { id: 1620, name: 'Michelle Yeoh', character: 'Evelyn Quan Wang' },
      { id: 690, name: 'Ke Huy Quan', character: 'Waymond Wang' },
      { id: 1709652, name: 'Stephanie Hsu', character: 'Joy Wang' },
    ],
    moodKeywords: ['kinetic', 'heartfelt', 'absurd', 'multiverse', 'cathartic'],
  },
  {
    id: 157336,
    mediaType: 'movie',
    title: 'Interstellar',
    tagline: 'Mankind was born on Earth. It was never meant to die here.',
    overview:
      'The adventures of a group of explorers who make use of a newly discovered wormhole to surpass the limitations on human space travel and conquer the vast distances involved in an interstellar voyage.',
    posterPath: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    backdropPath: '/xJHokMbljvjADYdit5fK5VQsXEG.jpg',
    releaseYear: '2014',
    runtimeMinutes: 169,
    seasons: null,
    voteAverage: 8.4,
    voteCount: 36200,
    genres: ['Adventure', 'Drama', 'Science Fiction'],
    originalLanguage: 'en',
    directorOrCreator: 'Christopher Nolan',
    cast: [
      { id: 10297, name: 'Matthew McConaughey', character: 'Cooper' },
      { id: 1813, name: 'Anne Hathaway', character: 'Brand' },
      { id: 83002, name: 'Jessica Chastain', character: 'Murph' },
    ],
    moodKeywords: ['epic', 'emotional', 'space', 'hans zimmer', 'mind-bending'],
  },
  {
    id: 666277,
    mediaType: 'movie',
    title: 'Past Lives',
    tagline: 'Love and destiny across continents and decades.',
    overview:
      'Nora and Hae Sung, two deeply connected childhood friends, are wrested apart after Nora’s family emigrates from South Korea. Two decades later, they are reunited in New York for one fateful week.',
    posterPath: '/k3waqVXSnvCZWfJYNtdamTgTtTA.jpg',
    backdropPath: '/7gFEPIcjJM2SMc5V1s0nD2R4Y1P.jpg',
    releaseYear: '2023',
    runtimeMinutes: 106,
    seasons: null,
    voteAverage: 7.8,
    voteCount: 2310,
    genres: ['Drama', 'Romance'],
    originalLanguage: 'en',
    directorOrCreator: 'Celine Song',
    cast: [
      { id: 1082807, name: 'Greta Lee', character: 'Nora Moon' },
      { id: 1277007, name: 'Teo Yoo', character: 'Hae Sung' },
      { id: 86654, name: 'John Magaro', character: 'Arthur' },
    ],
    moodKeywords: ['intimate', 'bittersweet', 'quiet', 'date night', 'poetic'],
  },
  {
    id: 244786,
    mediaType: 'movie',
    title: 'Whiplash',
    tagline: 'The road to greatness can take you to the edge.',
    overview:
      'Under the direction of a ruthless instructor, a talented young drummer begins to pursue perfection at any cost, even his humanity.',
    posterPath: '/7fn624j5lj3xTme2SgiLCeuedmO.jpg',
    backdropPath: '/fRGxZuo7jJUWQsVg9PREb98Aclp.jpg',
    releaseYear: '2014',
    runtimeMinutes: 107,
    seasons: null,
    voteAverage: 8.4,
    voteCount: 15400,
    genres: ['Drama', 'Music'],
    originalLanguage: 'en',
    directorOrCreator: 'Damien Chazelle',
    cast: [
      { id: 996701, name: 'Miles Teller', character: 'Andrew Neiman' },
      { id: 18999, name: 'J.K. Simmons', character: 'Terence Fletcher' },
    ],
    moodKeywords: ['intense', 'tightly paced', 'obsessive', 'electric', 'short'],
  },
  {
    id: 76331,
    mediaType: 'tv',
    title: 'Succession',
    tagline: 'Make your move.',
    overview:
      'Follow the lives of the Roy family as they contemplate their future once their aging father begins to step back from the media and entertainment conglomerate they control.',
    posterPath: '/7HW47XbkNQ5fiwQFYGWdw9gs144.jpg',
    backdropPath: '/6sJcVzGCwrDCBMV0DU6eRzA2UxM.jpg',
    releaseYear: '2018',
    runtimeMinutes: 60,
    seasons: 4,
    voteAverage: 8.3,
    voteCount: 1380,
    genres: ['Drama', 'Comedy'],
    originalLanguage: 'en',
    directorOrCreator: 'Jesse Armstrong',
    cast: [
      { id: 27770, name: 'Jeremy Strong', character: 'Kendall Roy' },
      { id: 18792, name: 'Brian Cox', character: 'Logan Roy' },
      { id: 130198, name: 'Sarah Snook', character: 'Siobhan Roy' },
    ],
    moodKeywords: ['biting', 'dialogue-driven', 'satire', 'prestige tv', 'dark comedy'],
  },
  {
    id: 136315,
    mediaType: 'tv',
    title: 'The Bear',
    tagline: 'Every second counts.',
    overview:
      'A young chef from the fine dining world returns to Chicago to run his family’s sandwich shop after a heartbreaking death in his family.',
    posterPath: '/sHFlbKS3WLqMnp9t2ghADIJFnuQ.jpg',
    backdropPath: '/8k8y8s9a8n1Y1Z2d0a3b9c5d1e2.jpg',
    releaseYear: '2022',
    runtimeMinutes: 35,
    seasons: 3,
    voteAverage: 8.3,
    voteCount: 1920,
    genres: ['Drama', 'Comedy'],
    originalLanguage: 'en',
    directorOrCreator: 'Christopher Storer',
    cast: [
      { id: 206905, name: 'Jeremy Allen White', character: 'Carmen Berzatto' },
      { id: 1972974, name: 'Ayo Edebiri', character: 'Sydney Adamu' },
      { id: 76512, name: 'Ebon Moss-Bachrach', character: 'Richard Jerimovich' },
    ],
    moodKeywords: ['high energy', 'culinary', 'heartfelt', 'kinetic', 'quick episodes'],
  },
  {
    id: 546554,
    mediaType: 'movie',
    title: 'Knives Out',
    tagline: 'Hell, any of them could have done it.',
    overview:
      'When renowned crime novelist Harlan Thrombey is found dead at his estate just after his 85th birthday, the inquisitive and debonair Detective Benoit Blanc is mysteriously enlisted to investigate.',
    posterPath: '/pThyQovXQrw2m0s9x82twj48Jq4.jpg',
    backdropPath: '/4HWAQu28e2yaWrtupFPGFkdNU7V.jpg',
    releaseYear: '2019',
    runtimeMinutes: 130,
    seasons: null,
    voteAverage: 7.9,
    voteCount: 12500,
    genres: ['Comedy', 'Crime', 'Mystery'],
    originalLanguage: 'en',
    directorOrCreator: 'Rian Johnson',
    cast: [
      { id: 8784, name: 'Daniel Craig', character: 'Benoit Blanc' },
      { id: 224513, name: 'Ana de Armas', character: 'Marta Cabrera' },
      { id: 16828, name: 'Chris Evans', character: 'Ransom Drysdale' },
    ],
    moodKeywords: ['crowd-pleaser', 'whodunit', 'clever', 'cozy mystery', 'friends night'],
  },
  {
    id: 129,
    mediaType: 'movie',
    title: 'Spirited Away',
    tagline: 'The tunnel led Chihiro to a mysterious town.',
    overview:
      'A young girl, Chihiro, becomes trapped in a strange new world of spirits. When her parents undergo a mysterious transformation, she must call upon the courage she never knew she had to free her family.',
    posterPath: '/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg',
    backdropPath: '/Ab8mkHmkYADjU7wQiOkia9BzGvS.jpg',
    releaseYear: '2001',
    runtimeMinutes: 125,
    seasons: null,
    voteAverage: 8.5,
    voteCount: 16800,
    genres: ['Animation', 'Family', 'Fantasy'],
    originalLanguage: 'ja',
    directorOrCreator: 'Hayao Miyazaki',
    cast: [
      { id: 19587, name: 'Rumi Hiiragi', character: 'Chihiro Ogino' },
      { id: 19588, name: 'Miyu Irino', character: 'Haku' },
    ],
    moodKeywords: ['magical', 'comfort', 'hand-drawn', 'wonder', 'timeless'],
  },
  {
    id: 264660,
    mediaType: 'movie',
    title: 'Ex Machina',
    tagline: 'There is nothing more human than the will to survive.',
    overview:
      'Caleb, a coder at the world’s largest internet company, wins a competition to spend a week at a private mountain retreat belonging to Nathan, the reclusive CEO of the company.',
    posterPath: '/dmJW8IAKHKxFNiUnoDR7JfsK7Rp.jpg',
    backdropPath: '/9X3cYakCgW43V3o5k7k7C6zJ3eB.jpg',
    releaseYear: '2015',
    runtimeMinutes: 108,
    seasons: null,
    voteAverage: 7.6,
    voteCount: 13200,
    genres: ['Drama', 'Science Fiction', 'Thriller'],
    originalLanguage: 'en',
    directorOrCreator: 'Alex Garland',
    cast: [
      { id: 93210, name: 'Domhnall Gleeson', character: 'Caleb Smith' },
      { id: 1083010, name: 'Alicia Vikander', character: 'Ava' },
      { id: 25072, name: 'Oscar Isaac', character: 'Nathan Bateman' },
    ],
    moodKeywords: ['ai', 'minimalist', 'tense', 'cerebral', 'sleek'],
  },
  {
    id: 120467,
    mediaType: 'movie',
    title: 'The Grand Budapest Hotel',
    tagline: 'A perfect holiday without leaving home.',
    overview:
      'The Grand Budapest Hotel tells of a legendary concierge at a famous European hotel between the wars and his friendship with a young employee who becomes his trusted protégé.',
    posterPath: '/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg',
    backdropPath: '/nX5XotM9yprCKarRH4fzOq1VM1J.jpg',
    releaseYear: '2014',
    runtimeMinutes: 100,
    seasons: null,
    voteAverage: 8.1,
    voteCount: 14900,
    genres: ['Comedy', 'Drama', 'Adventure'],
    originalLanguage: 'en',
    directorOrCreator: 'Wes Anderson',
    cast: [
      { id: 5469, name: 'Ralph Fiennes', character: 'Monsieur Gustave H.' },
      { id: 1291350, name: 'Tony Revolori', character: 'Zero Moustafa' },
      { id: 36592, name: 'Saoirse Ronan', character: 'Agatha' },
    ],
    moodKeywords: ['whimsical', 'stylish', 'pastel', 'fast-paced', 'charming'],
  },
  {
    id: 126308,
    mediaType: 'tv',
    title: 'Shōgun',
    tagline: 'An epic saga of war, passion, and power.',
    overview:
      'In Japan in the year 1600, at the dawn of a century-defining civil war, Lord Yoshii Toranaga is fighting for his life as his enemies on the Council of Regents unite against him.',
    posterPath: '/7O4iVfOMQmdCSxhOg1WnzG1AgYT.jpg',
    backdropPath: '/5zmiBoMzeeVdQ62no55JOJMY498.jpg',
    releaseYear: '2024',
    runtimeMinutes: 60,
    seasons: 1,
    voteAverage: 8.5,
    voteCount: 1240,
    genres: ['Drama', 'War', 'History'],
    originalLanguage: 'ja',
    directorOrCreator: 'Rachel Kondo & Justin Marks',
    cast: [
      { id: 9195, name: 'Hiroyuki Sanada', character: 'Lord Yoshii Toranaga' },
      { id: 1622382, name: 'Anna Sawai', character: 'Toda Mariko' },
      { id: 106811, name: 'Cosmo Jarvis', character: 'John Blackthorne' },
    ],
    moodKeywords: ['prestige', 'historical', 'political intrigue', 'sumptuous', 'epic'],
  },
];

export function toListItem(entry: FallbackCatalogEntry): NormalizedMediaItem {
  return {
    id: entry.id,
    mediaType: entry.mediaType,
    title: entry.title,
    overview: entry.overview,
    posterPath: entry.posterPath,
    posterUrl: toTmdbImageUrl(entry.posterPath, 'w500'),
    backdropUrl: toTmdbImageUrl(entry.backdropPath, 'w780'),
    releaseYear: entry.releaseYear,
    voteAverage: entry.voteAverage,
    voteCount: entry.voteCount,
    genres: entry.genres,
    originalLanguage: entry.originalLanguage,
  };
}

export function toDetailItem(entry: FallbackCatalogEntry): NormalizedMediaDetail {
  const similar = FALLBACK_CATALOG.filter(
    (other) =>
      other.id !== entry.id &&
      other.genres.some((g) => entry.genres.includes(g)),
  )
    .slice(0, 6)
    .map(toListItem);

  return {
    ...toListItem(entry),
    tagline: entry.tagline,
    runtimeMinutes: entry.runtimeMinutes,
    seasons: entry.seasons,
    status: 'Released',
    directorOrCreator: entry.directorOrCreator,
    cast: entry.cast,
    similar,
  };
}
