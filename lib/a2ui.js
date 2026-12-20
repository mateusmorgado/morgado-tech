// Google A2UI v1.0 compiler, allowlisted portfolio registry, and compact Gemini structured-output schema.
// Produces spec-compliant A2UI v1.0 wire messages:
//   createSurface -> updateDataModel -> updateComponents (flat adjacency list, @path bindings, @call actions).

const CATALOG_ID = 'https://morgado.tech/a2ui/v1/portfolio-catalog.json';

const PROJECTS = {
  nexttram: {
    id: 'nexttram',
    title: { de: 'nextTram', en: 'nextTram' },
    meta: { de: 'Nov 2026 · Alexa-Skill', en: 'Nov 2026 · Alexa skill' },
    summary: {
      de: 'Live-Abfahrten in App, Smartwatch, MCP-Server und Alexa-Skill mit automatischem API-Fallback.',
      en: 'Live transit departures in app, watch, MCP server and Alexa skill with automatic API fallback.',
    },
    image: 'assets/nt-app-poster.webp',
    tags: ['JavaScript', 'PWA', 'MCP', 'Alexa Skill', 'Redis', 'Vercel'],
    section: 'nexttram',
    infra: 'nt',
    demoId: 'nexttram_promo',
    codeId: 'nexttram_code',
  },
  checklistpro: {
    id: 'checklistpro',
    title: { de: 'ChecklistPro', en: 'ChecklistPro' },
    meta: { de: 'Okt 2026 · Offline PWA', en: 'Oct 2026 · Offline PWA' },
    summary: {
      de: 'Einhändige Checklisten-PWA in React ohne Build-Schritt, bedingte Abläufe, komplett lokal im Browser.',
      en: 'One-handed conditional checklist PWA in React with no build step, running offline on device.',
    },
    image: 'assets/cp-colors-poster.webp',
    tags: ['React', 'PWA', 'JavaScript', 'Vercel'],
    section: 'checklistpro',
    infra: 'cl',
    demoId: 'checklist_promo',
    codeId: 'checklist_code',
  },
  kinderbuch: {
    id: 'kinderbuch',
    title: { de: 'KI-Kindergeschichten-Generator', en: "AI Children's Story Generator" },
    meta: { de: 'Feb 2025 · Techstarter Abschlussprojekt', en: 'Feb 2025 · Techstarter capstone' },
    summary: {
      de: 'Interaktive Kindergeschichten mit Gemini-Text & -Bildern, ElevenLabs-Voice-Cloning, Login und MongoDB.',
      en: 'Interactive children’s stories with Gemini text & art, ElevenLabs voice cloning, auth and MongoDB.',
    },
    image: 'assets/kb2-art.webp',
    tags: ['React / Next.js', 'Gemini API', 'ElevenLabs', 'MongoDB', 'Cloud Run'],
    section: 'kinderbuch',
    infra: 'kb',
    hasVideo: true,
    demoId: 'kinderbuch_app',
    codeId: 'kinderbuch_code',
  },
  feldfotos: {
    id: 'feldfotos',
    title: { de: 'Feldfotos × Geologie', en: 'Field photos × geology' },
    meta: { de: 'Okt 2026 · GIS & Google Cloud', en: 'Oct 2026 · GIS & Google Cloud' },
    summary: {
      de: 'Python liest GPS aus 26 Exkursionsfotos, fragt BGR/SGU ab und zeigt alles in ArcGIS Online + Cloud Storage.',
      en: 'Python reads GPS from 26 field photos, queries BGR/SGU surveys and plots them in ArcGIS Online + GCS.',
    },
    image: 'assets/gis-harz-photo.webp',
    tags: ['Python', 'ArcGIS Online', 'REST / WMS', 'Google Cloud'],
    section: 'feldfotos',
    infra: 'geo',
    gisMap: true,
    codeId: 'feldfotos_code',
  },
  geo: {
    id: 'geo',
    title: { de: 'Geologische Karten (Amazonas-Becken)', en: 'Geological maps (Amazon Basin)' },
    meta: { de: '2016 · Bachelorarbeit Geologie (UFPA)', en: '2016 · Geology Bachelor thesis (UFPA)' },
    summary: {
      de: 'Eigene Feldkartierung am Rio Tapajós, ArcGIS-Pro-Karten und zwei Kongressbeiträge in Porto Alegre.',
      en: 'Field mapping along the Rio Tapajós, ArcGIS Pro maps and two contributions at the Brazilian Geology Congress.',
    },
    image: 'assets/geo/geo-karte.webp',
    tags: ['ArcGIS Pro', 'GIS', 'Sedimentologie', 'InDesign'],
    section: 'geo',
    docId: 'maps',
  },
  'ai-twin': {
    id: 'ai-twin',
    title: { de: 'Dieser KI-Zwilling & Live-Avatar', en: 'This AI twin & live avatar' },
    meta: { de: 'Portfolio · Gemini + A2UI + Cloud Run', en: 'Portfolio · Gemini + A2UI + Cloud Run' },
    summary: {
      de: 'Gemini-Chat mit Google A2UI, geklonter Stimme (ElevenLabs), privatem GCS-Wissen und Live-Avatar auf Cloud Run.',
      en: 'Gemini chat with Google A2UI, cloned voice (ElevenLabs), private GCS knowledge and Cloud Run live avatar.',
    },
    image: 'assets/og-banner-memoji.jpg',
    tags: ['Gemini API', 'Google A2UI', 'Cloud Run', 'ElevenLabs', 'Vercel'],
    section: 'cloud',
    infra: 'ai',
    hasVideo: true,
    avatarAction: true,
  },
};

const CREDENTIALS = {
  comptia: {
    id: 'comptia',
    title: { de: 'CompTIA AI Help Desk Essentials', en: 'CompTIA AI Help Desk Essentials' },
    subtitle: { de: 'Kompetenzzertifikat · 2026 · PDF', en: 'Competency certificate · 2026 · PDF' },
    kind: 'pdf',
  },
  az900: {
    id: 'az900',
    title: { de: 'Microsoft Azure Fundamentals (AZ-900)', en: 'Microsoft Azure Fundamentals (AZ-900)' },
    subtitle: { de: 'Offiziell bei Microsoft verifiziert', en: 'Verified on Microsoft Learn' },
    kind: 'verified',
  },
  techstarter: {
    id: 'techstarter',
    title: { de: 'Techstarter – Cloud- & Webentwicklung', en: 'Techstarter – Cloud & Web Development' },
    subtitle: { de: '12 Monate Vollzeit · PDF · 2025', en: '12 months full-time · PDF · 2025' },
    kind: 'pdf',
  },
  devhaus: {
    id: 'devhaus',
    title: { de: 'Devhaus Leipzig – Code & Design', en: 'Devhaus Leipzig – Code & Design' },
    subtitle: { de: '660 Std. Bootcamp · PDF · 2023', en: '660 h bootcamp · PDF · 2023' },
    kind: 'pdf',
  },
  halle: {
    id: 'halle',
    title: { de: 'MLU Halle – Angewandte Geowissenschaften', en: 'MLU Halle – Applied Geosciences' },
    subtitle: { de: 'Transcript of Records · 26 ECTS · PDF', en: 'Transcript of Records · 26 ECTS · PDF' },
    kind: 'pdf',
  },
  bachelor: {
    id: 'bachelor',
    title: { de: 'Bachelor-Diplom Geologie (UFPA)', en: 'Bachelor Diploma in Geology (UFPA)' },
    subtitle: { de: 'Beglaubigte Übersetzung DE + PT · PDF', en: 'Certified translation DE + PT · PDF' },
    kind: 'pdf',
  },
  thesis: {
    id: 'thesis',
    title: { de: 'Bachelorarbeit Geologie (UFPA, 2016)', en: 'Geology Bachelor Thesis (UFPA, 2016)' },
    subtitle: { de: 'Volltext (Portugiesisch) · PDF', en: 'Full thesis (Portuguese) · PDF' },
    kind: 'pdf',
  },
  maps: {
    id: 'maps',
    title: { de: 'Geologische Karten & Profile', en: 'Geological Maps & Sections' },
    subtitle: { de: 'ArcGIS Pro · PDF-Sammlung', en: 'ArcGIS Pro · PDF collection' },
    kind: 'pdf',
  },
};

const SKILL_GROUP_LABELS = {
  cloud: { de: 'Cloud & Infrastruktur', en: 'Cloud & Infrastructure' },
  web: { de: 'Webentwicklung & APIs', en: 'Web Development & APIs' },
  support: { de: 'IT-Support & Help Desk', en: 'IT Support & Help Desk' },
  gis: { de: 'GIS & Geowissenschaften', en: 'GIS & Geosciences' },
  tools: { de: 'Tools & Testing', en: 'Tools & Testing' },
};

const GALLERIES = {
  highlights: {
    title: { de: 'Einblicke in meine Projekte', en: 'Snapshots of my work' },
    wide: true,
    items: [
      { src: 'assets/nt-app-poster.webp', fit: 'cover', title: { de: 'nextTram · iPhone & Watch', en: 'nextTram · iPhone & Watch' }, caption: { de: 'Live-Abfahrten auf Smartphone, Smartwatch & Alexa', en: 'Live transit departures on phone, watch & Alexa' } },
      { src: 'assets/cp-colors-poster.webp', fit: 'cover', title: { de: 'ChecklistPro · Offline PWA', en: 'ChecklistPro · Offline PWA' }, caption: { de: 'Einhändige Checklisten-App mit Co-Pilot', en: 'One-handed conditional checklist app with co-pilot' } },
      { src: 'assets/kb2-art.webp', fit: 'cover', title: { de: 'Kinderbuch-KI · Gemini Art', en: 'Kinderbuch AI · Gemini Art' }, caption: { de: 'KI-generierte Szenenbilder & geklonte Stimme', en: 'AI-generated scene illustrations & cloned voice' } },
      { src: 'assets/geo/geo-karte.webp', fit: 'contain', title: { de: 'Geologische Karte · ArcGIS Pro', en: 'Geological Map · ArcGIS Pro' }, caption: { de: 'Eigene Feldkartierung im Amazonas-Becken (UFPA)', en: 'Own field mapping in the Amazon Basin (UFPA)' } },
      { src: 'assets/gis-harz-photo.webp', fit: 'cover', title: { de: 'Feldfotos × Geologie · Harz', en: 'Field Photos × Geology · Harz' }, caption: { de: 'GPS-Exkursionsfotos + BGR/SGU Geodienste in ArcGIS', en: 'GPS field-trip photos + BGR/SGU layers in ArcGIS' } },
      { src: { de: 'assets/infra/ai-de.webp', en: 'assets/infra/ai-en.webp' }, fit: 'contain', title: { de: 'Architektur · KI-Zwilling', en: 'Architecture · AI Twin' }, caption: { de: 'Vercel Functions, Gemini API, GCS & Cloud Run', en: 'Vercel Functions, Gemini API, GCS & Cloud Run' } },
    ],
  },
  kinderbuch: {
    title: { de: 'KI-Kindergeschichten-Generator · Screens', en: "AI Children's Story Generator · Screens" },
    wide: false,
    section: 'kinderbuch',
    items: [
      { src: 'assets/kb2-welcome.webp', fit: 'contain', title: { de: 'Startseite', en: 'Home screen' }, caption: { de: 'Next.js Frontend mit Login und eigener Bibliothek', en: 'Next.js frontend with login and personal library' } },
      { src: 'assets/kb2-create.webp', fit: 'contain', title: { de: 'Idee eingeben', en: 'Enter a story idea' }, caption: { de: 'Gemini schreibt daraus eine ganze Kindergeschichte', en: 'Gemini turns a short prompt into a full story' } },
      { src: 'assets/kb2-voice.webp', fit: 'contain', title: { de: 'Eigene Stimme (ElevenLabs)', en: 'Cloned voice (ElevenLabs)' }, caption: { de: 'Geschichte in der geklonten Elternstimme anhören', en: 'Listen to the story read in your cloned voice' } },
      { src: 'assets/kb2-picture.webp', fit: 'contain', title: { de: 'KI-Illustration', en: 'AI scene illustration' }, caption: { de: 'Gemini erstellt passende Bilder zur Geschichte', en: 'Gemini generates matching illustrations for scenes' } },
      { src: 'assets/kb2-library.webp', fit: 'contain', title: { de: 'Meine Geschichten', en: 'My stories' }, caption: { de: 'Texte, Bilder und Audio pro Konto in MongoDB', en: 'Stories, art and audio saved per account in MongoDB' } },
    ],
  },
  nexttram: {
    title: { de: 'nextTram · App, Uhr & Alexa', en: 'nextTram · App, Watch & Alexa' },
    wide: true,
    section: 'nexttram',
    items: [
      { src: 'assets/nt-app-poster.webp', fit: 'cover', title: { de: 'iPhone & Smartwatch', en: 'iPhone & Smartwatch' }, caption: { de: 'Wann losgehen? Live-Countdown am Handgelenk', en: 'When to leave? Live countdown on phone and watch' } },
      { src: 'assets/nt-leave-poster.webp', fit: 'cover', title: { de: 'Abfahrts-Anzeige', en: 'Departure board' }, caption: { de: 'Transitous, DB & BVG HAFAS mit automatischem Fallback', en: 'Transitous, DB & BVG HAFAS with automatic fallback' } },
      { src: { de: 'assets/nt-alexa-de-poster.webp', en: 'assets/nt-alexa-en-poster.webp' }, fit: 'cover', title: { de: 'Live Alexa Skill', en: 'Live Alexa Skill' }, caption: { de: 'Sprachabfrage + MCP-Server über dasselbe Modul', en: 'Voice queries + MCP server powered by the same module' } },
    ],
  },
  checklistpro: {
    title: { de: 'ChecklistPro · Einblicke', en: 'ChecklistPro · Snapshots' },
    wide: true,
    section: 'checklistpro',
    items: [
      { src: 'assets/cp-ad-poster.webp', fit: 'cover', title: { de: 'ChecklistPro Trailer', en: 'ChecklistPro trailer' }, caption: { de: 'Einhändige React-PWA ohne Build-Schritt', en: 'One-handed React PWA with zero build step' } },
      { src: 'assets/cp-story-poster.webp', fit: 'cover', title: { de: 'Co-Pilot Story', en: 'Co-pilot story' }, caption: { de: 'Bedingte Checklisten mit eigenem Co-Pilot-Charakter', en: 'Conditional checklists with custom co-pilot character' } },
      { src: 'assets/cp-colors-poster.webp', fit: 'cover', title: { de: '4 Farbsets · 1 Klick', en: '4 colour themes · 1 click' }, caption: { de: 'Drei Designs, acht Looks, Haptik und komplett offline', en: 'Three layouts, eight looks, haptics and fully offline' } },
    ],
  },
  geology: {
    title: { de: 'Geologie, Karten & Feldfotos', en: 'Geology, Maps & Field Photos' },
    wide: true,
    section: 'geo',
    gisMap: true,
    items: [
      { src: 'assets/geo/geo-karte.webp', fit: 'contain', title: { de: 'Geologische Karte (ArcGIS Pro)', en: 'Geological map (ArcGIS Pro)' }, caption: { de: 'Pennsylvanium im Amazonas-Becken, Region Itaituba (PA)', en: 'Pennsylvanian of the Amazon Basin, Itaituba region (PA)' } },
      { src: 'assets/geo/lage-karte.webp', fit: 'contain', title: { de: 'Lagekarte Rio Tapajós', en: 'Location map · Rio Tapajós' }, caption: { de: 'SIRGAS 2000 / UTM 21S · eigene Feldkartierung', en: 'SIRGAS 2000 / UTM 21S · own field mapping' } },
      { src: 'assets/geo/strat-profile.webp', fit: 'contain', title: { de: 'Stratigraphische Profile', en: 'Stratigraphic sections' }, caption: { de: 'Aufschluss-Profile der Bachelorarbeit (UFPA 2016)', en: 'Outcrop profiles from my Bachelor thesis (UFPA 2016)' } },
      { src: 'assets/geo/schwerminerale-index.webp', fit: 'contain', title: { de: 'Schwermineral-Indizes', en: 'Heavy-mineral indices' }, caption: { de: 'RuZi, GZi & ZTi Diagramme zur Herkunftsanalyse', en: 'RuZi, GZi & ZTi provenance analysis charts' } },
      { src: 'assets/gis-harz-photo.webp', fit: 'cover', title: { de: 'Exkursion Harz · Oberjura', en: 'Harz field trip · Upper Jurassic' }, caption: { de: '26 GPS-Feldfotos automatisch mit BGR & SGU verknüpft', en: '26 GPS field photos automatically joined with BGR & SGU' } },
      { src: 'assets/gis-harz-geology.webp', fit: 'cover', title: { de: 'Geologie-Layer (ArcGIS Online)', en: 'Geology layer (ArcGIS Online)' }, caption: { de: 'Interaktive Webkarte mit Arcade-Pop-ups & GCS-Bucket', en: 'Interactive web map with Arcade pop-ups & GCS bucket' } },
    ],
  },
  architecture: {
    title: { de: 'Cloud- & Systemarchitektur', en: 'Cloud & System Architecture' },
    wide: true,
    section: 'cloud',
    items: [
      { src: { de: 'assets/infra/ai-de.webp', en: 'assets/infra/ai-en.webp' }, fit: 'contain', title: { de: 'KI-Zwilling & Live-Avatar', en: 'AI Twin & Live Avatar' }, caption: { de: 'Vercel Functions, Gemini API, GCS-Bucket & Cloud Run', en: 'Vercel Functions, Gemini API, GCS bucket & Cloud Run' } },
      { src: { de: 'assets/infra/kb-de.webp', en: 'assets/infra/kb-en.webp' }, fit: 'contain', title: { de: 'Kinderbuch-KI Infrastruktur', en: 'Kinderbuch AI Infrastructure' }, caption: { de: 'Next.js auf Vercel, Express auf Cloud Run, MongoDB & MCP', en: 'Next.js on Vercel, Express on Cloud Run, MongoDB & MCP' } },
      { src: { de: 'assets/infra/nt-de.webp', en: 'assets/infra/nt-en.webp' }, fit: 'contain', title: { de: 'nextTram Infrastruktur', en: 'nextTram Infrastructure' }, caption: { de: 'PWA, Upstash Redis, MCP-Server & Alexa Skill', en: 'PWA, Upstash Redis, MCP server & Alexa skill' } },
      { src: { de: 'assets/infra/cl-de.webp', en: 'assets/infra/cl-en.webp' }, fit: 'contain', title: { de: 'ChecklistPro Infrastruktur', en: 'ChecklistPro Infrastructure' }, caption: { de: 'Statische Vercel-Deployments, 100 % lokal im Browser', en: 'Static Vercel deployments, 100% local in browser' } },
      { src: { de: 'assets/infra/geo-de.webp', en: 'assets/infra/geo-en.webp' }, fit: 'contain', title: { de: 'Feldfotos × Geologie', en: 'Field Photos × Geology' }, caption: { de: 'Python EXIF-Pipeline, BGR/SGU REST, GCS & ArcGIS Online', en: 'Python EXIF pipeline, BGR/SGU REST, GCS & ArcGIS Online' } },
    ],
  },
};

const FAVORITES = {
  books: {
    theme: 'book',
    eyebrow: { de: 'BUCHTIPPS AUS DEM REGAL', en: 'FAVORITE BOOKS' },
    title: { de: 'Bücher, die mich geprägt haben', en: 'Books that stayed with me' },
    bookshelf: true,
    items: [
      { src: 'assets/covers/determined.webp', title: 'Determined', subtitle: 'Robert M. Sapolsky', tag: { de: 'Wissenschaft', en: 'Science' } },
      { src: 'assets/covers/thinkingfast.webp', title: 'Thinking, Fast and Slow', subtitle: 'Daniel Kahneman', tag: { de: 'Denken & Systeme', en: 'Thinking & Systems' } },
      { src: 'assets/covers/brain2.webp', title: 'Building a Second Brain', subtitle: 'Tiago Forte', tag: { de: 'Arbeit & Fokus', en: 'Work & Focus' } },
      { src: 'assets/covers/rising.webp', title: 'Rising Strong', subtitle: 'Brené Brown', tag: { de: 'Alle Bücher gelesen', en: 'Read all her books' } },
      { src: 'assets/covers/tb.webp', title: 'Everything Is Tuberculosis', subtitle: 'John Green', tag: { de: 'Geschichte & Medizin', en: 'History & Medicine' } },
      { src: 'assets/covers/build.webp', title: 'Build', subtitle: 'Tony Fadell', tag: { de: 'Produkt & Tech', en: 'Product & Tech' } },
    ],
  },
  reading: {
    theme: 'book',
    eyebrow: { de: 'GERADE AUF DEM NACHTTISCH', en: 'READING RIGHT NOW' },
    title: { de: 'Was ich aktuell lese', en: "What's on my desk right now" },
    bookshelf: true,
    items: [
      { src: 'assets/covers/claudecode.webp', title: 'Claude Code: Up and Running', subtitle: "Ken Kousen · O'Reilly", tag: { de: 'Tech & KI', en: 'Tech & AI' } },
      { src: 'assets/covers/courage.webp', title: 'The Courage to Be Disliked', subtitle: 'Ichiro Kishimi & Fumitake Koga', tag: { de: 'Philosophie', en: 'Philosophy' } },
      { src: 'assets/covers/gamechanger.webp', title: 'Game Changer', subtitle: 'Rachel Reid', tag: { de: 'Roman', en: 'Fiction' } },
    ],
  },
  movies: {
    theme: 'cinema',
    eyebrow: { de: 'LIEBLINGSFILME · KINO', en: 'FAVORITE MOVIES · CINEMA' },
    title: { de: 'Filme, die ich immer wieder schauen kann', en: 'All-time favorite films' },
    items: [
      { src: 'assets/movies/parasite.webp', title: 'Parasite', subtitle: 'Bong Joon-ho · 2019', tag: { de: 'Südkorea', en: 'South Korea' } },
      { src: 'assets/movies/socialnetwork.webp', title: 'The Social Network', subtitle: 'David Fincher · 2010', tag: { de: 'Tech-Drama', en: 'Tech Drama' } },
      { src: 'assets/movies/spiritedaway.webp', title: 'Spirited Away', subtitle: 'Hayao Miyazaki · 2001', tag: { de: 'Studio Ghibli', en: 'Studio Ghibli' } },
      { src: 'assets/movies/cityofgod.webp', title: 'City of God', subtitle: 'Fernando Meirelles · 2002', tag: { de: 'Brasilianischer Klassiker', en: 'Brazilian Classic' } },
      { src: 'assets/movies/centralstation.webp', title: 'Central Station', subtitle: 'Walter Salles · 1998', tag: { de: 'Brasilianischer Klassiker', en: 'Brazilian Classic' } },
    ],
  },
  series: {
    theme: 'cinema',
    eyebrow: { de: 'LIEBLINGSSERIEN · TV', en: 'FAVORITE SERIES · TV' },
    title: { de: 'Serien, die mich begeistern', en: 'Shows I love watching' },
    items: [
      { src: 'assets/movies/fleabag.webp', title: 'Fleabag', subtitle: 'Phoebe Waller-Bridge', tag: { de: 'Comedy-Drama', en: 'Comedy-Drama' } },
      { src: 'assets/movies/succession.webp', title: 'Succession', subtitle: 'HBO · Jesse Armstrong', tag: { de: 'Drama', en: 'Drama' } },
      { src: 'assets/movies/got.webp', title: 'Game of Thrones', subtitle: 'HBO · Fantasy', tag: { de: 'Klassiker', en: 'Epic Fantasy' } },
      { src: 'assets/movies/looking.webp', title: 'Looking', subtitle: 'HBO · San Francisco', tag: { de: 'Drama', en: 'Drama' } },
    ],
  },
};

const VALID_SECTIONS = new Set([
  'projekte', 'nexttram', 'checklistpro', 'kinderbuch', 'feldfotos', 'geo',
  'werdegang', 'skills', 'sprachen', 'cloud', 'leistungen', 'kontakt', 'publikationen',
]);

const PROJECT_IDS = Object.keys(PROJECTS);
const CREDENTIAL_IDS = Object.keys(CREDENTIALS);
const SKILL_GROUPS = Object.keys(SKILL_GROUP_LABELS);
const GALLERY_IDS = Object.keys(GALLERIES);
const FAVORITE_IDS = Object.keys(FAVORITES);

// Ultra-compact, shallow OpenAPI 3.0 schema for Gemini generationConfig.responseSchema.
// Keeps constrained decoding fast and avoids long free-form fields that can cause token repetition loops.
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  propertyOrdering: [
    'reply',
    'replyLang',
    'kind',
    'projectIds',
    'galleryId',
    'favoriteId',
    'locations',
    'credentialIds',
    'skills',
    'timeline',
    'contactSubject',
    'contactMessage',
    'followups',
  ],
  properties: {
    reply: {
      type: 'STRING',
      description: 'Short plain-text reply in the visitor language (1-3 sentences, under 60 words, suitable for voice; no markdown or URLs).',
    },
    replyLang: {
      type: 'STRING',
      enum: ['de', 'en'],
    },
    kind: {
      type: 'STRING',
      enum: ['none', 'projects', 'gallery', 'favorites', 'location', 'credentials', 'skills', 'timeline', 'contact'],
      description: 'Which interactive A2UI card to render below the reply.',
    },
    projectIds: {
      type: 'ARRAY',
      items: { type: 'STRING', enum: PROJECT_IDS },
      description: 'Only when kind="projects": 1 to 4 project IDs.',
    },
    galleryId: {
      type: 'STRING',
      enum: GALLERY_IDS,
      description: 'Only when kind="gallery": curated photo/screenshot/map/diagram gallery to display.',
    },
    favoriteId: {
      type: 'STRING',
      enum: FAVORITE_IDS,
      description: 'Only when kind="favorites": fun fanned cover/poster deck for favorite books, current reads, movies, or TV series.',
    },
    locations: {
      type: 'ARRAY',
      description: 'Only when kind="location": 1 to 4 grounded places from KNOWLEDGE (cities like Belém/Halle/Leipzig/Berlin, museums, holiday destinations, or favorite spots) with accurate WGS84 lat/lng coordinates.',
      items: {
        type: 'OBJECT',
        propertyOrdering: ['name', 'region', 'lat', 'lng', 'zoom', 'note', 'tag'],
        properties: {
          name: { type: 'STRING', description: 'Place name (e.g. "Belém", "Halle (Saale)", or a specific museum/landmark).' },
          region: { type: 'STRING', description: 'City/country or district (e.g. "Pará, Brazil" or "Berlin, Germany").' },
          lat: { type: 'NUMBER', description: 'Accurate WGS84 latitude (-85 to 85).' },
          lng: { type: 'NUMBER', description: 'Accurate WGS84 longitude (-180 to 180).' },
          zoom: { type: 'INTEGER', description: 'Map zoom: 11-12 for cities, 14-16 for museums/landmarks/favorite places, 6-9 for regions.' },
          note: { type: 'STRING', description: 'Brief 1-sentence personal connection strictly from KNOWLEDGE.' },
          tag: { type: 'STRING', description: 'Short 1-2 word badge in replyLang (e.g. "Hometown", "Museum", "Exchange", "Favorite spot").' },
        },
        required: ['name', 'region', 'lat', 'lng', 'note'],
      },
    },
    credentialIds: {
      type: 'ARRAY',
      items: { type: 'STRING', enum: CREDENTIAL_IDS },
      description: 'Only when kind="credentials": 1 to 5 credential IDs.',
    },
    skills: {
      type: 'ARRAY',
      description: 'Only when kind="skills": 4 to 10 short grounded skill pills (max 3 words per label).',
      items: {
        type: 'OBJECT',
        propertyOrdering: ['group', 'label', 'level'],
        properties: {
          group: { type: 'STRING', enum: SKILL_GROUPS },
          label: { type: 'STRING' },
          level: { type: 'STRING', enum: ['strong', 'working', 'related'] },
        },
        required: ['group', 'label', 'level'],
      },
    },
    timeline: {
      type: 'ARRAY',
      description: 'Only when kind="timeline": 3 to 4 brief chronological milestones.',
      items: {
        type: 'OBJECT',
        propertyOrdering: ['when', 'title', 'detail'],
        properties: {
          when: { type: 'STRING' },
          title: { type: 'STRING' },
          detail: { type: 'STRING' },
        },
        required: ['when', 'title', 'detail'],
      },
    },
    contactSubject: {
      type: 'STRING',
      description: 'Only when kind="contact": short email subject (max 6 words).',
    },
    contactMessage: {
      type: 'STRING',
      description: 'Only when kind="contact": brief 1-sentence prefill draft for the visitor.',
    },
    followups: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '2 to 3 short clickable follow-up questions in replyLang (max 7 words each).',
    },
  },
  required: ['reply', 'replyLang', 'kind'],
};

const { reply: _omitReply, ...COMPANION_PROPS } = RESPONSE_SCHEMA.properties;
const COMPANION_SCHEMA = {
  type: 'OBJECT',
  propertyOrdering: RESPONSE_SCHEMA.propertyOrdering.filter(k => k !== 'reply'),
  properties: COMPANION_PROPS,
  required: ['replyLang', 'kind'],
};

const LIVE_TOOL_DECLARATION = {
  name: 'show_a2ui_surface',
  description: 'Show an interactive Google A2UI visual card alongside the live avatar on the visitor\'s screen while speaking. Use whenever discussing projects, photos/maps/diagrams, favorite books/current reads/movies/series (kind="favorites"), places/cities/museums/favorite spots/holidays (kind="location"), certificates/degrees, skills, career timeline, or contact/hiring.',
  parameters: {
    type: 'OBJECT',
    properties: {
      ...COMPANION_PROPS,
      kind: {
        type: 'STRING',
        enum: ['projects', 'gallery', 'favorites', 'location', 'credentials', 'skills', 'timeline', 'contact'],
        description: 'Which interactive A2UI card to show alongside the avatar.',
      },
    },
    required: ['kind', 'replyLang'],
  },
};

const LABELS = {
  de: {
    projectsEyebrow: 'PROJEKTE',
    projectsTitle: 'Ausgewählte Projekte',
    credentialsEyebrow: 'NACHWEISE & ZERTIFIKATE',
    credentialsTitle: 'Zertifikate & Abschlüsse',
    skillsEyebrow: 'KOMPETENZEN & MATCH',
    skillsTitle: 'Cloud- & IT-Skills',
    timelineEyebrow: 'WERDEGANG',
    timelineTitle: 'Stationen im Überblick',
    contactEyebrow: 'KONTAKT',
    contactTitle: 'Schreib Mateus direkt',
    fieldName: 'Name',
    fieldEmail: 'E-Mail',
    fieldSubject: 'Betreff (optional)',
    fieldMessage: 'Nachricht',
    sendMessage: 'Nachricht senden',
    viewProject: 'Auf der Seite ansehen',
    openDemo: 'Live ansehen',
    openMap: 'Karte öffnen',
    openInfra: 'Infrastruktur',
    watchVideo: 'Erklärvideo',
    openPdf: 'PDF öffnen',
    verify: 'Verifizieren',
    fullTimeline: 'Kompletten Werdegang ansehen',
    allSkills: 'Alle Skills ansehen',
    openContact: 'Kontaktformular vorausfüllen',
    talkAvatar: 'Mit Live-Avatar sprechen',
    askProjectExample: 'Passendes Projekt zeigen',
    legendStrong: 'Praxiserprobt',
    legendWorking: 'Solide Basis',
    legendRelated: 'Angrenzend',
    nextQuestions: 'Weiterfragen',
    zoomHint: 'Zum Vergrößern klicken',
    openBookshelf: 'Alle 56 Bücher im Regal ansehen',
    deckHint: 'Antippen zum Vorziehen · erneut für Vollbild',
    locationEyebrow: 'ORTE & KARTE',
    openMaps: 'In Maps öffnen',
  },
  en: {
    projectsEyebrow: 'PROJECTS',
    projectsTitle: 'Selected projects',
    credentialsEyebrow: 'CREDENTIALS & CERTIFICATES',
    credentialsTitle: 'Certificates & diplomas',
    skillsEyebrow: 'SKILLS & ROLE FIT',
    skillsTitle: 'Cloud & IT skills',
    timelineEyebrow: 'BACKGROUND',
    timelineTitle: 'Career milestones',
    contactEyebrow: 'CONTACT',
    contactTitle: 'Message Mateus directly',
    fieldName: 'Name',
    fieldEmail: 'Email',
    fieldSubject: 'Subject (optional)',
    fieldMessage: 'Message',
    sendMessage: 'Send message',
    viewProject: 'Jump to section',
    openDemo: 'Open live',
    openMap: 'Open map',
    openInfra: 'Infrastructure',
    watchVideo: 'Explainer video',
    openPdf: 'Open PDF',
    verify: 'Verify',
    fullTimeline: 'View full timeline',
    allSkills: 'View all skills',
    openContact: 'Pre-fill contact form',
    talkAvatar: 'Talk to live avatar',
    askProjectExample: 'Show a matching project',
    legendStrong: 'Hands-on',
    legendWorking: 'Working knowledge',
    legendRelated: 'Related',
    nextQuestions: 'Keep exploring',
    zoomHint: 'Click to enlarge',
    openBookshelf: 'Explore all 56 books on the shelf',
    deckHint: 'Tap a cover to pull forward · tap again to zoom',
    locationEyebrow: 'PLACES & MAP',
    openMaps: 'Open in Maps',
  },
};

function clean(s, max = 100) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function unique(arr, max) {
  return [...new Set(arr)].slice(0, max);
}

/**
 * Compiles Gemini's compact structured payload into an authentic Google A2UI v1.0 message array:
 * [ createSurface, updateDataModel, updateComponents ]
 */
function buildA2UIMessages(payload, lang = 'de', surfaceId = `s-${Date.now().toString(36)}`, opts = {}) {
  if (!payload || typeof payload !== 'object') return [];
  const L = LABELS[lang === 'en' ? 'en' : 'de'];
  const kind = payload.kind || 'none';

  const followups = unique(
    (Array.isArray(payload.followups) ? payload.followups : [])
      .map(f => clean(typeof f === 'string' ? f : (f && (f.label || f.prompt)), 64))
      .filter(Boolean),
    3
  ).map(q => ({ label: q, prompt: q }));

  const dataModel = {};
  const components = [];
  const rootItems = [];
  let seq = 0;
  const nid = prefix => `${prefix}_${++seq}`;

  if (kind === 'projects') {
    const ids = unique((Array.isArray(payload.projectIds) ? payload.projectIds : []).filter(id => PROJECTS[id]), 4);
    if (ids.length) {
      dataModel.header = {
        eyebrow: L.projectsEyebrow,
        title: ids.length === 1 ? PROJECTS[ids[0]].title[lang] : L.projectsTitle,
      };
      dataModel.projects = ids.map(id => {
        const p = PROJECTS[id];
        return {
          id: p.id,
          title: p.title[lang],
          meta: p.meta[lang],
          summary: p.summary[lang],
          image: p.image,
          tags: p.tags.slice(0, 4).map(t => ({ label: t, tone: 'neutral' })),
        };
      });

      const projectCards = [];

      ids.forEach((id, idx) => {
        const p = PROJECTS[id];
        const pCard = nid('proj');
        const pItems = [];
        const imgId = nid('img');
        components.push({
          id: imgId,
          component: 'Image',
          src: { '@path': `/projects/${idx}/image` },
          alt: { '@path': `/projects/${idx}/title` },
          aspect: 'wide',
        });
        pItems.push(imgId);

        const metaId = nid('meta');
        const titleId = nid('ttl');
        const sumId = nid('sum');
        const tagsId = nid('tags');
        components.push({ id: metaId, component: 'Text', variant: 'mono', text: { '@path': `/projects/${idx}/meta` } });
        components.push({ id: titleId, component: 'Text', variant: 'title', text: { '@path': `/projects/${idx}/title` } });
        components.push({ id: sumId, component: 'Text', variant: 'body', text: { '@path': `/projects/${idx}/summary` } });
        components.push({ id: tagsId, component: 'BadgeList', items: { '@path': `/projects/${idx}/tags` } });
        pItems.push(metaId, titleId, sumId, tagsId);

        const actions = [];
        if (p.demoId) {
          const b = nid('btn');
          components.push({
            id: b, component: 'Button', variant: 'primary', icon: 'external', label: L.openDemo,
            action: { '@call': 'open_external', context: { id: p.demoId } },
          });
          actions.push(b);
        } else if (p.gisMap) {
          const b = nid('btn');
          components.push({
            id: b, component: 'Button', variant: 'primary', icon: 'map', label: L.openMap,
            action: { '@call': 'open_gis_map', context: {} },
          });
          actions.push(b);
        } else if (p.docId) {
          const b = nid('btn');
          components.push({
            id: b, component: 'Button', variant: 'primary', icon: 'doc', label: L.openPdf,
            action: { '@call': 'open_document', context: { id: p.docId } },
          });
          actions.push(b);
        }

        if (p.infra) {
          const b = nid('btn');
          components.push({
            id: b, component: 'Button', variant: p.hasVideo && !p.demoId ? 'primary' : 'secondary',
            icon: p.hasVideo ? 'play' : 'diagram',
            label: p.hasVideo ? L.watchVideo : L.openInfra,
            action: { '@call': 'open_infra', context: { key: p.infra, view: p.hasVideo ? 'video' : 'diagram' } },
          });
          actions.push(b);
        }

        if (p.avatarAction && !opts.inAvatar) {
          const b = nid('btn');
          components.push({
            id: b, component: 'Button', variant: 'secondary', icon: 'avatar', label: L.talkAvatar,
            action: { '@call': 'start_avatar', context: {} },
          });
          actions.push(b);
        }

        if (p.section && VALID_SECTIONS.has(p.section)) {
          const b = nid('btn');
          components.push({
            id: b, component: 'Button', variant: 'ghost', icon: 'arrow', label: L.viewProject,
            action: { '@call': 'scroll_to_section', context: { section: p.section } },
          });
          actions.push(b);
        }

        if (actions.length) {
          const rowId = nid('row');
          components.push({ id: rowId, component: 'Row', wrap: true, gap: 'sm', children: { items: actions } });
          pItems.push(rowId);
        }

        components.push({ id: pCard, component: 'Card', variant: 'project', children: { items: pItems } });
        projectCards.push(pCard);
      });

      if (projectCards.length > 1) {
        const carId = nid('car');
        components.push({
          id: carId,
          component: 'Carousel',
          label: { '@path': '/header/title' },
          children: { items: projectCards },
        });
        rootItems.push(carId);
      } else {
        rootItems.push(projectCards[0]);
      }
    }
  } else if (kind === 'gallery') {
    const g = GALLERIES[payload.galleryId] || GALLERIES.highlights;
    const slides = g.items.map(it => ({
      src: typeof it.src === 'string' ? it.src : (it.src[lang] || it.src.en),
      fit: it.fit || 'cover',
      title: it.title[lang],
      caption: it.caption[lang],
    }));
    dataModel.gallery = {
      title: g.title[lang],
      wide: !!g.wide,
      zoomHint: L.zoomHint,
      items: slides,
    };

    const slideIds = [];
    slides.forEach((_, idx) => {
      const mId = nid('media');
      components.push({
        id: mId,
        component: 'MediaCard',
        src: { '@path': `/gallery/items/${idx}/src` },
        fit: { '@path': `/gallery/items/${idx}/fit` },
        title: { '@path': `/gallery/items/${idx}/title` },
        caption: { '@path': `/gallery/items/${idx}/caption` },
        zoomHint: { '@path': '/gallery/zoomHint' },
        action: {
          '@call': 'open_lightbox',
          context: {
            index: idx,
            items: { '@path': '/gallery/items' },
            wide: { '@path': '/gallery/wide' },
          },
        },
      });
      slideIds.push(mId);
    });

    const carId = nid('car');
    components.push({
      id: carId,
      component: 'Carousel',
      label: { '@path': '/gallery/title' },
      children: { items: slideIds },
    });
    rootItems.push(carId);

    const gActions = [];
    if (g.gisMap) {
      const b = nid('btn');
      components.push({
        id: b, component: 'Button', variant: 'secondary', icon: 'map', label: L.openMap,
        action: { '@call': 'open_gis_map', context: {} },
      });
      gActions.push(b);
    }
    if (g.section && VALID_SECTIONS.has(g.section)) {
      const b = nid('btn');
      components.push({
        id: b, component: 'Button', variant: 'ghost', icon: 'arrow', label: L.viewProject,
        action: { '@call': 'scroll_to_section', context: { section: g.section } },
      });
      gActions.push(b);
    }
    if (gActions.length) {
      const rId = nid('row');
      components.push({ id: rId, component: 'Row', wrap: true, gap: 'sm', children: { items: gActions } });
      rootItems.push(rId);
    }
  } else if (kind === 'favorites') {
    const f = FAVORITES[payload.favoriteId] || FAVORITES.books;
    const deckItems = f.items.map(it => ({
      src: it.src,
      title: it.title,
      caption: it.subtitle,
      tag: typeof it.tag === 'string' ? it.tag : (it.tag ? (it.tag[lang] || it.tag.en) : ''),
    }));
    dataModel.favorites = {
      eyebrow: f.eyebrow[lang],
      title: f.title[lang],
      theme: f.theme || 'book',
      hint: L.deckHint,
      zoomHint: L.zoomHint,
      items: deckItems,
    };

    const ey = nid('ey');
    const hd = nid('hd');
    const deckId = nid('deck');
    components.push({ id: ey, component: 'Text', variant: 'eyebrow', text: { '@path': '/favorites/eyebrow' } });
    components.push({ id: hd, component: 'Text', variant: 'title', text: { '@path': '/favorites/title' } });
    components.push({
      id: deckId,
      component: 'ShowcaseDeck',
      theme: { '@path': '/favorites/theme' },
      hint: { '@path': '/favorites/hint' },
      zoomHint: { '@path': '/favorites/zoomHint' },
      items: { '@path': '/favorites/items' },
      action: {
        '@call': 'open_lightbox',
        context: {
          items: { '@path': '/favorites/items' },
          wide: false,
        },
      },
    });
    const cardItems = [ey, hd, deckId];
    if (f.bookshelf) {
      const div = nid('div');
      const shelfBtn = nid('btn');
      components.push({ id: div, component: 'Divider' });
      components.push({
        id: shelfBtn,
        component: 'Button',
        variant: 'secondary',
        icon: 'books',
        label: L.openBookshelf,
        action: { '@call': 'open_bookshelf', context: {} },
      });
      cardItems.push(div, shelfBtn);
    }
    const card = nid('card');
    components.push({ id: card, component: 'Card', variant: f.theme === 'cinema' ? 'cinema' : 'highlight', children: { items: cardItems } });
    rootItems.push(card);
  } else if (kind === 'location') {
    const rawLocs = Array.isArray(payload.locations) ? payload.locations : [];
    const items = rawLocs
      .filter(p => p && typeof p.name === 'string' && p.name.trim() && Number.isFinite(+p.lat) && Number.isFinite(+p.lng) && Math.abs(+p.lat) <= 85 && Math.abs(+p.lng) <= 180)
      .slice(0, 4)
      .map(p => ({
        name: p.name.trim().slice(0, 80),
        region: String(p.region || '').trim().slice(0, 80),
        lat: Math.round(+p.lat * 10000) / 10000,
        lng: Math.round(+p.lng * 10000) / 10000,
        zoom: Math.max(4, Math.min(17, Math.round(+p.zoom || 12))),
        note: String(p.note || '').trim().slice(0, 180),
        tag: String(p.tag || '').trim().slice(0, 32),
      }));
    if (items.length) {
      dataModel.location = {
        eyebrow: L.locationEyebrow,
        openMaps: L.openMaps,
        items,
      };
      const mapId = nid('map');
      components.push({
        id: mapId,
        component: 'MapCard',
        eyebrow: { '@path': '/location/eyebrow' },
        openMapsLabel: { '@path': '/location/openMaps' },
        items: { '@path': '/location/items' },
      });
      rootItems.push(mapId);
    }
  } else if (kind === 'credentials') {
    const ids = unique((Array.isArray(payload.credentialIds) ? payload.credentialIds : []).filter(id => CREDENTIALS[id]), 5);
    if (ids.length) {
      dataModel.header = {
        eyebrow: L.credentialsEyebrow,
        title: L.credentialsTitle,
      };
      dataModel.credentials = ids.map(id => {
        const c = CREDENTIALS[id];
        return { id: c.id, title: c.title[lang], subtitle: c.subtitle[lang], kind: c.kind };
      });

      const ey = nid('ey'); const hd = nid('hd');
      components.push({ id: ey, component: 'Text', variant: 'eyebrow', text: { '@path': '/header/eyebrow' } });
      components.push({ id: hd, component: 'Text', variant: 'title', text: { '@path': '/header/title' } });
      const items = [ey, hd];

      ids.forEach((id, idx) => {
        const c = CREDENTIALS[id];
        const docEl = nid('doc');
        components.push({
          id: docEl,
          component: 'DocumentItem',
          title: { '@path': `/credentials/${idx}/title` },
          subtitle: { '@path': `/credentials/${idx}/subtitle` },
          badge: c.kind === 'verified' ? L.verify : 'PDF',
          icon: c.kind === 'verified' ? 'verified' : 'doc',
          action: { '@call': 'open_document', context: { id: c.id } },
        });
        items.push(docEl);
      });

      const div = nid('div');
      const jump = nid('btn');
      components.push({ id: div, component: 'Divider' });
      components.push({
        id: jump, component: 'Button', variant: 'ghost', icon: 'arrow', label: L.fullTimeline,
        action: { '@call': 'scroll_to_section', context: { section: 'werdegang' } },
      });
      items.push(div, jump);

      const card = nid('card');
      components.push({ id: card, component: 'Card', variant: 'default', children: { items } });
      rootItems.push(card);
    }
  } else if (kind === 'skills') {
    const grouped = new Map();
    const seen = new Set();
    const rawSkills = Array.isArray(payload.skills) ? payload.skills : [];
    for (const s of rawSkills) {
      if (!s || !s.label) continue;
      const gKey = SKILL_GROUP_LABELS[s.group] ? s.group : 'tools';
      const label = clean(s.label, 34);
      const dedupKey = label.toLowerCase();
      if (!label || seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      const tone = ['strong', 'working', 'related'].includes(s.level) ? s.level : 'working';
      if (!grouped.has(gKey)) grouped.set(gKey, []);
      if (grouped.get(gKey).length < 6) grouped.get(gKey).push({ label, tone });
    }

    const groups = [...grouped.entries()]
      .slice(0, 3)
      .map(([gKey, items]) => ({ group: SKILL_GROUP_LABELS[gKey][lang], items }));

    if (groups.length) {
      dataModel.header = {
        eyebrow: L.skillsEyebrow,
        title: L.skillsTitle,
      };
      dataModel.skillGroups = groups;

      const ey = nid('ey'); const hd = nid('hd');
      components.push({ id: ey, component: 'Text', variant: 'eyebrow', text: { '@path': '/header/eyebrow' } });
      components.push({ id: hd, component: 'Text', variant: 'title', text: { '@path': '/header/title' } });
      const items = [ey, hd];

      groups.forEach((_, idx) => {
        const gLabel = nid('gl');
        const gBadges = nid('gb');
        components.push({ id: gLabel, component: 'Text', variant: 'mono', text: { '@path': `/skillGroups/${idx}/group` } });
        components.push({ id: gBadges, component: 'BadgeList', items: { '@path': `/skillGroups/${idx}/items` } });
        items.push(gLabel, gBadges);
      });

      const legend = nid('leg');
      dataModel.legend = `● ${L.legendStrong}  ·  ◐ ${L.legendWorking}  ·  ○ ${L.legendRelated}`;
      components.push({ id: legend, component: 'Text', variant: 'caption', text: { '@path': '/legend' } });

      const div = nid('div');
      const b1 = nid('btn'); const b2 = nid('btn'); const row = nid('row');
      components.push({ id: div, component: 'Divider' });
      components.push({
        id: b1, component: 'Button', variant: 'secondary', icon: 'arrow', label: L.allSkills,
        action: { '@call': 'scroll_to_section', context: { section: 'skills' } },
      });
      components.push({
        id: b2, component: 'Button', variant: 'ghost', icon: 'arrow', label: L.askProjectExample,
        action: {
          '@call': 'ask_followup',
          context: {
            prompt: lang === 'de'
              ? 'Welche Projekte hast du mit diesen Skills gebaut?'
              : 'Which projects have you built with these skills?',
          },
        },
      });
      components.push({ id: row, component: 'Row', wrap: true, gap: 'sm', children: { items: [b1, b2] } });
      items.push(legend, div, row);

      const card = nid('card');
      components.push({ id: card, component: 'Card', variant: 'default', children: { items } });
      rootItems.push(card);
    }
  } else if (kind === 'timeline') {
    const steps = (Array.isArray(payload.timeline) ? payload.timeline : [])
      .map(s => ({
        when: clean(s && s.when, 28),
        title: clean(s && s.title, 56),
        detail: clean(s && s.detail, 96),
      }))
      .filter(s => s.when && s.title)
      .slice(0, 4);

    if (steps.length) {
      dataModel.header = {
        eyebrow: L.timelineEyebrow,
        title: L.timelineTitle,
      };
      dataModel.timeline = steps;

      const ey = nid('ey'); const hd = nid('hd'); const tl = nid('tl'); const div = nid('div'); const jump = nid('btn');
      components.push({ id: ey, component: 'Text', variant: 'eyebrow', text: { '@path': '/header/eyebrow' } });
      components.push({ id: hd, component: 'Text', variant: 'title', text: { '@path': '/header/title' } });
      components.push({ id: tl, component: 'Timeline', items: { '@path': '/timeline' } });
      components.push({ id: div, component: 'Divider' });
      components.push({
        id: jump, component: 'Button', variant: 'secondary', icon: 'arrow', label: L.fullTimeline,
        action: { '@call': 'scroll_to_section', context: { section: 'werdegang' } },
      });

      const card = nid('card');
      components.push({ id: card, component: 'Card', variant: 'default', children: { items: [ey, hd, tl, div, jump] } });
      rootItems.push(card);
    }
  } else if (kind === 'contact') {
    dataModel.contact = {
      eyebrow: L.contactEyebrow,
      title: L.contactTitle,
      name: '',
      email: '',
      subject: clean(payload.contactSubject, 90) || (lang === 'de' ? 'Gesprächsanfrage' : 'Interview inquiry'),
      message: clean(payload.contactMessage, 260),
    };

    const ey = nid('ey'); const hd = nid('hd');
    const fName = nid('fld'); const fEmail = nid('fld'); const rTop = nid('row');
    const fSub = nid('fld'); const fMsg = nid('fld');
    const bSend = nid('btn'); const bMail = nid('btn'); const rAct = nid('row');

    components.push({ id: ey, component: 'Text', variant: 'eyebrow', text: { '@path': '/contact/eyebrow' } });
    components.push({ id: hd, component: 'Text', variant: 'title', text: { '@path': '/contact/title' } });
    components.push({ id: fName, component: 'TextField', field: 'name', inputType: 'text', label: L.fieldName, required: true, maxLength: 120, value: { '@path': '/contact/name' } });
    components.push({ id: fEmail, component: 'TextField', field: 'email', inputType: 'email', label: L.fieldEmail, required: true, maxLength: 160, value: { '@path': '/contact/email' } });
    components.push({ id: rTop, component: 'Row', grid: 2, gap: 'sm', children: { items: [fName, fEmail] } });
    components.push({ id: fSub, component: 'TextField', field: 'subject', inputType: 'text', label: L.fieldSubject, maxLength: 160, value: { '@path': '/contact/subject' } });
    components.push({ id: fMsg, component: 'TextField', field: 'message', multiline: true, rows: 3, label: L.fieldMessage, required: true, maxLength: 4000, value: { '@path': '/contact/message' } });
    components.push({
      id: bSend, component: 'Button', variant: 'primary', icon: 'mail', label: L.sendMessage,
      action: {
        '@call': 'submit_contact',
        context: {
          name: { '@path': '/contact/name' },
          email: { '@path': '/contact/email' },
          subject: { '@path': '/contact/subject' },
          message: { '@path': '/contact/message' },
        },
      },
    });
    components.push({
      id: bMail, component: 'Button', variant: 'ghost', icon: 'external', label: 'mateus@morgado.tech',
      action: { '@call': 'open_mailto', context: { subject: { '@path': '/contact/subject' } } },
    });
    components.push({ id: rAct, component: 'Row', wrap: true, gap: 'sm', children: { items: [bSend, bMail] } });

    const card = nid('card');
    components.push({ id: card, component: 'Card', variant: 'highlight', children: { items: [ey, hd, rTop, fSub, fMsg, rAct] } });
    rootItems.push(card);
  }

  if (followups.length) {
    dataModel.followups = followups;
    const chipsId = nid('chips');
    components.push({
      id: chipsId,
      component: 'ChipList',
      label: L.nextQuestions,
      items: { '@path': '/followups' },
    });
    rootItems.push(chipsId);
  }

  if (!rootItems.length) return [];

  components.unshift({
    id: 'root',
    component: 'Column',
    gap: 'sm',
    children: { items: rootItems },
  });

  return [
    {
      version: '1.0',
      createSurface: {
        surfaceId,
        catalogId: CATALOG_ID,
      },
    },
    {
      version: '1.0',
      updateDataModel: {
        surfaceId,
        path: '/',
        value: dataModel,
      },
    },
    {
      version: '1.0',
      updateComponents: {
        surfaceId,
        components,
      },
    },
  ];
}

module.exports = {
  CATALOG_ID,
  PROJECTS,
  CREDENTIALS,
  GALLERIES,
  FAVORITES,
  RESPONSE_SCHEMA,
  COMPANION_SCHEMA,
  LIVE_TOOL_DECLARATION,
  buildA2UIMessages,
};
