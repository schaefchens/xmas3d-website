<?php
declare(strict_types=1);
require __DIR__ . '/runtime.php';

headersForApp();
$action = $_GET['action'] ?? 'calendar';
$method = $_SERVER['REQUEST_METHOD'];
try {
    if ($method === 'GET' && $action === 'calendar') {
        respond(collectionView(readState(), $_GET));
    }
    if ($method === 'GET' && $action === 'door') {
        $state = readState();
        $preview = isCalendarPreview($_GET);
        $calendar = $preview ? requestedPreviewCalendar($state, $_GET) : requestedCalendar($state, $_GET);
        if (!$preview && !calendarIsPublic($calendar)) {
            throw new RequestError(404, 'This calendar is unavailable.');
        }
        $day = integer($_GET['day'] ?? null, 1, calendarCount($calendar));
        $year = $calendar['year'];
        if ($preview && !readyDoor($calendar['doors'][$day])) {
            throw new RequestError(409, 'This door is still being set up.');
        }
        $receipt = null;
        if (!$preview) {
            $schedule = readEventSchedule($calendar);
            $status = publicDoorStatus($calendar, $schedule, $day, calendarDate($calendar));
            if ($status === 'closed' && !canRevisitDoor($state, $calendar, $schedule, $day, $_GET['receipt'] ?? null)) {
                throw new RequestError(423, 'This event has closed.');
            }
            if ($status === 'locked') {
                $message = $schedule['mode'] === 'daily' && $schedule['start'] === defaultCalendarStart($year)
                    ? "This door opens on December $day, $year." : 'This door is not available yet.';
                throw new RequestError(423, $message);
            }
            $receipt = issueEventReceipt($state, $calendar, $day);
        }
        $receivers = calendarGiftReceivers($calendar) ?: defaultGiftReceivers($state);
        respond(['door' => doorView($calendar, $day, $receipt) + ['giftReceiver' => $receivers[array_rand($receivers)]], 'receipt' => $receipt]);
    }
    startSession();
    if ($method === 'GET') {
        $state = readState();
        $account = sessionAccount($state);
        if ($action === 'session') {
            $mail = accountMailSettings();
            respond([
                'account' => accountView($account), 'csrf' => $_SESSION['csrf'],
                'setup' => needsOwner($state), 'setupAvailable' => setupAvailable(),
                'emailAvailable' => $mail !== null, 'supportEmail' => $mail['from'] ?? null,
            ]);
        }
        $account = requireAccount($state);
        if ($action === 'editor') {
            respond(studioView($state, $account));
        }
        throw new RequestError(404, 'This action is unavailable.');
    }
    if ($method !== 'POST') {
        throw new RequestError(405, 'This request method is unavailable.');
    }
    if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
        throw new RequestError(403, 'The session has expired. Reload the page and try again.');
    }
    $body = $_POST;
    if (str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        $body = json_decode(file_get_contents('php://input'), true, flags: JSON_THROW_ON_ERROR);
        if (!is_array($body)) {
            throw new RequestError(400, 'Invalid request data.');
        }
    } elseif (!$body && !$_FILES && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        throw new RequestError(413, 'The upload exceeds the hosting request size limit.');
    }
    if ($action === 'logout') {
        session_regenerate_id(true);
        $_SESSION = ['csrf' => bin2hex(random_bytes(32))];
        respond(['account' => null, 'csrf' => $_SESSION['csrf']]);
    }
    if (in_array($action, ['setup', 'login', 'signup'], true)) {
        if ($action === 'signup' && accountMailSettings() !== null) {
            throw new RequestError(400, 'Start sign-up by requesting an email link.');
        }
        respond(authenticate($action, $body));
    }
    if (in_array($action, ['signup-email', 'forgot-password', 'request-account-verification'], true)) {
        session_write_close();
        respond(requestAccountEmail($action, $body));
    }
    if (in_array($action, ['register', 'reset-password', 'verify-account-email'], true)) {
        respond(redeemAccountEmail($action, $body));
    }
    if (in_array($action, ['create-calendar', 'save-calendar', 'save-door'], true)) {
        // Editing can involve disk I/O. Release PHP's per-session lock while saving.
        session_write_close();
        respond(saveCalendar($action, $body));
    }
    if ($action === 'create-season') {
        respond(createSeason($body));
    }
    if (in_array($action, ['add-maintainer', 'reset-maintainer', 'change-password'], true)) {
        respond(updateAccount($action, $body));
    }
    if (in_array($action, ['moderate-calendar', 'save-default-gifts', 'feature-calendar'], true)) {
        respond(updateSite($action, $body));
    }
    throw new RequestError(404, 'This action is unavailable.');
} catch (RequestError $error) {
    respond(['error' => $error->getMessage()], $error->status);
} catch (JsonException $error) {
    error_log($error->getMessage());
    respond(['error' => 'The request could not be processed.'], 400);
} catch (Throwable $error) {
    error_log((string) $error);
    respond(['error' => 'The calendar service is temporarily unavailable.'], 500);
}
