// Keep saved attempts and old bookmarks keyed by their original immutable IDs.
const pathPrefix = /^\/(test\/(?:listening|reading)|results)\/(keeb|academic-practice)-(listening|reading)-(\d+)(?=\/|$)/
export const publicPaperPath = (path: string) => path.replace(pathPrefix, '/$1/academic-practice-$3-$4')
export const storedPaperPath = (path: string) => path.replace(pathPrefix, '/$1/keeb-$3-$4')
