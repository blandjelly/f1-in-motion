# Architektura

Strona składa się z trzech warstw: **HTML + CSS** (treść i wygląd), **logika strony** (`src/js/main.js` i to, co
importuje: model, HUD, przewijanie, autopilot) oraz **scena 3D** (`src/js/scene/index.js`). Logika i scena to dwa
osobne punkty wejścia, które komunikują się wyłącznie przez globalny obiekt `window.F1`.

## Spis treści

- [Kolejność ładowania i obiekt `F1`](#kolejność-ładowania-i-obiekt-f1)
- [Rozdziały](#rozdziały)
- [Logika strony (`src/js`)](#logika-strony-srcjs)
- [Scena 3D (`src/js/scene`)](#scena-3d-srcjsscene)
- [Style i skalowanie](#style-i-skalowanie)
- [Budowanie (`tools/build.mjs`)](#budowanie-toolsbuildmjs)
- [Zasady przy dalszej pracy](#zasady-przy-dalszej-pracy)

## Kolejność ładowania i obiekt `F1`

```
index.html
 ├─ <script type="importmap">     three → cdn.jsdelivr.net (Three.js 0.170)
 ├─ <script type="module" src="js/main.js">         logika: tworzy window.F1, startuje pętlę klatek
 └─ <script type="module" src="js/scene/index.js">  scena 3D: buduje świat, ustawia F1.render
```

1. `main.js` wykonuje się pierwszy. `core.js` tworzy `window.F1`, moduły `sim/` liczą tor i model, moduły `ui/`
   podpinają zdarzenia, a na końcu `main.js` odpala sekwencję świateł i pętlę `requestAnimationFrame`.
2. `scene/index.js` czyta z `F1` tor (`F1.track`), stan bolidu (`F1.car`) i pozycję przewijania (`F1.view`), buduje
   scenę i ustawia `F1.render(dt, t)`. Pętla w `main.js` woła ją w każdej klatce, jeśli istnieje.
3. Gdy scena jest gotowa: `F1.ready3d = true`, klasa `body.ready` (płynne pojawienie się płótna) i `F1.onReady()`.
4. Jeśli Three.js się nie załaduje (brak sieci, starsza przeglądarka), pada tylko `scene/index.js`. Po 20 s albo po
   błędzie budowy `F1.no3d()` dodaje klasę `body.no3d` i zmienia napis ładowania; telemetria działa dalej.

Pola `F1`:

| Pole | Kto ustawia | Kto czyta |
|---|---|---|
| `F1.track` | `sim/track.js` | scena (geometria toru), testy |
| `F1.phys` | `sim/physics.js` | konsola |
| `F1.car` | `sim/physics.js` | scena (pozycja, przechyły, temperatury tarcz, ERS), testy |
| `F1.view` (`p`, `ps`, `n`, `sides`) | `ui/scroll.js` | scena (kamera, wagi efektów) |
| `F1.lights`, `F1.lightsOut` | `ui/start-lights.js` | scena (brama startowa), autopilot |
| `F1.uiS` | `ui/scroll.js` (`uiScale()`) | wykres startu, scena (`fitEras()`) |
| `F1.reduce` | `core.js` | scena (bez drgań kamery) |
| `F1.pit` | `scene/pit.js` | `ui/hud.js` (panel Pit stop) |
| `F1.render`, `F1.ready3d` | `scene/index.js` | `main.js` |
| `F1.no3d`, `F1.onReady` | `main.js`, `ui/start-lights.js` | scena |
| `F1.simStep`, `F1.warp`, `F1.restart`, `F1.longStraight`, `F1.bigStops`, `F1.hardCorner`, `F1.launchData` | moduły `sim/` i `ui/` | testy, konsola |

## Rozdziały

Każdy rozdział to `<section class="ch" …>` wewnątrz `<main>` w `src/index.html`. Atrybuty sterują zachowaniem:

| Atrybut | Znaczenie |
|---|---|
| `id` | nazwa techniczna (`start`, `launch`, `straight`, `braking`, `corners`, `power`, `pit`, `eras`, `reflex`, `finish`) |
| `data-name` | etykieta w menu u góry (generowanym automatycznie w `ui/scroll.js`) |
| `data-side="l"` / `"r"` | po której stronie jest panel; kamera przesuwa bolid na drugą stronę |
| `data-dwell="11"` | ile sekund autopilot zatrzymuje się na rozdziale |
| `data-event="straight"` / `"brake"` / `"corner"` | „cięcie jak w transmisji”: po wejściu na rozdział symulacja przewija się do tego momentu okrążenia |
| `class="ch wide"` | szeroki panel (Eras); HUD się wtedy chowa |

Numer rozdziału (kolejność w `<main>`, od 0) jest używany w kilku miejscach:

- `scene/camera.js`, `pose(k, …)`: `case 0` … `case 8`, a dla Finish domyślna kamera krążąca wokół bolidu;
- `scene/index.js`, wagi efektów: `w(1)` Launch (smugi), `w(2)` Straight (smugi, iskry, drgania), `w(4)` Corners
  (opływ powietrza), `w(5)` Power (rentgen), `w(7)` Eras (ślad linii jazdy, widok z góry), `w(8)` Reflexes (kamera
  z kokpitu); światła śledzą boks w Pit stop (`ps` między 5,5 a 6,5);
- `ui/hud.js`: przewidywania „Next braking zone / corner” liczą się tylko w rozdziałach 2–4.

**Dodając lub przestawiając rozdział, przestaw też te numery.**

## Logika strony (`src/js`)

| Moduł | Zawartość |
|---|---|
| `core.js` | `window.F1` oraz pomocnicze `$`, `$$`, `clamp`, `lerp`, `reduce` (prefers-reduced-motion) |
| `state.js` | obiekt `ui` z flagami zapisywanymi przez kilka modułów (`ui.lapsDirty`) |
| `main.js` | wejście; tryb 2D (`F1.no3d`), pętla klatek: `simStep` → `updateView` → `apStep` → `hud` → `sndStep` → `F1.render` |

### `sim/` – model

- **`track.js`** – tor budowany „żółwiem” z tablicy `SEGS` (proste `S` i łuki `A`), domykany automatycznie,
  wygładzany; krzywizna `kapC`. **Linia jazdy** `R` to „gumka” naciągnięta w granicach toru (±5,2 m). Funkcje
  `at(s)` i `idxAt(s)` zamieniają przebyty dystans na punkt toru.
- **`physics.js`** – model punktu materialnego. Stałe w `PH`: masa 850 kg, `CdA` 1,32 (opór), `ClA` 3,9 (docisk),
  przyczepność `mu` 1,62, moc 760 kW. Obwiednia prędkości z hamowaniem liczonym wstecz, 8 biegów (`GV`), temperatury
  tarcz, ERS, aktywna aerodynamika (Straight/Corner Mode) i losowa zmiana przyczepności sektorów co okrążenie.
  Krok symulacji to `simStep(h)`; stan bolidu w obiekcie `car` (`F1.car`).
- **`lookahead.js`** – `predict()` przewiduje, kiedy nastąpi zdarzenie; `STR` wyznacza początek najdłuższej prostej,
  `BRKZ` duże hamowania, `CORZ` najmocniejszy zakręt na pełnym gazie; `warp()` przewija symulację tak, by zdarzenie
  wypadło 1–2 s po cięciu (z czarnym błyskiem `#cut`).

### `ui/` – interfejs

- **`launch-chart.js`** – wykres 0–300 km/h z tego samego modelu (SVG, przerysowywany przy zmianie rozmiaru).
- **`eras.js`** – tablica `ERAS` (rok, opis, moc) i jej lista w rozdziale Eras.
- **`hud.js`** – prędkość, bieg, diody, G-metr, pedały, minimapa, czasy sektorów, panele „Live from the car”,
  tabela okrążeń na Finish. Odświeżanie co 40 ms.
- **`start-lights.js`** – sekwencja świateł startowych (`startSequence()`, `F1.restart`), przycisk „Watch the start again”.
- **`scroll.js`** – menu rozdziałów; `measure()` liczy kotwice rozdziałów; `view.p` to ciągły numer rozdziału,
  który czyta kamera (`view.ps` to wersja wygładzona); `uiScale()` ustawia skalę interfejsu `--s`; `updateView()`
  zmienia aktywny rozdział i odpala cięcia `data-event`.
- **`autopilot.js`** – obiekt `AP` z trybami `launch` (czeka na zgaśnięcie świateł), `dwell`, `glide` (płynny
  przejazd, easing) i `relaunch`. Kółko myszy, strzałki lub klik w pasek przewijania oddają sterowanie, klawisz **A**
  włącza i wyłącza autopilota. Tu też `toast()` i obsługa klawiatury.
- **`reaction-game.js`** – test refleksu; najlepszy wynik zapisuje się w `localStorage` (`f1m-rx-best`).
- **`sound.js`** – syntezowany dźwięk silnika z WebAudio, domyślnie wyłączony.

Zależności (strzałka = importuje):

```
main ─► core, sim/*, ui/*
sim/track ─► core
sim/physics ─► core, state, sim/track
sim/lookahead ─► core, sim/track, sim/physics
ui/* ─► core, state, sim/*   oraz nawzajem (cykl):
   hud ─► scroll        scroll ─► autopilot, reaction-game
   autopilot ─► scroll, start-lights, reaction-game
   start-lights ─► scroll, autopilot      reaction-game ─► autopilot      sound ─► autopilot
```

Moduły `ui/` importują się nawzajem w cyklu, bo tak są ze sobą splecione (autopilot steruje światłami, przewijanie
przerywa grę itd.). Moduły ES to obsługują, ale z jednym warunkiem: **kod na najwyższym poziomie modułu `ui/` może
używać tylko `core.js`, `state.js` i `sim/`**. Rzeczy z innego modułu `ui/` wolno używać wyłącznie wewnątrz funkcji
(obsługa zdarzeń, pętla klatek). Inaczej moduł może się wykonać, zanim ten, z którego czyta, zdąży się zainicjować
(błąd `ReferenceError: Cannot access … before initialization`).

Zmienna `let` wyeksportowana z modułu jest dla innych modułów tylko do odczytu (widzą aktualną wartość, ale nie
mogą jej przypisać). Wartości zapisywane przez kilka modułów trzymaj więc w obiekcie, np. `ui` w `state.js`.

## Scena 3D (`src/js/scene`)

`index.js` buduje scenę w stałej kolejności i definiuje `F1.render`:

| Moduł | Zawartość |
|---|---|
| `util.js` | `V3`, `clamp`, `lerp`, `sstep`, `W3(x, y, h)` (współrzędne toru → świat Three.js), `makeRnd(seed)`, `bbox` |
| `stage.js` | renderer, scena z mgłą, kamera, oświetlenie środowiskowe; `targetPR()` – budżet ~5 mln pikseli bufora 3D |
| `textures.js` | tekstury rysowane na `<canvas>` (asfalt, tarki, LED, okna miasta, trawa, karbon, garaże, numer, tablice). Strona nie używa plików graficznych |
| `materials.js` | wspólne materiały `M` toru i otoczenia |
| `sky.js` | światła (półkula, główne z cieniem, wypełniające), niebo (shader), ziemia |
| `ribbons.js` | `strip()` – „wstęgi” wzdłuż linii środkowej; `add()` dodaje siatkę do sceny |
| `circuit.js` | asfalt, pobocza, tarki, bariery z LED, maszty z reflektorami, brama startowa, tablice hamowania |
| `trackside.js` | trybuna z kibicami i fleszami, aleja serwisowa i garaże, miasto w tle |
| `car.js` | bolid z przekrojów (`loft`), skrzydła z profili NACA (`foil`), koła z kolorem mieszanki, tarcze żarzące się według temperatur, ruchome klapy (Straight/Corner Mode), tryb rentgenowski napędu (`setXray`) |
| `effects.js` | linie opływu (Corners), smugi prędkości, iskry spod podłogi, świetlny ślad linii jazdy i znacznik (Eras) |
| `pit.js` | boks z drugim bolidem i ekipą mechaników, pętla postoju 8,2 s; stan w `F1.pit` |
| `camera.js` | `pose(k)` – kadr dla rozdziału `k`; płynne przejścia między rozdziałami; `setViewOffset` odsuwa bolid od panelu (`o.sh` poziomo, `o.sv` pionowo); `fitEras()` dopasowuje widok toru z góry do miejsca obok szerokiego panelu |
| `post.js` | post-processing: bloom (`UnrealBloomPass`) |
| `index.js` | składanie całości, `resize()`, `perfWatch()` (obniża rozdzielczość 3D, jeśli przez ~4 s jest poniżej 40 kl./s), `F1.render` |

**Losowość jest deterministyczna.** Tekstury, kibice, miasto i smugi korzystają z jednego generatora `rnd`
(ziarno 11). Kolejność budowania w `index.js` decyduje o tym, które liczby dostaje każdy element, więc jej zmiana
(albo dodanie nowego wywołania `rnd()` w środku) zmieni wygląd tekstur i rozmieszczenie obiektów. Nowe elementy
z losowością najlepiej budować na końcu albo z własnym `makeRnd(…)`.

## Style i skalowanie

- **Zmienne kolorów** są w `:root` w `css/base.css`: `--bg`, `--ink`, `--red`, `--panel`, `--line`, kolory czasów
  (`--pur` fiolet, `--grn` zieleń, `--yel` żółć), `--blue`. Na początku pliku jest też krótki opis stylu strony.
- **Skala `--s`**: wszystkie wymiary w CSS mają postać `calc(Npx*var(--s))`.
  - `uiScale()` ustawia `--s` = 1 do rozmiaru 1920×1080, a powyżej rośnie proporcjonalnie, maksymalnie do 2.
    Dlatego 1440p przy 100% dostaje skalę 1,33, a 4K przy 100% skalę 2. Każda strona wygląda więc jak układ Full HD.
  - **Dopisując nowy wymiar w px, zapisz go jako `calc(Npx*var(--s))`**.
- **Progi dla niskich okien** (np. ramka podglądu na laptopie) w `css/responsive.css`:
  `@media (max-height:900px)`, `(max-height:760px)` i `(max-height:720px)` zmniejszają panele, wykres i HUD; przy
  ≤720 px tabela okrążeń pokazuje tylko 3 wiersze.
- **`body.cutaway`** chowa HUD w rozdziałach Eras i Finish.
- Pliki CSS są ładowane i sklejane w kolejności z `src/index.html`; ta kolejność to kolejność kaskady.

## Budowanie (`tools/build.mjs`)

`npm run build` tworzy `dist/index.html`:

1. wszystkie lokalne `<link rel="stylesheet" href="css/…">` zamienia na jeden `<style>` (w tej samej kolejności);
2. `js/main.js` z importami pakuje (esbuild) w jeden zwykły `<script>` (format IIFE), tak jak w wersji pierwotnej;
3. `js/scene/index.js` pakuje w jeden `<script type="module">`; Three.js zostaje zewnętrzne i dalej ładuje się
   z CDN przez `importmap`.

Wynik nie jest minifikowany, żeby opublikowany artefakt dało się czytać. Nowy plik CSS wystarczy podlinkować
w `src/index.html`; nowy moduł JS wystarczy zaimportować – build go znajdzie.

## Zasady przy dalszej pracy

- Pracuj w `src/` przez `npm run dev`; `dist/` jest generowany i nie trafia do gita.
- Przed commitem uruchom `npm test` (buduje i sprawdza układ, interakcje i model).
- Cykl importów w `ui/`: na najwyższym poziomie modułu tylko `core`, `state`, `sim/` (patrz wyżej).
- Scena 3D nie importuje niczego z logiki strony – czyta tylko `window.F1`. Dzięki temu strona działa bez 3D.
- Nowe elementy sceny z `rnd()` dopisuj na końcu kolejności budowania.
- Zmieniając numery lub kolejność rozdziałów, popraw `pose()` i wagi `w(k)` (patrz [Rozdziały](#rozdziały)).
- Zmieniając model w `sim/physics.js`, uruchom `npm run test:model` i popraw liczby w tekstach rozdziałów.
