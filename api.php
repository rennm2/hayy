<?php
const DB_HOST = '127.0.0.1',
 DB_NAME = 'hayy',
  DB_USER = 'root',
   DB_PASS = '';

session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Lax']);
header('Content-Type: application/json; charset=utf-8');

function reply($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail($msg, $code = 400) { reply(['error' => $msg], $code); }
function input($key) { return is_string($_POST[$key] ?? null) ? trim($_POST[$key]) : ''; }

function db() {
    static $db = null;
    return $db ??= new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
}
function run($sql, $params = []) {
    $q = db()->prepare($sql);
    $q->execute($params);
    return $q;
}
function login($id, $name) {
    session_regenerate_id(true);
    $_SESSION['user'] = ['id' => (int)$id, 'name' => $name];
    reply(['user' => $_SESSION['user']]);
}

try {
    $action = $_GET['action'] ?? '';
    $post = $_SERVER['REQUEST_METHOD'] === 'POST';

    if ($action === 'me') reply(['user' => $_SESSION['user'] ?? null]);

    if ($action === 'logout' && $post) {
        $_SESSION = [];
        session_destroy();
        reply(['ok' => true]);
    }

    if ($action === 'register' && $post) {
        $name = input('name'); $email = strtolower(input('email')); $pass = input('password');
        if (!$name || mb_strlen($name) > 100 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 6) fail('راجع البيانات المدخلة');
        if (run('SELECT id FROM users WHERE email = ?', [$email])->fetch()) fail('البريد مسجل من قبل');
        run('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', [$name, $email, password_hash($pass, PASSWORD_DEFAULT)]);
        login(db()->lastInsertId(), $name);
    }

    if ($action === 'login' && $post) {
        $u = run('SELECT * FROM users WHERE email = ?', [strtolower(input('email'))])->fetch();
        if (!$u || !password_verify(input('password'), $u['password'])) fail('البريد أو كلمة المرور غير صحيحة', 401);
        login($u['id'], $u['name']);
    }

    $user = $_SESSION['user'] ?? null;
    if (!$user) fail('يجب تسجيل الدخول أولاً', 401);

    if ($action === 'reports') {
        reply(run("SELECT id, type, loc, description, image, status, DATE_FORMAT(created_at, '%Y/%m/%d') AS date
                   FROM reports WHERE user_id = ? ORDER BY id DESC", [$user['id']])->fetchAll());
    }

    if ($action === 'add' && $post) {
        $type = input('type'); $loc = input('loc'); $desc = input('description');
        if (!$type || !$loc || !$desc) fail('يرجى تعبئة جميع الحقول المطلوبة');
        if (mb_strlen($type) > 100 || mb_strlen($loc) > 150 || mb_strlen($desc) > 3000) fail('البيانات المدخلة طويلة جدًا');
        $image = null;
        $file = $_FILES['image'] ?? null;
        if ($file && $file['error'] !== UPLOAD_ERR_NO_FILE) {
            $exts = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
            $mime = $file['error'] === UPLOAD_ERR_OK ? mime_content_type($file['tmp_name']) : '';
            if (!isset($exts[$mime]) || $file['size'] > 2 * 1024 * 1024) fail('الصورة يجب أن تكون JPG أو PNG أو WEBP وأقل من 2 ميجا');
            $dir = __DIR__ . '/uploads';
            if (!is_dir($dir)) mkdir($dir, 0755, true);
            $image = bin2hex(random_bytes(12)) . '.' . $exts[$mime];
            if (!move_uploaded_file($file['tmp_name'], "$dir/$image")) fail('تعذر حفظ الصورة', 500);
        }
        run('INSERT INTO reports (user_id, type, loc, description, image) VALUES (?, ?, ?, ?, ?)',
            [$user['id'], $type, $loc, $desc, $image]);
        reply(['id' => (int)db()->lastInsertId()]);
    }

    fail('طلب غير معروف', 404);
} catch (PDOException $e) {
    $code = (int)($e->errorInfo[1] ?? $e->getCode());
    $messages = [
        1049 => 'قاعدة البيانات hayy غير موجودة، استورد ملف database.sql',
        1146 => 'الجداول غير موجودة، استورد ملف database.sql',
        1045 => 'اسم مستخدم أو كلمة مرور MySQL غير صحيحة (عدّلها في أول ملف api.php)',
        2002 => 'خادم MySQL لا يعمل، شغّله من لوحة XAMPP',
    ];
    fail($messages[$code] ?? 'تعذر الاتصال بقاعدة البيانات', 500);
}
