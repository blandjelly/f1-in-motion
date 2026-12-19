# Formula 1 in motion

Interaktywna strona (po angielsku) o dynamice Formuły 1. Fikcyjny bolid przejeżdża w 3D (Three.js) fikcyjny nocny tor
w czasie rzeczywistym, a kolejne rozdziały, przewijane ręcznie albo przyciskiem **Autopilot**, opowiadają o starcie,
prędkości, hamowaniu, zakrętach, napędzie, pit stopie i historii. Wszystkie liczby na telemetrii pochodzą z prostego
modelu fizyki w `src/js/sim/`.

Opublikowana wersja: https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb

Kod źródłowy jest podzielony na moduły (HTML, 6 plików CSS, moduły ES). Krok budowania skleja je z powrotem w jeden
plik `dist/index.html`, taki jak pierwotna strona. Pierwotna wersja jednoplikowa jest zachowana w tagu
[`v0-single-file`](https://github.com/blandjelly/f1-in-motion/tree/v0-single-file).

Szczegółowy opis modułów, przepływu danych i zasad: **[docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md)**.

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
├─ docs/ARCHITEKTURA.md       opis modułów i zasad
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
[docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md#rozdziały).

**Dopisując nowy wymiar w CSS, zapisz go jako `calc(Npx*var(--s))`**, inaczej nie będzie się skalował na dużych
monitorach (patrz „Style i skalowanie” w dokumentacji architektury).

## Testy

Testy otwierają zbudowany `dist/index.html` w Chromium (Playwright). Za pierwszym razem pobierz przeglądarkę:

```powershell
npx playwright install chromium
```

```powershell
npm test
```

`npm test` buduje stronę i uruchamia `layout`, `interactions` i `model`. Pojedyncze skrypty można też wywołać
bezpośrednio, np. `node tests/screenshots.cjs 2560x1440 1.5` (4K przy 150%). Aby przetestować wersję z `src/`, uruchom
`npm run dev` i ustaw zmienną `F1_PAGE`:

```powershell
$env:F1_PAGE = "http://localhost:8080/"; node tests/interactions.cjs
```

Testy 3D korzystają z programowego renderera (SwiftShader), więc są wolne, a symulacja idzie w nich w zwolnionym
tempie. To normalne i nie świadczy o wydajności strony na prawdziwej karcie graficznej.

| Plik | Co sprawdza |
|---|---|
| `tests/layout.cjs` | czy panele mieszczą się na ekranie i nie zachodzą na HUD (od 1200×610 do 3840×2160) |
| `tests/interactions.cjs` | klawiatura i mysz: autopilot, test refleksu, linki, komunikat o braku 3D |
| `tests/model.cjs` | czasy okrążeń, prędkość maks., przeciążenia, gdzie trafiają cięcia rozdziałów |
| `tests/autopilot.cjs` | pełny przejazd autopilota w czasie rzeczywistym z logiem |
| `tests/screenshots.cjs` | zrzuty 3D każdego rozdziału do `tests/out/` |

Przydatne uchwyty w konsoli przeglądarki (F12):

| Wywołanie | Co robi |
|---|---|
| `F1.car` | stan bolidu |
| `F1.simStep(0.02)` | krok symulacji |
| `F1.warp('brake')` | cięcie do najbliższego dużego hamowania |
| `F1.restart()` | ponowny start ze świateł |
| `F1.view` | pozycja przewijania |
| `F1.longStraight`, `F1.bigStops`, `F1.hardCorner` | cele cięć rozdziałów |

## Publikacja jako artefakt Claude

Artefaktem jest zbudowany plik `dist/index.html`. Po zmianach uruchom `npm run build` i poproś Claude o ponowną
publikację `dist/index.html` do tego samego artefaktu. Strona spełnia zasady artefaktów: biblioteki tylko z
dozwolonego CDN, meta `claude:search` w `<head>`, linki otwierane w nowej karcie, `localStorage` w `try/catch`. Jeśli
zmienisz treść strony, zaktualizuj też opis w `<meta name="claude:search">` w `src/index.html`.
