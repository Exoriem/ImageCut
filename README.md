# ImageCut

Szybki edytor obrazów dla Windows z warstwami. Autor: [Exoriem](https://github.com/Exoriem).

## Uruchomienie

- Gotowa aplikacja: `dist\ImageCut-win32-x64\ImageCut.exe`. Cały folder można przenieść w dowolne miejsce.
- Wersja deweloperska: `npm start`
- Budowanie .exe: `npm run build` (ikona: `npm run icon`)

## Dla osób z Photoshopa

Menu (Plik, Edycja, Obraz, Warstwa, Tekst, Zaznacz, Filtr, Widok, Okno, Pomoc), pasek narzędzi z grupami, pasek opcji, panele po prawej i skróty klawiszowe są rozmieszczone tak jak w polskim Photoshopie. Pełna lista skrótów: **F1**. Ustawienia (**Ctrl+,**): polski lub angielski, pięć motywów, kolor akcentu, kółko myszy, siatka, historia i kopie zapasowe.

## Funkcje

- **Warstwy**: grupy, maski, maski przycinające, zaznaczanie wielu warstw, krycie i wypełnienie, 27 trybów mieszania, blokady, łączenie, wyrównywanie i rozkładanie, 9 stylów warstwy, 16 warstw dopasowania, warstwy wypełnienia, obiekty inteligentne
- **Narzędzia**: 55 narzędzi w grupach, m.in. zaznaczanie obiektów, szybkie zaznaczanie, lassa, kadrowanie i kadrowanie w perspektywie, pędzle korygujące, łatka, stempel, pędzel historii, gumki, gradient, rozmywanie, rozjaśnianie, pióro, tekst punktowy i akapitowy, kształty, obrót widoku
- **Przekształcanie**: skala, obrót, pochylenie, zniekształcenie, perspektywa
- **Zaznaczenie**: Zaznacz i maskuj, zakres kolorów, temat, szybka maska, kanały alfa, ścieżki
- **Korekty i filtry**: Camera Raw, Skraplanie, krzywe, poziomy, tablice LUT (.cube), ponad 40 filtrów, wypełnianie z uwzględnieniem zawartości
- **Panele**: Kolor, Próbki, Gradienty, Wzorki, Właściwości, Dopasowania, Warstwy, Kanały, Ścieżki, Historia z migawkami, Ustawienia pędzla, Znak, Akapit, Nawigator, Histogram, Informacje
- **Pliki**: PNG, JPG, WEBP, GIF, BMP, TIFF, SVG, ICO, AVIF oraz PSD; projekt `.icut` zachowuje wszystko; automatyczna kopia zapasowa niezapisanych dokumentów; „Otwórz w ImageCut” pod prawym przyciskiem myszy w Eksploratorze (włącza się w Ustawieniach, zakładka „Wydajność i pliki”)

## Ograniczenia

- Projektów `.icut` zapisanych w wersji 2 nie otworzy wersja 1. Stare projekty otwierają się normalnie.
- Zapis do PSD rasteryzuje tekst, kształty i style, a większość warstw dopasowania pomija. Do dalszej pracy używaj `.icut`.
- Obraz jest edytowany w RGB, 8 bitów na kanał.
- Nie ma: funkcji AI, obszarów roboczych (artboardów), operacji (makr), filtrów inteligentnych, wypaczania siatką, formatowania pojedynczych liter i plików PSB.
