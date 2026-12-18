
<?php
define('DB_HOST', 'sql105.infinityfree.com');
define('DB_NAME', 'if0_43717732_consentchain');
define('DB_USER', 'if0_43717732');
define('DB_PASS', 'akshayavix');

$conn = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME);

if ($conn->connect_error) {
    die('Database connection failed: ' . $conn->connect_error);
}

$conn->set_charset('utf8mb4');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
