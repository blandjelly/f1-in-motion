# Praca z projektem

Kod źródłowy jest podzielony na moduły (HTML, 6 plików CSS, moduły ES). Krok budowania skleja je z powrotem w jeden
plik `dist/index.html`. Pierwotna wersja jednoplikowa jest zachowana w tagu
[`v0-single-file`](https://github.com/blandjelly/f1-in-motion/tree/v0-single-file).

Powiązane dokumenty: [ARCHITEKTURA.md](ARCHITEKTURA.md) (moduły, przepływ danych, zasady),
[TESTY.md](TESTY.md) (testy i uchwyty w konsoli).

## Szybki start

Wymagany Node.js 18+.

```powershell
npm install
```

```powershell
npm run dev
```

Otwórz http://localhost:8080. Edytujesz pliki w `src/` i odświeżasz przeglądarkę (bez budowania).

```powershell
npm run build
```

Tworzy `dist/index.html`: jeden samodzielny plik, który otwiera się dwuklikiem i nadaje się do publikacji jako artefakt.

| Polecenie | Co robi |
|---|---|
| `npm run dev` | serwer `src/` na http://localhost:8080 (moduły ES nie ładują się z `file://`) |
| `npm run build` | buduje `dist/index.html` (esbuild) |
| `npm run preview` | serwer `dist/` na http://localhost:8080, podgląd zbudowanej wersji |
| `npm test` | buduje i uruchamia testy `layout`, `interactions`, `model` (ok. 1 min) |
| `npm run test:autopilot` | pełny przejazd autopilota w czasie rzeczywistym (~2,5 min) |
| `npm run screenshots -- 1920x1080` | zrzuty 3D każdego rozdziału do `tests/out/` |

Potrzebny jest internet: Three.js 0.170 ładuje się z `cdn.jsdelivr.net` (przez `importmap` w `<head>`), a fonty Barlow
i Barlow Condensed z Google Fonts. Bez sieci strona przełącza się na tryb 2D: telemetria działa, scena 3D nie.

Przy `npm install` npm może ostrzec o skryptach instalacyjnych esbuild („install-scripts”). Można to zignorować:
esbuild działa bez nich.

## Struktura repozytorium

```
├─ src/                       źródła strony (to edytujesz)
│  ├─ index.html              cały HTML: pasek górny, 10 rozdziałów, HUD; linki do CSS i dwóch skryptów
│  ├─ css/                    style, w kolejności kaskady
│  │  ├─ base.css             zmienne kolorów (:root), skala --s, tło, scena
│  │  ├─ topbar.css           pasek górny, menu rozdziałów, przyciski (.ghost, .go)
│  │  ├─ chapters.css         rozdziały i panele: hero, .pan, wykresy, epoki, gra, Finish
│  │  ├─ hud.css              telemetria (lewy dół) i pomiar czasu z minimapą (prawy dół)
│  │  ├─ overlays.css         napis ładowania, toast, body.cutaway
│  │  └─ responsive.css       progi @media dla wąskich i niskich okien, reduced motion
│  └─ js/
│     ├─ main.js              wejście logiki strony: tryb 2D i pętla klatek
│     ├─ core.js              window.F1, $, $$, clamp, lerp, reduce
│     ├─ state.js             współdzielone flagi (ui.lapsDirty)
│     ├─ sim/                 model: tor, fizyka, przewidywanie zdarzeń
│     ├─ ui/                  HUD, przewijanie, autopilot, światła, gra, dźwięk, wykres, epoki
│     └─ scene/               scena 3D (osobne wejście: scene/index.js)
├─ tools/
│  ├─ build.mjs               src/ → dist/index.html
│  └─ serve.mjs               mały serwer plików bez zależności
├─ tests/                     testy Playwright (otwierają dist/index.html)
├─ docs/                      dokumentacja techniczna
├─ CLAUDE.md                  wskazówki dla agenta Claude Code
└─ dist/                      wynik budowania (nie trafia do gita)
```

## Typowe zmiany

| Chcę… | Gdzie |
|---|---|
| zmienić tekst rozdziału | `src/index.html`, odpowiednia `<section id="…">` |
| dodać epokę do historii | tablica `ERAS` w `src/js/ui/eras.js` |
| zmienić czas postoju autopilota | atrybut `data-dwell` sekcji w `src/index.html` |
| zmienić osiągi bolidu | obiekt `PH` w `src/js/sim/physics.js`; potem `npm run test:model` i popraw liczby w tekstach |
| zmienić kształt toru | tablica `SEGS` w `src/js/sim/track.js` |
| zmienić kadr kamery rozdziału | `pose()` → odpowiedni `case` w `src/js/scene/camera.js` |
| zmienić kolory interfejsu | zmienne w `:root` w `src/css/base.css` |
| zmienić kolory toru i otoczenia | materiały `M` w `src/js/scene/materials.js` |
| zmienić wygląd bolidu | `makeCar()` w `src/js/scene/car.js` |
| dodać rozdział | nowa `<section>` w `src/index.html` + `case` w `pose()` (+ ewentualnie `data-event`) |

Dodając lub przestawiając rozdział, pamiętaj o kolejności: rozdział nr `k` w `<main>` ma kamerę `case k` w `pose()`,
a efekty 3D w `scene/index.js` są przypięte do numerów rozdziałów (`w(1)`, `w(2)`…). Szczegóły w
[ARCHITEKTURA.md](ARCHITEKTURA.md#rozdziały).

**Dopisując nowy wymiar w CSS, zapisz go jako `calc(Npx*var(--s))`**, inaczej nie będzie się skalował na dużych
monitorach (patrz [Style i skalowanie](ARCHITEKTURA.md#style-i-skalowanie)).

## Publikacja jako artefakt Claude

Opublikowana wersja: https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb

Artefaktem jest zbudowany plik `dist/index.html`. Po zmianach uruchom `npm run build` i poproś Claude o ponowną
publikację `dist/index.html` do tego samego artefaktu. Strona spełnia zasady artefaktów: biblioteki tylko z
dozwolonego CDN, meta `claude:search` w `<head>`, linki otwierane w nowej karcie, `localStorage` w `try/catch`. Jeśli
zmienisz treść strony, zaktualizuj też opis w `<meta name="claude:search">` w `src/index.html`.
