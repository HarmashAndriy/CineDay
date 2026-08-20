export type AudienceLanguage = "uk" | "en";

export type CityId = "warsaw" | "krakow";

export type LanguageType = "dubbed" | "subtitles" | "original";

export type Showtime = {
  time: string;
  date: string;
  startsAt: string;
  bookingUrl: string;
  sessionId: string;
  priceFrom?: number;
};

export type CinemaScreening = {
  provider: ProviderStatus["name"];
  cinema: string;
  shortName: string;
  address: string;
  languageType: LanguageType;
  showtimes: Showtime[];
};

export type Movie = {
  id: string;
  detailId: string;
  title: string;
  posterEyebrow: string;
  posterTitle: string;
  posterTone: "minecraft" | "dragon" | "mavka" | "stitch";
  posterUrl?: string;
  genre: string;
  runtime: string;
  description?: string;
  screenings: CinemaScreening[];
};

export type ProviderStatus = {
  name: "Cinema City" | "Multikino" | "Helios";
  status: "ok" | "partial" | "error";
};

export type ScheduleResponse = {
  audienceLanguage: AudienceLanguage;
  city: CityId;
  dates: string[];
  movies: Movie[];
  updatedAt: string;
  providers: ProviderStatus[];
  live: true;
};
