'use strict';
/* ===== Język angielski =====
   Program jest napisany po polsku, a tłumaczenie działa przy wyświetlaniu: obserwator podmienia napisy na stronie, więc logika dalej
   używa polskich nazw. Nowy napis dopisz niżej w postaci „polski|English”. Nazwy tworzone na stałe (warstwy, dokumenty) przechodzą przez T(). */
const EN = `
Czerwienie|Reds
Żółcie|Yellows
Zielenie|Greens
Cyjany|Cyans
Niebieskie|Blues
Karmazyny|Magentas
Czerwony|Red
Zielony|Green
Niebieski|Blue
Jasność/Kontrast|Brightness/Contrast
Jasność|Brightness
Kontrast|Contrast
Poziomy|Levels
Kanał|Channel
Krzywe|Curves
Ekspozycja|Exposure
Przesunięcie|Offset
Korekta gamma|Gamma Correction
Jaskrawość|Vibrance
Nasycenie|Saturation
Barwa/Nasycenie|Hue/Saturation
Zakres|Range
Wszystkie|All
Barwa|Hue
Koloruj|Colorize
Balans kolorów|Color Balance
Tony|Tone
Cienie|Shadows
Półcienie|Midtones
Podświetlenia|Highlights
Cyjan ↔ Czerwony|Cyan ↔ Red
Karmazyn ↔ Zielony|Magenta ↔ Green
Żółty ↔ Niebieski|Yellow ↔ Blue
Zachowaj luminancję|Preserve Luminosity
Czarno-biały|Black & White
Zabarwienie|Tint
Kolor zabarwienia|Tint Color
Filtr fotograficzny|Photo Filter
Filtr|Filter
Filtr ocieplający (85)|Warming Filter (85)
Filtr ocieplający (LBA)|Warming Filter (LBA)
Filtr ocieplający (81)|Warming Filter (81)
Filtr ochładzający (80)|Cooling Filter (80)
Filtr ochładzający (LBB)|Cooling Filter (LBB)
Filtr ochładzający (82)|Cooling Filter (82)
Żółty|Yellow
Sepia|Sepia
Pod wodą|Underwater
Własny kolor|Custom Color
Gęstość|Density
Mieszanie kanałów|Channel Mixer
Kanał wyjściowy|Output Channel
Stała|Constant
Monochromatyczny (używa kanału czerwonego)|Monochrome (uses the red channel)
Wyszukiwanie kolorów (LUT)|Color Lookup (LUT)
Plik 3D LUT (.cube)|3D LUT File (.cube)
Siła|Strength
Odwróć|Invert
Posteryzuj|Posterize
Próg|Threshold
Poziom progu|Threshold Level
Mapa gradientu|Gradient Map
Gradient|Gradient
Kolor selektywny|Selective Color
Kolory|Colors
Biele|Whites
Neutralne|Neutrals
Czernie|Blacks
Cyjan|Cyan
Karmazyn|Magenta
Czarny|Black
Cienie/Podświetlenia|Shadows/Highlights
Promień|Radius
Kolor|Color
Zastąp kolor|Replace Color
Zastępowany kolor (domyślnie pierwszoplanowy)|Color to replace (foreground by default)
Tolerancja|Tolerance
Kliknij, aby edytować gradient|Click to edit the gradient
nie wczytano|not loaded
Wczytaj LUT|Load LUT
Wczytaj .cube|Load .cube
Nieprawidłowy plik 3D LUT|Invalid 3D LUT file
Kliknij, aby dodać punkt. Wyciągnij lub Delete = usuń|Click to add a point. Drag it out or press Delete to remove it
Poziomy wejścia|Input Levels
Poziomy wyjścia|Output Levels
Krycie (%)|Opacity (%)
Położenie (%)|Location (%)
Usuń|Delete
Edytor gradientu|Gradient Editor
Ustawienia predefiniowane|Presets
Góra: krycie, dół: kolory. Kliknij pasek, aby dodać, odciągnij, aby usunąć.|Top: opacity, bottom: colors. Click the bar to add a stop, drag it away to remove it.
Anuluj|Cancel
Wątki|Threads
Podgląd|Preview
Wyzeruj|Reset
Autoodcień|Auto Tone
Autokontrast|Auto Contrast
Autokolor|Auto Color
Wyrównaj|Equalize
Zmniejsz nasycenie|Desaturate
Okrągła|Round
Kwadratowa|Square
Rozprysk|Spatter
Kreda|Chalk
Szczecina|Bristle
Liść|Leaf
Gwiazda|Star
Okrągły miękki|Soft Round
Okrągły twardy|Hard Round
Okrągły z naciskiem krycia|Round, Pressure Opacity
Kaligrafia|Calligraphy
Aerograf|Airbrush
Liście|Leaves
Gwiazdki|Stars
Kwadratowy|Square
Obszar jest pusty lub całkiem biały|The area is empty or completely white
Zdefiniuj pędzel|Define Brush
Nazwa|Name
Mój pędzel|My Brush
Pędzel|Brush Tool
Ołówek|Pencil Tool
Gumka|Eraser Tool
Stempel|Clone Stamp Tool
Pędzel korygujący|Healing Brush Tool
Punktowy pędzel korygujący|Spot Healing Brush Tool
Stempel ze wzorkiem|Pattern Stamp Tool
Pędzel historii|History Brush Tool
Rozmywanie|Blur Tool
Wyostrzanie|Sharpen Tool
Smużenie|Smudge Tool
Rozjaśnianie|Dodge Tool
Ściemnianie|Burn Tool
Gąbka|Sponge Tool
Gumka tła|Background Eraser Tool
Zastępowanie kolorów|Color Replacement Tool
Przytrzymaj Alt i kliknij, aby wskazać źródło|Hold Alt and click to set the source
Źródło historii nie pasuje do bieżącej warstwy lub rozmiaru|The history source does not match the current layer or size
Korygowanie|Healing
Ustawiono źródło|Source set
Rozmiar|Size
Twardość|Hardness
Zwykły|Normal
Rozpuszczanie|Dissolve
Ciemniej|Darken
Mnożenie|Multiply
Ściemnianie koloru|Color Burn
Ściemnianie liniowe|Linear Burn
Ciemniejszy kolor|Darker Color
Jaśniej|Lighten
Mnożenie odwrotności (Ekran)|Screen
Rozjaśnianie koloru|Color Dodge
Rozjaśnianie liniowe (Dodaj)|Linear Dodge (Add)
Jaśniejszy kolor|Lighter Color
Nakładka|Overlay
Łagodne światło|Soft Light
Ostre światło|Hard Light
Jaskrawe światło|Vivid Light
Światło liniowe|Linear Light
Światło punktowe|Pin Light
Mieszanie ostre|Hard Mix
Różnica|Difference
Wykluczenie|Exclusion
Odejmij|Subtract
Podziel|Divide
Przenikanie|Pass Through
Warstwa|Layer
Bez tytułu|Untitled
Nowy dokument|New Document
Brak aktywnej warstwy|No active layer
Warstwa jest zablokowana|The layer is locked
Warstwa jest ukryta|The layer is hidden
Zaznaczona jest grupa – wybierz warstwę|A group is selected – choose a layer
Warstwa dopasowania nie ma pikseli|An adjustment layer has no pixels
Piksele warstwy są zablokowane|The layer pixels are locked
Rasteryzuj|Rasterize
Migawka|Snapshot
Żaden piksel nie jest zaznaczony w ponad 50% – krawędź nie będzie widoczna|No pixels are more than 50% selected – the edges will not be visible
Zaznaczenie|Selection
Zaznacz wszystko|Select All
Usuń zaznaczenie|Deselect
Zaznacz ponownie|Reselect
Odwrotność zaznaczenia|Inverse Selection
Wczytaj zaznaczenie|Load Selection
Wtapianie|Feather
Rozszerzenie zaznaczenia|Expand Selection
Zwężenie zaznaczenia|Contract Selection
Obramowanie zaznaczenia|Border Selection
Gładkie zaznaczenie|Smooth Selection
Wyjście z szybkiej maski|Exit Quick Mask
Szybka maska|Quick Mask
Uśrednij|Average
Rozmycie|Blur
Rozmycie silniejsze|Blur More
Rozmycie pudełkowe|Box Blur
Rozmycie gaussowskie|Gaussian Blur
Poruszenie|Motion Blur
Kąt|Angle
Odległość|Distance
Rozmycie promieniste|Radial Blur
Wartość|Amount
Metoda|Method
Obrót|Spin
Powiększenie|Zoom
Rozmycie powierzchniowe|Surface Blur
Położenie ostrości|Focus Position
Szerokość ostrości|Focus Width
Przejście|Transition
Ściśnięcie|Pinch
Współrzędne biegunowe|Polar Coordinates
Tryb|Mode
Prostokątne na biegunowe|Rectangular to Polar
Biegunowe na prostokątne|Polar to Rectangular
Zmarszczki|Ripple
Mały|Small
Średni|Medium
Duży|Large
Sferyzacja|Spherize
Wir|Twirl
Fala|Wave
Długość fali|Wavelength
Amplituda pozioma|Horizontal Amplitude
Amplituda pionowa|Vertical Amplitude
Typ|Type
Sinusoida|Sine
Trójkąt|Triangle
Kwadrat|Square
Zygzak|ZigZag
Grzbiety|Ridges
Dodaj szum|Add Noise
Rozkład|Distribution
Jednorodny|Uniform
Gaussowski|Gaussian
Monochromatyczny|Monochromatic
Usuń kurz (Despeckle)|Despeckle
Kurz i rysy|Dust & Scratches
Mediana|Median
Redukuj szum|Reduce Noise
Zachowaj detale|Preserve Details
Kolorowy raster|Color Halftone
Maks. promień|Max. Radius
Krystalizacja|Crystallize
Rozmiar komórki|Cell Size
Podziel na fragmenty|Fragment
Mozaika|Mosaic
kw.|sq.
Puentylizm|Pointillize
Chmury|Clouds
Chmury różnicowe|Difference Clouds
Flara obiektywu|Lens Flare
Położenie X|Position X
Położenie Y|Position Y
Wyostrz|Sharpen
Wyostrz mocniej|Sharpen More
Maska wyostrzająca|Unsharp Mask
Inteligentne wyostrzanie|Smart Sharpen
Redukcja szumu|Noise Reduction
Dyfuzja|Diffuse
Płaskorzeźba|Emboss
Wysokość|Height
Znajdź krawędzie|Find Edges
Świecące krawędzie|Glowing Edges
Farba olejna|Oil Paint
Stylizacja|Stylization
Solaryzacja|Solarize
Wiatr|Wind
Długość|Length
Kierunek|Direction
Z prawej|From the Right
Z lewej|From the Left
Górnoprzepustowy|High Pass
Maksimum|Maximum
Minimum|Minimum
Poziomo|Horizontal
Pionowo|Vertical
Zawijaj|Wrap Around
Własny filtr|Custom Filter
Skala|Scale
Osłabić można tylko ostatnią operację na pikselach|Only the last pixel operation can be faded
Osłab|Fade
Krycie|Opacity
Osłabienie|Fade
Wypaczenie do przodu|Forward Warp
Rekonstrukcja|Reconstruct
Wir w prawo|Twirl Clockwise
Wir w lewo|Twirl Counterclockwise
Ściągnięcie|Pucker
Wydęcie|Bloat
Zablokuj maską|Freeze Mask
Odblokuj maskę|Thaw Mask
Skraplanie|Liquify
Rozmiar pędzla|Brush Size
Nacisk|Pressure
Przywróć wszystko|Restore All
Balans bieli|White Balance
Temperatura|Temperature
Odcień|Tint
Ton|Tone
Światła|Highlights
Obecność|Presence
Tekstura|Texture
Przejrzystość|Clarity
Usuwanie zamglenia|Dehaze
Szczegóły|Detail
Efekty|Effects
Winieta|Vignette
Ziarno|Grain
Przytrzymaj, aby zobaczyć oryginał|Hold to see the original
Przed / Po|Before / After
Auto|Auto
Resetuj wszystko|Reset All
Filtr Camera Raw|Camera Raw Filter
Camera Raw: przetwarzanie pełnej rozdzielczości…|Camera Raw: processing at full resolution…
Skos i płaskorzeźba|Bevel & Emboss
Obrys|Stroke
Cień wewnętrzny|Inner Shadow
Blask wewnętrzny|Inner Glow
Nakładka koloru|Color Overlay
Nakładka gradientu|Gradient Overlay
Nakładka wzorku|Pattern Overlay
Blask zewnętrzny|Outer Glow
Cień|Drop Shadow
Pierwszy plan → tło|Foreground → Background
Pierwszy plan → przezroczystość|Foreground → Transparent
Czarny, biały|Black, White
Widmo|Spectrum
Zachód słońca|Sunset
Ocean|Ocean
Mięta|Mint
Ogień|Fire
Złoto|Gold
Chrom|Chrome
Fiolet, pomarańcz|Violet, Orange
Stal|Steel
Szachownica|Checkerboard
Kropki|Dots
Paski ukośne|Diagonal Stripes
Kratka|Grid
Cegły|Bricks
Papier|Paper
Wzorek będzie dostępny tylko do zamknięcia programu (za duży)|The pattern will be available only until you close the program (too large)
brak WebGL2|no WebGL2
za mało pamięci karty|not enough graphics memory
odczyt granic|reading bounds
Obrazy i projekty|Images and projects
Projekt ImageCut|ImageCut project
Obrazy|Images
Wszystkie pliki|All files
Nie można odczytać obrazu (nieobsługiwany lub uszkodzony plik)|Cannot read the image (unsupported or damaged file)
Nieobsługiwany plik TIFF|Unsupported TIFF file
Obsługiwane są tylko 8-bitowe pliki TIFF|Only 8-bit TIFF files are supported
Nieobsługiwana kompresja TIFF (obsługiwane: brak, LZW, PackBits)|Unsupported TIFF compression (supported: none, LZW, PackBits)
Otwórz obraz lub projekt|Open an image or project
Nie można otworzyć|Cannot open
Wczytywanie|Loading
Tło|Background
Otwarcie|Open
Błąd wczytywania|Loading failed
Nieobsługiwany plik|Unsupported file
Umieść obraz|Place Image
Umieszczenie pliku|Place File
Wczytaj pliki do stosu|Load Files into Stack
Stos|Stack
Wklejenie do środka|Paste Into
Wklejenie|Paste
Zapisz projekt|Save Project
Zapisywanie|Saving
Zapisano|Saved
Błąd zapisu|Saving failed
Uszkodzona warstwa w projekcie|Damaged layer in the project
Projekt zapisano w nowszej wersji programu|The project was saved in a newer version of the program
Plik projektu jest uszkodzony|The project file is damaged
To nie jest plik projektu ImageCut|This is not an ImageCut project file
Otwarcie projektu|Open Project
Odzyskiwanie|Recovery
Odzyskaj|Recover
Odrzuć|Discard
odzyskany|recovered
Dokument nie był jeszcze zapisany|The document has not been saved yet
Przywrócić wersję z dysku? Tę operację można cofnąć.|Restore the version from disk? This can be undone.
Przywróć|Revert
Przywrócenie|Revert
PSD (Photoshop, z warstwami)|PSD (Photoshop, with layers)
PNG (bezstratny, przezroczystość)|PNG (lossless, transparency)
JPG (stratny, mały rozmiar)|JPG (lossy, small size)
WEBP (nowoczesny, przezroczystość)|WEBP (modern, transparency)
BMP (bitmapa 24-bit)|BMP (24-bit bitmap)
TIFF (bezstratny, przezroczystość)|TIFF (lossless, transparency)
ICO (ikona Windows, do 256 px)|ICO (Windows icon, up to 256 px)
Jakość|Quality
Kolor tła (dla formatów bez przezroczystości)|Background color (for formats without transparency)
Szacowany rozmiar pliku|Estimated file size
Eksportuj obraz|Export Image
Format|Format
Eksportuj tylko zaznaczony obszar|Export the selected area only
Eksportuj|Export
Eksportowanie|Exporting
Wyeksportowano|Exported
Pokaż w folderze|Show in folder
Błąd eksportu|Export failed
Zaznaczony obszar jest pusty|The selected area is empty
Wycięcie|Cut
Schowek nie zawiera obrazu|The clipboard does not contain an image
Ze schowka|From Clipboard
Wklejenie warstwy|Paste Layer
Plik|File
Nowy|New
Otwórz|Open
Nowy ze schowka|New from Clipboard
Otwórz ostatnie|Open Recent
Wyczyść listę ostatnich plików|Clear Recent File List
Zamknij|Close
Zamknij wszystko|Close All
Zapisz|Save
Zapisz jako|Save As
Zapisz kopię|Save a Copy
Szybki eksport jako PNG|Quick Export as PNG
Eksportuj jako|Export As
Zapisz dla Internetu|Save for Web
Warstwy na pliki|Layers to Files
Umieść osadzone|Place Embedded
Skrypty|Scripts
Informacje o pliku|File Info
Drukuj|Print
Zakończ|Exit
Edycja|Edit
Cofnij|Undo
Ponów|Redo
Przełącz ostatni stan|Toggle Last State
Wytnij|Cut
Kopiuj|Copy
Kopiuj złączone|Copy Merged
Wklej|Paste
Wklej specjalnie|Paste Special
Wklej w tym samym miejscu|Paste in Place
Wklej do środka|Paste Into
Najpierw zaznacz obszar|Select an area first
Wymaż|Clear
Wypełnij|Fill
Obrysuj|Stroke
Wypełnienie z uwzględnieniem zawartości|Content-Aware Fill
Wypełnij kolorem pierwszego planu|Fill with Foreground Color
Wypełnij kolorem tła|Fill with Background Color
Przekształć swobodnie|Free Transform
Przekształć|Transform
Jeszcze raz|Again
Nie ma czego powtórzyć|Nothing to repeat
Przekształcenie|Transform
Skaluj|Scale
Obróć|Rotate
Pochyl|Skew
Zniekształć|Distort
Perspektywa|Perspective
Obróć o 180°|Rotate 180°
Obrót o 180°|Rotate 180°
Obróć o 90° zgodnie z ruchem wskazówek|Rotate 90° Clockwise
Obrót o 90°|Rotate 90°
Obróć o 90° przeciwnie do ruchu wskazówek|Rotate 90° Counterclockwise
Obrót o -90°|Rotate -90°
Odbij w poziomie|Flip Horizontal
Odbij w pionie|Flip Vertical
Zdefiniuj wzorek|Define Pattern
Skróty klawiszowe|Keyboard Shortcuts
Otwórz w ImageCut|Open in ImageCut
„Otwórz w ImageCut” w menu plików|“Open in ImageCut” in file menu
Pod prawym przyciskiem myszy na zdjęciach, plikach PSD i .icut.|When you right-click images, PSD and .icut files.
Nie udało się zmienić menu w Windowsie|Could not change the Windows menu
Ustawienia|Settings
Obraz|Image
Dopasowania|Adjustments
Autotonacja|Auto Tone
Rozmiar obrazu|Image Size
Rozmiar obszaru roboczego|Canvas Size
Obracanie obrazu|Image Rotation
90° zgodnie z ruchem wskazówek|90° Clockwise
90° przeciwnie do ruchu wskazówek|90° Counterclockwise
Dowolnie|Arbitrary
Odbij obszar roboczy w poziomie|Flip Canvas Horizontal
Odbij obszar roboczy w pionie|Flip Canvas Vertical
Kadruj|Crop
Przytnij|Trim
Odsłoń wszystko|Reveal All
Powiel|Duplicate
Powiel złączony|Duplicate Merged
Nowa|New
Warstwa (bez okna)|Layer (no dialog)
Grupa|Group
Grupa z warstw|Group from Layers
Warstwa przez kopiowanie|Layer via Copy
Warstwa przez wycięcie|Layer via Cut
Powiel warstwę|Duplicate Layer
Ukryte warstwy|Hidden Layers
Usunięcie ukrytych warstw|Delete Hidden Layers
Zmień nazwę warstwy|Rename Layer
Styl warstwy|Layer Style
Kopiuj styl warstwy|Copy Layer Style
Wklej styl warstwy|Paste Layer Style
Wyczyść styl warstwy|Clear Layer Style
Nowa warstwa wypełnienia|New Fill Layer
Nowa warstwa dopasowania|New Adjustment Layer
Opcje zawartości warstwy|Layer Content Options
Maska warstwy|Layer Mask
Ukryj wszystko|Hide All
Odsłoń zaznaczenie|Reveal Selection
Ukryj zaznaczenie|Hide Selection
Z przezroczystości|From Transparency
Rozłącz|Unlink
Połącz|Link
Połączenie maski|Link Mask
Zwolnij maskę przycinającą|Release Clipping Mask
Utwórz maskę przycinającą|Create Clipping Mask
Obiekty inteligentne|Smart Objects
Konwertuj na obiekt inteligentny|Convert to Smart Object
Edytuj zawartość|Edit Contents
Zamień zawartość|Replace Contents
Wszystkie warstwy|All Layers
Grupuj warstwy|Group Layers
Rozgrupuj warstwy|Ungroup Layers
Ukryj warstwy|Hide Layers
Pokaż warstwy|Show Layers
Widoczność|Visibility
Ułóż|Arrange
Przesuń na wierzch|Bring to Front
Przesuń do przodu|Bring Forward
Przesuń do tyłu|Send Backward
Przesuń na spód|Send to Back
Górne krawędzie|Top Edges
Środki w pionie|Vertical Centers
Dolne krawędzie|Bottom Edges
Lewe krawędzie|Left Edges
Środki w poziomie|Horizontal Centers
Prawe krawędzie|Right Edges
Rozłóż|Distribute
Odblokuj warstwy|Unlock Layers
Zablokuj warstwy|Lock Layers
Blokada warstwy|Layer Lock
Połącz / rozłącz warstwy|Link / Unlink Layers
Złącz warstwy|Merge Layers
Złącz grupę|Merge Group
Złącz w dół|Merge Down
Złącz widoczne|Merge Visible
Odbij widoczne na nowej warstwie|Stamp Visible
Spłaszcz obraz|Flatten Image
Tekst|Type
Panele|Panels
Panel Znak|Character Panel
Panel Akapit|Paragraph Panel
Utwórz ścieżkę roboczą|Create Work Path
Ścieżka z tekstu|Path from Text
Konwertuj na kształt|Convert to Shape
Tekst na kształt|Text to Shape
Rasteryzuj warstwę tekstową|Rasterize Type Layer
Konwertuj na tekst punktowy|Convert to Point Text
Konwertuj na tekst akapitowy|Convert to Paragraph Text
Konwersja tekstu|Convert Text
Wielkość liter|Change Case
WERSALIKI|UPPERCASE
małe litery|lowercase
Jak W Tytule|Title Case
Znajdź i zamień tekst|Find and Replace Text
Zaznacz|Select
Wszystko|All
Odwrotność|Inverse
Znajdź warstwy|Find Layers
Zakres kolorów|Color Range
Obiekt (temat)|Subject
Zaznacz i maskuj|Select and Mask
Modyfikuj|Modify
Obramowanie|Border
Szerokość (px)|Width (px)
Gładkie|Smooth
Promień (px)|Radius (px)
Rozszerz|Expand
Rozszerz zaznaczenie|Expand Selection
Piksele|Pixels
Zmniejsz|Contract
Zmniejsz zaznaczenie|Contract Selection
Wtapianie zaznaczenia|Feather Selection
Powiększ|Grow
Podobne|Similar
Przekształć zaznaczenie|Transform Selection
Edytuj w trybie szybkiej maski|Edit in Quick Mask Mode
Edytuj w trybie szybkiej maski (Q)|Edit in Quick Mask Mode (Q)
Zapisz zaznaczenie|Save Selection
Ostatni filtr|Last Filter
Artystyczne i stylizacja obrazu|Artistic & Stylize
Inne|Other
Własny|Custom
Renderowanie|Render
Galeria rozmyć|Blur Gallery
Szum|Noise
Zniekształcanie|Distort
Widok|View
Pomniejsz|Zoom Out
Dopasuj do ekranu|Fit on Screen
Wypełnij ekran|Fill Screen
Wyzeruj obrót widoku|Reset View Rotation
Tryb ekranu|Screen Mode
Standardowy|Standard
Pełnoekranowy z paskiem menu|Full Screen with Menu Bar
Pełnoekranowy|Full Screen
Ekstra|Extras
Pokaż|Show
Siatka|Grid
Linie pomocnicze|Guides
Siatka pikseli|Pixel Grid
Miarki|Rulers
Przyciągaj|Snap
Zablokuj linie pomocnicze|Lock Guides
Wyczyść linie pomocnicze|Clear Guides
Wyczyszczenie linii|Clear Guides
Nowa linia pomocnicza|New Guide
Nowy układ linii pomocniczych|New Guide Layout
Linie pomocnicze z kształtu|New Guides from Shape
Linie z kształtu|Guides from Shape
Okno|Window
Wyzeruj obszar roboczy|Reset Workspace
Pomoc|Help
O programie ImageCut|About ImageCut
Zapisano kopię|Copy saved
Warstwy na pliki – podaj nazwę bazową|Layers to Files – enter a base name
Eksportowanie warstw|Exporting layers
Położenie|Position
Wymiary|Dimensions
Rozdzielczość|Resolution
Rozmiar wydruku|Print Size
RGB, 8 bitów/kanał|RGB, 8 bits/channel
Warstwy|Layers
Pamięć warstw|Layer Memory
Pionowa|Vertical
Pozioma|Horizontal
Orientacja|Orientation
Położenie (px lub %)|Position (px or %)
Kolumny|Columns
Rzędy|Rows
Odstęp (px)|Gutter (px)
Margines (px)|Margin (px)
Wyczyść istniejące linie|Clear existing guides
Układ linii pomocniczych|Guide Layout
Znajdź|Find
Zamień na|Change to
Zamień wszystko|Change All
Zamiana tekstu|Replace Text
Zamieniono wystąpień|Replacements made
Ekran startowy|Home Screen
Kadrowanie|Crop Tool
Automatycznie (dwusześcienna)|Automatic (bicubic)
Najbliższy sąsiad (twarde krawędzie)|Nearest Neighbor (hard edges)
Szerokość|Width
Jednostka|Unit
Zachowaj proporcje|Constrain Proportions
Rozdzielczość (piksele/cal)|Resolution (pixels/inch)
Ponowne próbkowanie|Resample
Nieprawidłowy rozmiar|Invalid size
Przezroczystość|Transparency
Pierwszy plan|Foreground
Biały|White
Szary|Gray
Wysokość (px)|Height (px)
Względnie|Relative
Kotwica|Anchor
Kolor rozszerzenia (na najniższej warstwie)|Extension color (on the bottom layer)
Obróć obszar roboczy|Rotate Canvas
Kąt (dodatni = w prawo)|Angle (positive = clockwise)
Odbicie obszaru w poziomie|Flip Canvas Horizontal
Odbicie obszaru w pionie|Flip Canvas Vertical
Przezroczyste piksele|Transparent Pixels
Kolor piksela w lewym górnym rogu|Top Left Pixel Color
Kolor piksela w prawym dolnym rogu|Bottom Right Pixel Color
Góra|Top
Dół|Bottom
Lewo|Left
Prawo|Right
Na podstawie|Based On
Nie ma czego przyciąć – obraz jest jednolity|Nothing to trim – the image is uniform
Brak krawędzi do przycięcia|No edges to trim
Przycięcie|Trim
Nic nie wystaje poza kadr|Nothing extends beyond the canvas
Odsłonięcie wszystkiego|Reveal All
kopia|copy
Nowa warstwa|New Layer
Użyj poprzedniej warstwy do utworzenia maski przycinającej|Use Previous Layer to Create Clipping Mask
Kolor kryjący|Solid Color
Wypełnienie gradientem|Gradient Fill
Wypełnienie wzorkiem|Pattern Fill
Powielenie warstwy|Duplicate Layer
Wybierz warstwę z pikselami|Choose a layer with pixels
Dokument musi mieć co najmniej jedną warstwę|The document must have at least one layer
Usunięcie warstwy|Delete Layer
Nowa grupa|New Group
Grupowanie warstw|Group Layers
Zaznacz grupę|Select a group
Rozgrupowanie|Ungroup
Na wierzch|Bring to Front
Do przodu|Bring Forward
Do tyłu|Send Backward
Na spód|Send to Back
Odwrócenie kolejności|Reverse Order
Zmiana kolejności warstw|Layer Order
Pod warstwą nie ma niczego, do czego można ją przyciąć|There is nothing below the layer to clip it to
Utworzenie maski przycinającej|Create Clipping Mask
Zwolnienie maski przycinającej|Release Clipping Mask
Zmiana nazwy|Rename
Zaznacz co najmniej dwie warstwy (Ctrl+klik)|Select at least two layers (Ctrl+click)
Połączenie warstw|Link Layers
Rozłączenie warstw|Unlink Layers
Warstwa ma już maskę|The layer already has a mask
Dodanie maski warstwy|Add Layer Mask
Usunięcie maski|Delete Mask
Najpierw zrasteryzuj warstwę|Rasterize the layer first
Zastosowanie maski|Apply Mask
Odwrócenie maski|Invert Mask
Rasteryzacja|Rasterize
Konwersja na obiekt inteligentny|Convert to Smart Object
Warstwa jest pusta|The layer is empty
Warstwy są puste|The layers are empty
Zaznacz obiekt inteligentny|Select a smart object
zawartość|contents
Dokument z obiektem inteligentnym nie jest już otwarty|The document with the smart object is no longer open
Aktualizacja obiektu inteligentnego|Update Smart Object
Scalenie grupy|Merge Group
Scalenie warstw|Merge Layers
Brak warstwy poniżej|No layer below
Obie scalane warstwy muszą być widoczne|Both merged layers must be visible
Nie można scalić z grupą ani warstwą dopasowania|Cannot merge with a group or an adjustment layer
Scalenie w dół|Merge Down
Scalenie widocznych|Merge Visible
Stempel widocznych|Stamp Visible
Odrzucić ukryte warstwy?|Discard hidden layers?
Spłaszczenie obrazu|Flatten Image
Wyrównanie warstw|Align Layers
Rozłożenie wymaga co najmniej trzech warstw|Distributing requires at least three layers
Rozłożenie warstw|Distribute Layers
Usunięcie|Delete
Kolor wypełnienia|Fill Color
Wypełnienie|Fill
Kolor pierwszego planu|Foreground Color
Kolor tła|Background Color
Uwzględnienie zawartości|Content-Aware
Wzorek|Pattern
Szary 50%|50% Gray
Zawartość|Contents
Zachowaj przezroczystość|Preserve Transparency
Najpierw zaznacz obszar do wypełnienia|Select an area to fill first
Wypełnianie z uwzględnieniem zawartości|Content-aware filling
Wewnątrz|Inside
Środek|Center
Na zewnątrz|Outside
Warstwa nie ma stylu|The layer has no style
Skopiowano styl warstwy|Layer style copied
Najpierw skopiuj styl warstwy|Copy a layer style first
Wklejenie stylu|Paste Style
Wyczyszczenie stylu|Clear Style
Odbicie w poziomie|Flip Horizontal
Odbicie w pionie|Flip Vertical
Eksportuj warstwę jako PNG|Export Layer as PNG
Wyeksportowano warstwę|Layer exported
Próbkowane kolory|Sampled Colors
Odcienie skóry|Skin Tones
Kliknij obraz lub podgląd, aby pobrać kolor. Shift = dodaj, Alt = odejmij.|Click the image or preview to sample a color. Shift = add, Alt = subtract.
Nie udało się wyodrębnić obiektu – użyj Szybkiego zaznaczania|Could not isolate the object – use Quick Selection
Zaznaczenie obiektu|Object Selection
Powiększ zaznaczenie|Grow Selection
Zaznacz podobne|Select Similar
Na białym|On White
Na czarnym|On Black
Nowa warstwa z maską|New Layer with Layer Mask
Wykrywanie krawędzi|Edge Detection
Dopasowania globalne|Global Refinements
Gładkość|Smooth
Przesuń krawędź|Shift Edge
Wynik do|Output To
Brak zaznaczenia do zapisania|No selection to save
Zapisanie zaznaczenia|Save Selection
Alfa|Alpha
Nazwa kanału|Channel Name
Dokument nie ma zapisanych zaznaczeń|The document has no saved selections
Nowe zaznaczenie|New Selection
Dodaj do zaznaczenia|Add to Selection
Odejmij od zaznaczenia|Subtract from Selection
Część wspólna|Intersect
Operacja|Operation
Tryb mieszania|Blend Mode
Głębia|Depth
W górę|Up
W dół|Down
Zmiękczanie|Soften
Podświetlenie|Highlight
Krycie podświetlenia|Highlight Opacity
Krycie cienia|Shadow Opacity
Dławienie|Choke
Źródło|Source
Krawędź|Edge
Styl|Style
Liniowy|Linear
Radialny|Radial
Kątowy|Angle
Odbity|Reflected
Rombowy|Diamond
Rozrzut|Spread
Opcje mieszania|Blending Options
Krycie wypełnienia|Fill Opacity
Krycie wypełnienia nie wpływa na efekty (obrys, cień, blask).|Fill opacity does not affect effects (stroke, shadow, glow).
Bieżący – kliknij, aby przywrócić|Current – click to restore
bieżący|current
nowy|new
Dodano do próbek|Added to swatches
Dodaj do próbek|Add to Swatches
Kliknij obraz, aby pobrać kolor|Click the image to sample a color
Bez koloru|No Color
Pomarańczowy|Orange
Fioletowy|Violet
Warstwy pikselowe|Pixel Layers
Warstwy dopasowania i wypełnienia|Adjustment and Fill Layers
Warstwy tekstowe|Type Layers
Kształty|Shapes
Grupy|Groups
Szukaj|Search
Filtruj|Filter
Zmiana krycia|Opacity Change
Zablokuj przezroczyste piksele (/)|Lock Transparent Pixels (/)
Zablokuj piksele obrazu|Lock Image Pixels
Zablokuj położenie|Lock Position
Odblokowanie|Unlock
Zablokowanie|Lock
Usuń warstwę|Delete Layer
Nowa warstwa (Ctrl+Shift+N; Alt = okno opcji)|New Layer (Ctrl+Shift+N; Alt = options dialog)
Zablokuj|Lock
Połącz warstwy|Link Layers
Dodaj styl warstwy|Add a Layer Style
Dodaj maskę warstwy (Alt = ukrywającą)|Add Layer Mask (Alt = hide all)
Nowa warstwa wypełnienia lub dopasowania|New Fill or Adjustment Layer
Próbnik kolorów (kolor kryjący)|Color Picker (Solid Color)
Zmień nazwę|Rename
Rasteryzuj warstwę|Rasterize Layer
Rasteryzuj styl warstwy|Rasterize Layer Style
Zaznacz piksele|Select Pixels
Rozłącz warstwy|Unlink Layers
Kolor warstwy|Layer Color
Wyłącz maskę warstwy|Disable Layer Mask
Włącz maskę warstwy|Enable Layer Mask
Usuń maskę warstwy|Delete Layer Mask
Zastosuj maskę warstwy|Apply Layer Mask
Odwróć maskę|Invert Mask
Dodaj maskę do zaznaczenia|Add Mask to Selection
Odejmij maskę od zaznaczenia|Subtract Mask from Selection
Przecięcie maski z zaznaczeniem|Intersect Mask with Selection
Wczytaj maskę jako zaznaczenie|Load Mask as Selection
Dwuklik: edytuj zawartość. Ctrl+klik: zaznacz piksele|Double-click: edit contents. Ctrl+click: select pixels
Maska: klik = edytuj, Shift = wyłącz, Alt = pokaż, Ctrl = wczytaj zaznaczenie|Mask: click = edit, Shift = disable, Alt = show, Ctrl = load selection
Widoczność (Alt = tylko ta warstwa)|Visibility (Alt = this layer only)
Ukrycie warstwy|Hide Layer
Pokazanie warstwy|Show Layer
Widoczność warstw|Layer Visibility
Połączenie maski z warstwą|Link Mask to Layer
Style warstwy|Layer Style
Widoczność efektów|Effects Visibility
Widoczność efektu|Effect Visibility
Brak właściwości|No Properties
Właściwości maski|Mask Properties
Uściślij|Refine
Zastosuj|Apply
To dopasowanie nie ma ustawień.|This adjustment has no settings.
Zmiana dopasowania|Modify Adjustment
Przytnij do warstwy (Ctrl+Alt+G)|Clip to Layer (Ctrl+Alt+G)
Przywróć domyślne|Reset to Defaults
Wyzerowanie dopasowania|Reset Adjustment
Zmiana wypełnienia|Modify Fill
Warstwa tekstowa|Type Layer
Kształt|Shape
Obiekt inteligentny|Smart Object
Warstwa pikselowa|Pixel Layer
Skalowanie|Scaling
Swobodne (Ctrl+T)|Free Transform (Ctrl+T)
Kolor obrysu|Stroke Color
Linia|Line
Ciągła|Solid
Kreskowana|Dashed
Kropkowana|Dotted
Narożniki obrysu|Stroke Corners
Ostre|Miter
Zaokrąglone|Round
Ścięte|Bevel
Promień rogów|Corner Radius
Właściwości kształtu|Shape Properties
Wygląd|Appearance
Znak|Character
Wyrównaj i rozłóż|Align and Distribute
Rozłóż poziomo|Distribute Horizontally
Rozłóż pionowo|Distribute Vertically
Szybkie operacje|Quick Actions
Usuń tło|Remove Background
Zaznacz obiekt|Select Subject
Dokument|Document
Wybierz warstwę pikselową|Choose a pixel layer
Usunięcie tła|Remove Background
Zamiana zawartości|Replace Contents
Interlinia|Leading
Interlinia (0 = automatyczna)|Leading (0 = automatic)
Światło|Tracking
Światło międzyliterowe|Tracking
Linia bazowa|Baseline
Przesunięcie linii bazowej|Baseline Shift
Skala ↔|Scale ↔
Skala w poziomie|Horizontal Scale
Skala ↕|Scale ↕
Skala w pionie|Vertical Scale
Pogrubienie|Bold
Kursywa|Italic
Wersaliki|All Caps
Kapitaliki|Small Caps
Podkreślenie|Underline
Przekreślenie|Strikethrough
Do lewej|Align Left
Wyśrodkuj|Center
Do prawej|Align Right
Wyjustuj (tekst akapitowy)|Justify (paragraph text)
Justowanie działa w ramce tekstowej – przeciągnij narzędziem Tekst|Justification works in a text box – drag with the Type tool
Akapit|Paragraph
Wcięcie|Indent
Odstęp przed|Space Before
Odstęp po|Space After
Próbki|Swatches
Dodaj kolor pierwszego planu|Add Foreground Color
Gradienty|Gradients
Zmiana gradientu|Modify Gradient
Wzorki|Patterns
Właściwości|Properties
Dodaj dopasowanie|Add an Adjustment
Kanały|Channels
Klik = pokaż, Ctrl+klik = wczytaj zaznaczenie|Click = show, Ctrl+click = load selection
Maska|Mask
Wczytaj kanał jako zaznaczenie|Load Channel as Selection
Zapisz zaznaczenie jako kanał|Save Selection as Channel
Usuń kanał alfa|Delete Alpha Channel
Zaznacz kanał alfa|Select an alpha channel
Usunięcie kanału|Delete Channel
Ścieżki|Paths
Zaznaczenie ze ścieżki|Selection from Path
Wybór ścieżki|Path Selection
Nazwa ścieżki|Path Name
Zmiana nazwy ścieżki|Rename Path
Usuń ścieżkę|Delete Path
Usunięcie ścieżki|Delete Path
Dwuklik zapisuje ścieżkę|Double-click saves the path
Ścieżka robocza|Work Path
ścieżka kształtu|shape path
Wypełnij ścieżkę kolorem pierwszego planu|Fill Path with Foreground Color
Obrysuj ścieżkę pędzlem|Stroke Path with Brush
Wczytaj ścieżkę jako zaznaczenie (Ctrl+Enter)|Load Path as Selection (Ctrl+Enter)
Utwórz ścieżkę z zaznaczenia|Make Path from Selection
Zapisz ścieżkę|Save Path
Usuń bieżącą ścieżkę|Delete Current Path
Historia|History
Ustawienia pędzla|Brush Settings
Kształt końcówki|Tip Shape
Końcówka|Tip
Odstępy|Spacing
Okrągłość|Roundness
Dynamika kształtu|Shape Dynamics
Wahania rozmiaru|Size Jitter
Wahania kąta|Angle Jitter
Rozmiar zależny od nacisku pióra|Pen pressure controls size
Rozpraszanie|Scattering
Dynamika koloru i krycia|Color and Opacity Dynamics
Wahania barwy|Hue Jitter
Wahania krycia|Opacity Jitter
Krycie zależne od nacisku pióra|Pen pressure controls opacity
Domyślne|Defaults
Zablokuj wszystko|Lock All
Przesunięcie\u200b|Move
S\u200b|W
W\u200b|H
Gradient\u200b|Gradient Tool
Sieć Web|Web
Film i wideo|Film & Video
(pusto)|(empty)
1 : 1 (kwadrat)|1 : 1 (Square)
szer.|width
wys.|height
Ctrl+klik: zaznacz piksele warstwy|Ctrl+click: select layer pixels
Alt + prawy przycisk|Alt + right button
Strzałki|Arrows
cale|inches
Wyrównaj\u200b|Align
Odwróć\u200b|Reverse
Powiększ\u200b|Zoom In
Kadrowanie\u200b|Crop
Pędzle|Brushes
Nawigator|Navigator
Histogram|Histogram
Średnia|Mean
Odch. std.|Std. Dev.
Informacje|Info
Brak ścieżki roboczej|No work path
Zapisanie ścieżki|Save Path
Ścieżka|Path
Nazwa wzorka|Pattern Name
Ustaw jako źródło Pędzla historii|Set as History Brush source
Nazwa migawki|Snapshot Name
Utwórz nowy dokument z bieżącego stanu|Create New Document from Current State
Utwórz nową migawkę|Create New Snapshot
Usuń bieżący stan|Delete Current State
Menu panelu|Panel Menu
Zamknij grupę kart|Close Tab Group
Rozwiń|Expand
Zwiń|Collapse
To nie jest plik PSD|This is not a PSD file
Format PSB (duże dokumenty) nie jest obsługiwany|The PSB format (large documents) is not supported
Nieobsługiwany tryb pliku PSD (obsługiwane: RGB, CMYK, skala szarości, 8 i 16 bitów)|Unsupported PSD mode (supported: RGB, CMYK, grayscale, 8 and 16 bits)
część warstw dopasowania|some adjustment layers
edycja tekstu (tekst jest pikselami)|text editing (text is pixels)
style warstw|layer styles
wypełnienia gradientem/wzorkiem|gradient/pattern fills
Przeciągnij, aby zmienić|Drag to change
Suwak|Slider
Dodaj do zaznaczenia (Shift)|Add to Selection (Shift)
Odejmij od zaznaczenia (Alt)|Subtract from Selection (Alt)
Przecięcie z zaznaczeniem (Shift+Alt)|Intersect with Selection (Shift+Alt)
Bieżąca warstwa|Current Layer
Bieżąca i poniżej|Current & Below
Wybór pędzla (prawy przycisk na obrazie)|Brush Picker (right-click the image)
Ustawienia pędzla (F5)|Brush Settings (F5)
Przepływ|Flow
Wygładzanie|Smoothing
Przesunięcie zaznaczenia|Move Selection
Przeciągnij, aby zaznaczyć. Shift = dodaj / kwadrat, Alt = odejmij / od środka, Spacja = przesuń zaznaczenie w trakcie|Drag to select. Shift = add / square, Alt = subtract / from center, Space = move the selection while drawing
Stałe proporcje|Fixed Ratio
Stały rozmiar|Fixed Size
Szer.|W
Wys.|H
Kliknij, aby zaznaczyć kolumnę o szerokości 1 piksela|Click to select a column 1 pixel wide
Kliknij, aby zaznaczyć wiersz o szerokości 1 piksela|Click to select a row 1 pixel high
Rysuj obrys. Shift = dodaj, Alt = odejmij|Draw an outline. Shift = add, Alt = subtract
Klikaj kolejne punkty. Dwuklik / Enter zamyka, Backspace usuwa punkt, Esc anuluje|Click successive points. Double-click / Enter closes, Backspace removes a point, Esc cancels
Szybkie zaznaczanie|Quick Selection Tool
Maluj po obiekcie – zaznaczenie samo dochodzi do krawędzi. Alt = odejmij|Paint over the object – the selection snaps to its edges. Alt = subtract
Nowe|New
Dodaj|Add
Próbkuj wszystkie warstwy|Sample All Layers
Zaznaczanie obiektów|Object Selection Tool
Obrysuj prostokątem obiekt – zostanie wyodrębniony z tła|Draw a rectangle around an object – it will be separated from the background
Zaznacz obiekt (cały obraz)|Select Subject (whole image)
Wyrównaj lewe krawędzie|Align Left Edges
Wyrównaj środki w poziomie|Align Horizontal Centers
Wyrównaj prawe krawędzie|Align Right Edges
Wyrównaj górne krawędzie|Align Top Edges
Wyrównaj środki w pionie|Align Vertical Centers
Wyrównaj dolne krawędzie|Align Bottom Edges
Usunięcie linii pomocniczej|Delete Guide
Linia pomocnicza|Guide
Proporcje|Ratio
Oryginalne proporcje|Original Ratio
Przeciągnij uchwyty lub narysuj kadr. Poza kadrem = obrót. Enter zatwierdza, Esc anuluje|Drag the handles or draw a crop. Outside the crop = rotate. Enter commits, Esc cancels
Zamień|Swap
Wyczyść|Clear
Wyprostuj|Straighten
Narysuj linię, która ma być pozioma lub pionowa|Draw a line that should be horizontal or vertical
Narysuj linię horyzontu|Draw the horizon line
Reguła trójpodziału|Rule of Thirds
Przekątna|Diagonal
Złoty podział|Golden Ratio
Brak|None
Usuń przycięte piksele|Delete Cropped Pixels
Kadrowanie w perspektywie|Perspective Crop Tool
Kliknij cztery rogi obiektu (np. kartki, budynku). Potem Enter|Click the four corners of an object (e.g. a page or a building). Then press Enter
Zaznacz 4 rogi, przeciągnij by poprawić|Mark 4 corners, drag to adjust
Wskaż cztery rogi|Mark four corners
Kroplomierz|Eyedropper Tool
Kliknij, aby pobrać kolor pierwszego planu. Alt = kolor tła|Click to sample the foreground color. Alt = background color
Próbka|Sample
Punkt|Point
Średnia 3 × 3|3 by 3 Average
Średnia 5 × 5|5 by 5 Average
Średnia 11 × 11|11 by 11 Average
Średnia 31 × 31|31 by 31 Average
Średnia 51 × 51|51 by 51 Average
Miarka|Ruler Tool
Przeciągnij, aby zmierzyć odległość i kąt. Shift = co 45°|Drag to measure distance and angle. Shift = 45° steps
Wyprostuj obraz|Straighten Image
Najpierw narysuj linię|Draw a line first
Różdżka|Magic Wand Tool
Kliknij kolor, aby zaznaczyć podobny obszar. Shift = dodaj, Alt = odejmij|Click a color to select a similar area. Shift = add, Alt = subtract
Przyległe|Contiguous
Wiadro z farbą|Paint Bucket Tool
Kliknij, aby wypełnić podobny obszar. Alt = kroplomierz|Click to fill a similar area. Alt = eyedropper
Magiczna gumka|Magic Eraser Tool
Kliknij kolor, aby usunąć go z warstwy|Click a color to remove it from the layer
Przeciągnij od początku do końca przejścia. Shift = kąt co 45°, Alt = kroplomierz|Drag from the start to the end of the blend. Shift = 45° angles, Alt = eyedropper
Wybierz gradient|Choose a gradient
Gradient liniowy|Linear Gradient
Gradient radialny|Radial Gradient
Gradient kątowy|Angle Gradient
Gradient odbity|Reflected Gradient
Gradient rombowy|Diamond Gradient
Łatka|Patch Tool
Obrysuj skazę, a potem przeciągnij zaznaczenie na czysty fragment|Outline the blemish, then drag the selection onto a clean area
Naprawia zaznaczenie pikselami spod miejsca przeciągnięcia|Repairs the selection with pixels from where you drag it
Cel|Destination
Kopiuje zaznaczenie w nowe miejsce|Copies the selection to a new place
Łatanie|Patching
Czerwone oczy|Red Eye Tool
Kliknij czerwoną źrenicę|Click a red pupil
Rozmiar źrenicy|Pupil Size
Przyciemnienie|Darken Amount
Nie znaleziono czerwonej źrenicy w tym miejscu|No red pupil found here
Pióro|Pen Tool
Klik = punkt narożny, przeciągnięcie = krzywa. Klik w pierwszy punkt zamyka ścieżkę. Esc kończy, Alt = konwersja punktu, Ctrl = zaznaczanie bezpośrednie|Click = corner point, drag = curve. Click the first point to close the path. Esc finishes, Alt = convert point, Ctrl = direct selection
Automatyczne dodawanie/usuwanie|Auto Add/Delete
Zamknięcie ścieżki|Close Path
Usunięcie punktu kontrolnego|Delete Anchor Point
Dodanie punktu kontrolnego|Add Anchor Point
Nowy punkt kontrolny|New Anchor Point
Ukrycie ścieżki|Hide Path
Pióro dowolne|Freeform Pen Tool
Rysuj odręcznie – powstanie ścieżka|Draw freehand to create a path
Dodaj punkt kontrolny|Add Anchor Point Tool
Kliknij odcinek ścieżki|Click a path segment
Usuń punkt kontrolny|Delete Anchor Point Tool
Kliknij punkt ścieżki|Click a path point
Konwertuj punkt|Convert Point Tool
Klik = punkt narożny, przeciągnięcie = gładki. Przeciągnięcie uchwytu rozdziela uchwyty|Click = corner point, drag = smooth. Dragging a handle splits the handles
Konwersja punktu|Convert Point
Zaznaczanie bezpośrednie|Direct Selection Tool
Przeciągaj punkty i uchwyty. Shift = zaznacz więcej, Delete = usuń|Drag points and handles. Shift = select more, Delete = remove
Edycja ścieżki|Edit Path
Usunięcie punktów|Delete Points
Przesunięcie punktów|Move Points
Zaznaczanie ścieżek|Path Selection Tool
Klikaj i przeciągaj całe ścieżki. Alt = kopiuj, Delete = usuń|Click and drag whole paths. Alt = copy, Delete = remove
Utwórz zaznaczenie ze ścieżki (Ctrl+Enter)|Make Selection from Path (Ctrl+Enter)
Maska ze ścieżki|Mask from Path
Brak ścieżki|No path
Brak zaznaczenia|No selection
Ścieżka z zaznaczenia|Path from Selection
Wypełnienie ścieżki|Fill Path
Obrysowanie ścieżki|Stroke Path
Przeciągnij, aby narysować. Shift = proporcje, Alt = od środka. Klik = podaj wymiary|Drag to draw. Shift = proportions, Alt = from center. Click = enter dimensions
Grubość|Weight
Boki|Sides
Promień gwiazdy|Star Radius
Strzałka|Arrow
Promień narożników|Corner Radius
Rodzina fontów|Font Family
Szukaj fontu|Search fonts
Zmiana tekstu|Edit Text
Tekst poziomy|Horizontal Type Tool
Klik = tekst punktowy, przeciągnięcie = akapit w ramce. Ctrl+Enter zatwierdza, Esc anuluje, Ctrl+przeciągnij przesuwa|Click = point text, drag = paragraph in a box. Ctrl+Enter commits, Esc cancels, Ctrl+drag moves
Styl fontu|Font Style
Kolor tekstu|Text Color
Panel Znak i Akapit|Character and Paragraph Panels
Maska tekstowa|Type Mask
Usunięcie tekstu|Delete Text
Nowa warstwa tekstowa|New Type Layer
Edycja tekstu|Edit Text
Maska tekstu poziomego|Horizontal Type Mask Tool
Rączka|Hand Tool
Przeciągnij, aby przesunąć widok (też: Spacja + przeciąganie). Dwuklik na narzędziu = dopasuj|Drag to pan the view (also: Space + drag). Double-click the tool = fit
Obrót widoku|Rotate View Tool
Obraca tylko widok, nie obraz. Shift = co 15°, Esc = wyprostuj|Rotates the view only, not the image. Shift = 15° steps, Esc = straighten
Kąt obrotu|Rotation Angle
Wyzeruj widok|Reset View
Lupka|Zoom Tool
Klik = powiększ, Alt+klik = pomniejsz, przeciąganie w bok = płynne powiększanie|Click = zoom in, Alt+click = zoom out, drag sideways = scrubby zoom
Przeciągnij warstwę (przy zaznaczeniu przesuwa się tylko jego kontur). Alt = kopia, Shift = w linii prostej, Ctrl = odwraca auto-zaznaczanie|Drag a layer (with a selection, only its outline moves). Alt = copy, Shift = straight line, Ctrl = toggles auto-select
Auto-zaznaczanie|Auto-Select
Pokaż kontrolki przekształcania|Show Transform Controls
Wyrównane|Aligned
Zaznaczanie prostokątne|Rectangular Marquee Tool
Zaznaczanie eliptyczne|Elliptical Marquee Tool
Pojedynczy wiersz|Single Row Marquee Tool
Pojedyncza kolumna|Single Column Marquee Tool
Lasso|Lasso Tool
Lasso wielokątne|Polygonal Lasso Tool
Lasso magnetyczne|Magnetic Lasso Tool
Zamaluj skazę – zniknie po puszczeniu przycisku|Paint over a blemish – it disappears when you release the button
Alt+klik wskazuje źródło, potem maluj|Alt+click sets the source, then paint
Maluj. [ ] rozmiar, Shift+[ ] twardość, Shift+klik = linia, Alt = kroplomierz, Alt+prawy przycisk i przeciąganie = rozmiar/twardość|Paint. [ ] size, Shift+[ ] hardness, Shift+click = line, Alt = eyedropper, Alt+right-drag = size/hardness
Rysuj twardą krawędzią bez wygładzania|Draw with a hard edge, no anti-aliasing
Zamalowuje kolor pod środkiem pędzla kolorem pierwszego planu|Paints the foreground color over the color under the brush center
Pobieranie|Sampling
Ciągłe|Continuous
Raz|Once
Maluje wybranym wzorkiem|Paints with the chosen pattern
Przywraca stan ze źródła wybranego w panelu Historia|Restores the state chosen as the source in the History panel
Wymazuje piksele warstwy; na masce maluje kolorem tła|Erases layer pixels; on a mask it paints with the background color
Usuwa kolor spod środka pędzla, zachowując obiekt|Removes the color under the brush center while keeping the object
Próbka tła|Background Swatch
Chroń kolor pierwszego planu|Protect Foreground Color
Zmiękcza krawędzie i szczegóły|Softens edges and details
Wyostrza szczegóły|Sharpens details
Rozmazuje kolory jak palcem|Smears colors like a finger
Malowanie palcem|Finger Painting
Alt przełącza rozjaśnianie/ściemnianie|Alt switches between dodge and burn
Zmienia nasycenie kolorów|Changes color saturation
Odsyć|Desaturate
Nasyć|Saturate
Prostokąt|Rectangle Tool
Zaokrąglony prostokąt|Rounded Rectangle Tool
Elipsa|Ellipse Tool
Wielokąt|Polygon Tool
Kształt własny|Custom Shape Tool
Wyzeruj narzędzie|Reset Tool
Wyzeruj wszystkie narzędzia|Reset All Tools
Blokada przezroczystości|Lock Transparency
Utwórz zaznaczenie|Make Selection
Wypełnij ścieżkę|Fill Path
Obrysuj ścieżkę|Stroke Path
Zdefiniuj jako kształt|Define Custom Shape
Przekształć ścieżkę|Transform Path
Zaznacz odwrotność|Select Inverse
Usuń i wypełnij|Delete and Fill
Szybki edytor obrazów z warstwami|Fast image editor with layers
Wróć do dokumentu|Back to document
Otwórz plik|Open file
…lub przeciągnij tu zdjęcia (PNG, JPG, WEBP, GIF, BMP, TIFF, SVG, ICO, AVIF), plik|…or drop images here (PNG, JPG, WEBP, GIF, BMP, TIFF, SVG, ICO, AVIF), a
albo projekt|file or a project:
Ostatnio otwierane|Recent files
Tu pojawią się pliki, które otworzysz lub zapiszesz.|Files you open or save will appear here.
Pejzaż 10 × 15 cm|Landscape 10 × 15 cm
Portret 13 × 18 cm|Portrait 13 × 18 cm
Wizytówka 85 × 55 mm|Business card 85 × 55 mm
Pełny ekran 1920 × 1080|Full screen 1920 × 1080
Baner 1200 × 628|Banner 1200 × 628
Ikona 512|Icon 512
Kwadrat 1080|Square 1080
Post pionowy 1080 × 1350|Portrait post 1080 × 1350
Relacja 1080 × 1920|Story 1080 × 1920
Miniatura YouTube|YouTube thumbnail
Ostatnio użyty|Last used
Schowek|Clipboard
Domyślny rozmiar|Default size
Przezroczysty|Transparent
Rozdzielczość (ppi)|Resolution (ppi)
Zawartość tła|Background Contents
Utwórz|Create
Dokument jest za duży|The document is too large
Ostatnie|Recent
Zdjęcie|Photo
Druk|Print
Internet|Web
Film|Film & Video
Media społecznościowe|Social media
Obszar roboczy|Workspace
Kółko myszy|Mouse wheel
Przewija obraz|Scrolls the image
Powiększa obraz|Zooms the image
Ctrl + kółko powiększa, Shift + kółko przesuwa w bok.|Ctrl + wheel zooms, Shift + wheel moves sideways.
Rozmiar szachownicy|Checkerboard size
Odstęp linii siatki|Grid spacing
Widoczna przy powiększeniu od 800%.|Visible at 800% zoom and above.
Wydajność i pliki|Performance and files
Stany historii|History states
Kopia zapasowa co|Backup every
Wyłączona|Off
Pozwala odzyskać niezapisane dokumenty po awarii.|Lets you recover unsaved documents after a crash.
Domyślna jakość JPG/WEBP|Default JPG/WEBP quality
Narzędzia i panele|Tools and panels
Przywrócić domyślne ustawienia narzędzi i układ paneli?|Restore the default tool settings and panel layout?
Przywrócono ustawienia domyślne|Defaults restored
Przywraca domyślne opcje narzędzi i układ paneli.|Restores the default tool options and panel layout.
O programie|About
Edytor obrazów dla Windows z układem i skrótami znanymi z Photoshopa: warstwy, maski, grupy, warstwy dopasowania, style, obiekty inteligentne, tekst, kształty, ścieżki, Camera Raw i filtry. Projekty .icut zachowują wszystko; program otwiera i zapisuje też pliki PSD.|An image editor for Windows with the layout and shortcuts known from Photoshop: layers, masks, groups, adjustment layers, styles, smart objects, text, shapes, paths, Camera Raw and filters. .icut projects keep everything; the program also opens and saves PSD files.
Zbudowano w oparciu o Electron. Niezależny projekt, niezwiązany z firmą Adobe.|Built with Electron. An independent project, not affiliated with Adobe.
Narzędzia (Shift + litera przełącza w grupie)|Tools (Shift + letter cycles within a group)
Szukaj polecenia lub skrótu|Search for a command or shortcut
Malowanie i widok|Painting and view
Przełącz kolory|Switch Colors
Kolory domyślne|Default Colors
Ukryj / pokaż panele|Hide / show panels
Ukryj / pokaż panele po prawej|Hide / show the right-hand panels
Twardość pędzla|Brush Hardness
Rozmiar i twardość myszą|Size and hardness with the mouse
Krycie narzędzia lub warstwy|Tool or layer opacity
Przepływ / wypełnienie|Flow / fill
Następny / poprzedni tryb mieszania|Next / previous blend mode
Zablokuj przezroczystość|Lock Transparency
Tymczasowa rączka|Temporary Hand tool
Spacja|Space
Tymczasowe Przesunięcie|Temporary Move tool
Powiększanie kółkiem|Zoom with the wheel
Ctrl + kółko|Ctrl + wheel
Przesuwanie w górę i w dół / w bok|Move up and down / sideways
Kółko / Shift + kółko|Wheel / Shift + wheel
Przesuń o 1 / 10 px|Move by 1 / 10 px
Strzałki / Shift|Arrows / Shift
Warstwa wyżej / niżej|Layer above / below
Ścieżka jako zaznaczenie|Path as Selection
Następny dokument|Next Document
Próbnik kolorów (kolor pierwszego planu)|Color Picker (Foreground Color)
Próbnik kolorów (kolor tła)|Color Picker (Background Color)
Próbnik kolorów|Color Picker
Nie udało się zakodować obrazu|Could not encode the image
Przetwarzanie|Processing
Potwierdź|Confirm
Niezapisane zmiany|Unsaved Changes
Nie zapisuj|Don't Save
Podwójne kliknięcie suwaka przywraca wartość domyślną|Double-click the slider to restore the default value
Serce|Heart
Dymek|Speech Bubble
Znacznik|Check Mark
Błyskawica|Lightning
Pierścień|Ring
Krzyż|Cross
Kropla|Drop
Przekształcanie swobodne|Free Transform
Przeciągaj uchwyty. Shift = bez proporcji, Alt = od środka, Ctrl = zniekształcenie, poza ramką = obrót. Enter zatwierdza, Esc anuluje|Drag the handles. Shift = no constraint, Alt = from center, Ctrl = distort, outside the box = rotate. Enter commits, Esc cancels
Nie można przekształcić: warstwa jest pusta|Cannot transform: the layer is empty
Przekształcenie zaznaczenia|Transform Selection
Przekształcenie swobodne|Free Transform
Obróć o 90° w prawo|Rotate 90° Right
Obróć o 90° w lewo|Rotate 90° Left
Anuluj (Esc)|Cancel (Esc)
Zatwierdź (Enter)|Commit (Enter)
Zatwierdź (Ctrl+Enter)|Commit (Ctrl+Enter)
Zatwierdź|Commit
Domyślne kolory pierwszego planu i tła (D)|Default Foreground and Background Colors (D)
Przełącz kolory pierwszego planu i tła (X)|Switch Foreground and Background Colors (X)
Ustaw kolor tła|Set Background Color
Ustaw kolor pierwszego planu|Set Foreground Color
Zmień tryb ekranu (F)|Change Screen Mode (F)
Upuść, aby otworzyć|Drop to open
Upuść na otwarty dokument z Shift lub na panel warstw, aby umieścić jako warstwę|Drop on an open document with Shift, or on the Layers panel, to place as a layer
`;
const LANG = (() => {
  const MAP = new Map(EN.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)]; }));
  // napisy z wartościami w środku; $1… to dalsze części, tłumaczone osobno
  const q = '„(.*)”', RULES = [
    [/^Wejście: (.*?) {2}Wyjście: (.*)$/, 'Input: $1  Output: $2'], [/^To warstwa (.+) – trzeba ją zrasteryzować\.?$/, 'This is a $1 layer – it must be rasterized.'],
    [/^Obrót (-?[\d.,]+°)$/, 'Rotate $1'], [/^Zazn\.: (.*)$/, 'Sel.: $1'], [/^(.*) – kliknij, aby przywrócić ustawienia narzędzia$/, '$1 – click to reset the tool'],
    [new RegExp(`^Położenie warstwy ${q} jest zablokowane$`), 'The position of layer “$1” is locked'], [new RegExp(`^Powielenie warstwy z ${q}$`), 'Duplicate Layer from “$1”'], [new RegExp(`^Dodano wzorek ${q}$`), 'Pattern “$1” added'],
    [new RegExp(`^Dokument ${q} ma niezapisane zmiany\\. .*$`), 'Document “$1” has unsaved changes. Save the project before closing?'], [new RegExp(`^Zapisz \\(Ctrl\\+S\\), aby zaktualizować obiekt w dokumencie ${q}$`), 'Save (Ctrl+S) to update the object in document “$1”'],
    [new RegExp(`^Program nie został poprzednio zamknięty prawidłowo\\. Odzyskać dokument ${q}\\?$`), 'The program was not closed properly last time. Recover document “$1”?'], [/^Program nie został .* Odzyskać dokumenty \((\d+)\)\?$/, 'The program was not closed properly last time. Recover $1 documents?'],
    [/^W PSD uproszczono: (.*?)(\. Pełną wersję zapisz jako \.icut\.)?$/, 'Simplified in the PSD: $1. Save the full version as .icut.'], [/^Plik PSD wczytany\. Uproszczono: (.*)$/, 'PSD file loaded. Simplified: $1'],
    [/^(.*)zrasteryzowane warstwy (\(\d+\))(.*)$/, '$1rasterized layers $2$3'], [/^(.*)pominięte warstwy dopasowania (\(\d+\))(.*)$/, '$1skipped adjustment layers $2$3'],
    [/^Zapisuje warstwy, grupy, maski, tryby mieszania i krycie\. Tekst, kształty i style zostaną zrasteryzowane\.(.*)$/, 'Saves layers, groups, masks, blend modes and opacity. Text, shapes and styles will be rasterized.$1'], [/^Warstwy dopasowania \((\d+)\) zostaną pominięte – pełna wersja zostaje w projekcie \.icut\.$/, 'Adjustment layers ($1) will be skipped – the full version stays in the .icut project.'],
    [/^Wymiary: (.*) · rozmiar w pamięci: (.*)$/, 'Dimensions: $1 · size in memory: $2'], [/^Wymiary wyjściowe: (.*)$/, 'Output dimensions: $1'], [/^(.*) \(Ctrl = tło, prawy = usuń\)$/, '$1 (Ctrl = background, right-click = delete)'], [/^(.*) \(Ctrl = tło\)$/, '$1 (Ctrl = background)'],
    [/^(.*) \(dwuklik: nowa warstwa wypełnienia\)$/, '$1 (double-click: new fill layer)'], [/^Wyeksportowano warstwy: (.*)$/, 'Layers exported: $1'], [/^X: (.*) {2}S: (.*) {2}W: (.*) {2}K: (.*) {2}D1: (.*)$/, 'X: $1  W: $2  H: $3  A: $4  L1: $5'],
    [/^Mediana: (.*)$/, 'Median: $1'], [/^Wczytywanie (.+)…$/, 'Loading $1…'],
  ];
  for (const [k, v] of [['tekstowa', 'type'], ['kształtu', 'shape'], ['obiektu inteligentnego', 'smart object'], ['wypełnienia', 'fill']]) MAP.set(k, v);
  let on = false; const letters = /[A-Za-zĄ-ż]{2}|\u200b/, cache = new Map();
  const deep = s => {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), t = m[2]; let r = MAP.get(t);
    if (r === undefined) { const e = /^(.*?)([…:]|\.\.\.)$/s.exec(t); if (e && MAP.has(e[1])) r = MAP.get(e[1]) + e[2]; }
    if (r === undefined) for (const [re, out] of RULES) { const g = re.exec(t); if (g) { r = out.replace(/\$(\d)/g, (_, i) => g[i] ? deep(g[i]) : ''); break; } }
    if (r === undefined) {
      let g;
      if ((g = /^([^:]+): ([\s\S]+)$/.exec(t)) && MAP.has(g[1])) r = MAP.get(g[1]) + ': ' + deep(g[2]);
      else if ((g = /^(.+?) – (.+)$/s.exec(t)) && (deep(g[1]) !== g[1] || deep(g[2]) !== g[2])) r = deep(g[1]) + ' – ' + deep(g[2]);
      else if ((g = /^(.+) \(([^()]*)\)$/s.exec(t)) && (deep(g[1]) !== g[1] || MAP.has(g[2]))) r = deep(g[1]) + ' (' + deep(g[2]) + ')';
      else if ((g = /^(\D+?)( ?-?)(\d[\d.,]*(?: ?%| px| cm| min)?)$/.exec(t)) && MAP.has(g[1])) r = MAP.get(g[1]) + g[2] + g[3];
      else if ((g = /^(.+) (kopia)$/.exec(t))) r = deep(g[1]) + ' copy';
    }
    return r === undefined ? s : m[1] + r + m[3];
  };
  const T = s => {
    if (!on || typeof s !== 'string' || !letters.test(s)) return s;
    let r = cache.get(s); if (r !== undefined) return r;
    r = deep(s); if (cache.size > 4000) cache.clear(); cache.set(s, r); return r;
  };
  /* ---- strona: pamiętamy oryginał, więc język można przełączać bez restartu ---- */
  const ATTR = ['title', 'placeholder', 'aria-label'], SKIP = /^(SCRIPT|STYLE|TEXTAREA)$/, KEEP = '[translate=no]', // nazwy nadane przez użytkownika zostają bez zmian
    pick = { acceptNode: n => n.nodeType === 1 && (SKIP.test(n.nodeName) || n.matches(KEEP)) ? 2 : 1 }, orig = new WeakMap();
  const text = n => {
    const o = orig.get(n); if (o && n.data === o.out) { if (on) return; n.data = o.src; orig.delete(n); return; }
    if (!on || (n.parentElement && (SKIP.test(n.parentElement.nodeName) || n.parentElement.closest(KEEP)))) return; const r = T(n.data); if (r !== n.data) { orig.set(n, { src: n.data, out: r }); n.data = r; }
  };
  const attrs = (el, only) => { for (const a of only ? [only] : ATTR) { const v = el.getAttribute(a); if (v == null) continue; const all = orig.get(el) || {}, o = all[a]; if (o && v === o.out) { if (!on) { delete all[a]; el.setAttribute(a, o.src); } continue; } if (!on) continue; const r = T(v); if (r !== v) { all[a] = { src: v, out: r }; orig.set(el, all); el.setAttribute(a, r); } } };
  const walk = root => { if (root.nodeType === 3) return text(root); if (root.nodeType !== 1 || SKIP.test(root.nodeName) || root.closest(KEEP)) return; attrs(root); const w = document.createTreeWalker(root, 5, pick); while (w.nextNode()) { const n = w.currentNode; n.nodeType === 3 ? text(n) : attrs(n); } };
  const obs = new MutationObserver(list => { for (const m of list) if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else if (!m.target.closest(KEEP)) attrs(m.target, m.attributeName); });
  return {
    T, get en() { return on; }, map: MAP,
    /** Tłumaczy od razu, zanim ktoś zmierzy element (menu, okienka). */
    now: el => { if (on) walk(el); return el; },
    set(l) {
      const next = l === 'en'; Brand.setLang(next ? 'en' : 'pl'); document.documentElement.lang = next ? 'en' : 'pl'; if (next === on) return;
      on = next; cache.clear(); obs.disconnect(); walk(document.body);
      if (on) obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
    },
  };
})();
const Tx = LANG.T;
