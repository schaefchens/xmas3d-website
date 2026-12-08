<?php
declare(strict_types=1);

const DEMO_BACKDROP_VIDEOS = [
    2026 => ['file' => 'moonlit-winter-wallpaper.mp4', 'marker' => 'winterBackdropVideoInstalled'],
    'main-2026-ea57e0000001' => ['file' => 'spring-orchard-wallpaper.mp4', 'marker' => 'easterBackdropVideoInstalled'],
    'main-2026-a57a00000002' => ['file' => 'starry-valley-wallpaper.mp4', 'marker' => 'observatoryBackdropVideoInstalled'],
];
const EVENT_DEMO_MUSIC = [
    'main-2026-ea57e0000001' => 'easter-orchard.mp3',
    'main-2026-a57a00000002' => 'observatory-night.mp3',
];

function demoEvent(string $theme, string $edition, array $title, array $description, array $doors, array $design): array
{
    $calendar = emptyCalendar(2026, $title[0]);
    $calendar['edition'] = $edition;
    $calendar['titleDe'] = $title[1];
    [$calendar['description'], $calendar['descriptionDe']] = $description;
    $calendar['published'] = true;
    $calendar['cover'] = demoAsset("$theme-cover.webp", 'image/webp');
    $calendar['doorCount'] = count($doors);
    $calendar['schedule'] = ['mode' => 'all', 'start' => ''];
    $calendar['design'] = $design + ['theme' => $theme === 'easter' ? 'easter' : 'event'];
    $calendar['effects']['snow'] = false;
    $calendar['effects']['petals'] = $theme === 'easter';
    foreach ($doors as $index => [$label, $name, $nameDe, $message, $messageDe]) {
        $day = $index + 1;
        $calendar['doors'][$day] = array_replace($calendar['doors'][$day], [
            'label' => $label, 'title' => $name, 'titleDe' => $nameDe,
            'text' => $message, 'textDe' => $messageDe,
            'image' => demoAsset("$theme-door-$day.webp", 'image/webp'),
        ]);
    }
    return $calendar;
}

function eventDemoAssetsAvailable(): bool
{
    foreach (['easter', 'observatory'] as $name) {
        if (!is_file(__DIR__ . "/demo/$name-cover.webp")) return false;
        for ($day = 1; $day <= 6; $day++) {
            if (!is_file(__DIR__ . "/demo/$name-door-$day.webp")) return false;
        }
    }
    return true;
}

function demoBackgrounds(): array
{
    return [
        2026 => 'winter-world.webp',
        'main-2026-ea57e0000001' => 'easter-world.webp',
        'main-2026-a57a00000002' => 'observatory-world.webp',
    ];
}

function demoBackgroundAssetsAvailable(): bool
{
    foreach (demoBackgrounds() as $file) {
        if (!is_file(__DIR__ . '/demo/' . $file)) return false;
    }
    return true;
}

function installDemoBackgrounds(array &$state): void
{
    if (!empty($state['demoBackgroundsInstalled']) || empty($state['eventDemosInstalled'])) return;
    foreach (demoBackgrounds() as $key => $file) {
        if (isset($state['calendars'][$key]) && ($state['calendars'][$key]['background'] ?? null) === null) {
            $state['calendars'][$key]['background'] = demoAsset($file, 'image/webp');
            $state['calendars'][$key]['revision']++;
        }
    }
    $state['demoBackgroundsInstalled'] = true;
}

function removeDemoVideoLoops(array &$state): void
{
    if (empty($state['demoVideoLoopsInstalled'])) return;
    $demos = [
        2026 => 'winter',
        'main-2026-ea57e0000001' => 'easter',
        'main-2026-a57a00000002' => 'observatory',
    ];
    foreach ($demos as $key => $name) {
        if (!isset($state['calendars'][$key])) continue;
        $calendar = &$state['calendars'][$key];
        $updated = false;
        foreach (['coverVideo' => 'cover', 'backgroundVideo' => 'world'] as $slot => $layer) {
            $asset = $calendar[$slot] ?? null;
            if (!empty($asset['demo']) && $asset['file'] === "$name-$layer-loop.mp4") {
                $calendar[$slot] = null;
                $updated = true;
            }
        }
        if ($updated) $calendar['revision']++;
    }
    unset($state['demoVideoLoopsInstalled']);
}

function pendingDemoBackdropVideos(array $state): array
{
    return array_filter(DEMO_BACKDROP_VIDEOS, static fn (array $video) =>
        empty($state[$video['marker']]) && is_file(__DIR__ . '/demo/' . $video['file']));
}

function installDemoBackdropVideos(array &$state, array $videos): void
{
    if (empty($state['demoBackgroundsInstalled'])) return;
    $backgrounds = demoBackgrounds();
    foreach ($videos as $key => ['file' => $file, 'marker' => $marker]) {
        if (!empty($state[$marker])) continue;
        $background = $state['calendars'][$key]['background'] ?? null;
        if (!empty($background['demo']) && $background['file'] === $backgrounds[$key]
            && empty($state['calendars'][$key]['backgroundVideo'])) {
            $state['calendars'][$key]['backgroundVideo'] = demoAsset($file, 'video/mp4');
            $state['calendars'][$key]['revision']++;
        }
        $state[$marker] = true;
    }
}

function eventDemoMusicAvailable(): bool
{
    foreach (EVENT_DEMO_MUSIC as $file) {
        if (!is_file(__DIR__ . '/demo/' . $file)) return false;
    }
    return true;
}

function installEventDemoMusic(array &$state): void
{
    if (!empty($state['eventDemoMusicInstalled']) || empty($state['eventDemosInstalled'])) return;
    foreach (EVENT_DEMO_MUSIC as $key => $file) {
        if (isset($state['calendars'][$key]) && empty($state['calendars'][$key]['music'])) {
            $state['calendars'][$key]['music'] = demoAsset($file, 'audio/mpeg');
            $state['calendars'][$key]['revision']++;
        }
    }
    $state['eventDemoMusicInstalled'] = true;
}

function installEventDemos(array &$state): void
{
    if (!empty($state['eventDemosInstalled'])) return;
    $easter = demoEvent('easter', 'ea57e0000001', ['Easter in the Garden', 'Ostern im Garten'], [
        'Some eggs are already visible. For the hidden ones, press and hold near the watering can, the flower pot, the ribbon, or the little bridge.',
        'Einige Eier sind schon sichtbar. Suche die versteckten bei der Gießkanne, am Blumentopf, bei der Schleife oder an der kleinen Brücke.',
    ], [
        ['🌼', 'A little sunshine', 'Ein bisschen Sonnenschein', 'A sunny egg and a tiny invitation to look closer. How many different shades of yellow can you spot in the garden?', 'Ein sonniges Ei lädt zum genaueren Hinsehen ein. Wie viele verschiedene Gelbtöne findest du im Garten?'],
        ['💧', 'The watering can', 'Die Gießkanne', 'A spring shower left little pools in the path. Peek in one on a walk and see what the sky looks like upside down.', 'Ein Frühlingsschauer hat Pfützen hinterlassen. Schau beim nächsten Spaziergang hinein und sieh den Himmel auf dem Kopf.'],
        ['🐦', 'The flower pot', 'Der Blumentopf', 'Potting season has a soundtrack. Pause near an open window and see if you can hear birds, bees, or leaves rustling.', 'Der Frühling hat seinen eigenen Klang. Hör am offenen Fenster auf Vögel, Bienen oder das Rascheln der Blätter.'],
        ['🧺', 'A basket of colours', 'Ein Korb voller Farben', 'Pick three colours from the basket. Look for each one outdoors, or draw your own egg using just those shades.', 'Wähle drei Farben aus dem Korb. Suche sie draußen oder male damit dein eigenes Osterei.'],
        ['🎀', 'The ribbon', 'Die Schleife', 'A soft ribbon is tied to a branch. Make a garden clue of your own and see whether someone else can find the spot.', 'An einem Zweig hängt eine Schleife. Erfinde einen eigenen Gartenhinweis und lass jemanden den Ort suchen.'],
        ['🌷', 'The little bridge', 'Die kleine Brücke', 'This egg was waiting by the brook. Imagine where the water goes after it slips underneath the bridge.', 'Dieses Ei hat am Bach auf dich gewartet. Stell dir vor, wohin das Wasser fließt, wenn es unter der Brücke hindurch ist.'],
    ], ['visibility' => 'mixed', 'shape' => 'egg', 'placement' => 'manual', 'showCount' => true]);
    $points = [[44, 56], [20, 50], [70, 29], [22, 80], [81, 58], [46, 27]];
    foreach ($points as $index => [$x, $y]) {
        $day = $index + 1;
        $easter['doors'][$day]['position'] = ['x' => $x, 'y' => $y];
        $easter['doors'][$day]['huntHidden'] = !in_array($day, [1, 4], true);
    }
    $sky = demoEvent('observatory', 'a57a00000002', ['Night Sky Observatory', 'Sternwarte bei Nacht'], [
        'Six discoveries from a mountaintop observatory. Press and hold an outlined door to reveal its symbol, then tap it to explore.',
        'Sechs Entdeckungen aus einer Bergsternwarte. Halte ein Türchen gedrückt, um sein Symbol zu enthüllen, und tippe darauf, um es zu öffnen.',
    ], [
        ['🌙', 'The Moon', 'Der Mond', 'The boundary between light and dark on the Moon is called the **terminator**. Long shadows there make the crater rims easier to see.', 'Die Grenze zwischen Licht und Dunkel auf dem Mond heißt **Terminator**. Die langen Schatten machen dort Kraterränder gut sichtbar.'],
        ['🪐', 'Saturn’s rings', 'Saturns Ringe', 'Saturn’s rings contain countless pieces of rock and ice. From far away they look like a single smooth band.', 'Saturns Ringe bestehen aus unzähligen Gesteins- und Eisstücken. Aus der Ferne wirken sie wie ein einziges glattes Band.'],
        ['☄️', 'A meteor', 'Ein Meteor', 'A shooting star is the light from a small piece of space debris passing through Earth’s atmosphere.', 'Eine Sternschnuppe entsteht, wenn ein kleines Teilchen aus dem All in die Erdatmosphäre eintritt und dabei aufleuchtet.'],
        ['✨', 'A nebula', 'Ein Nebel', 'Nebulae are clouds of gas and dust. In some of them, gravity gathers enough material for new stars to form.', 'Nebel sind Wolken aus Gas und Staub. In manchen sammelt die Schwerkraft genug Material, damit neue Sterne entstehen.'],
        ['🌌', 'An aurora', 'Ein Polarlicht', 'Auroras glow when energetic particles collide with gases high in Earth’s atmosphere. Oxygen often gives the display its green colour.', 'Polarlichter leuchten, wenn energiereiche Teilchen hoch in der Erdatmosphäre mit Gasen zusammenstoßen. Sauerstoff sorgt häufig für das Grün.'],
        ['🔭', 'The telescope', 'Das Teleskop', 'Try finding the Moon with just your eyes, then look again through binoculars. Notice which dark patches or crater rims come into view.', 'Suche den Mond erst mit bloßem Auge und dann mit einem Fernglas. Welche dunklen Flächen oder Kraterränder kannst du erkennen?'],
    ], ['visibility' => 'labels']);
    foreach ([$easter, $sky] as $calendar) {
        $state['calendars'][calendarRecordKey($calendar)] ??= $calendar;
        $state['seasons']['main'][2026] = true;
    }
    $state['eventDemosInstalled'] = true;
}
