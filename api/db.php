<?php

function configuracionBD(): array
{
    $config = is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : require __DIR__ . '/config.example.php';
    foreach (['host'=>'DB_HOST','port'=>'DB_PORT','db'=>'DB_NAME','user'=>'DB_USER','pass'=>'DB_PASSWORD','clave_cifrado'=>'HV_ENCRYPTION_KEY'] as $campo=>$variable) {
        $valor = getenv($variable);
        if ($valor !== false) $config[$campo] = $valor;
    }
    return $config;
}

// Funcion para conectar PHP con MySQL
function conectar(): PDO
{
    static $pdo = null;

    // Si ya existe una conexion, se reutiliza
    if ($pdo !== null) {
        return $pdo;
    }

    // Obtener los datos de configuracion
    $config = configuracionBD();
    if (strtolower($config['user']) === 'root') throw new PDOException('La aplicación requiere un usuario limitado.');
    $port = $config['port'] ?? 3306;

    // Datos necesarios para la conexion
    $dsn = "mysql:host={$config['host']};port={$port};"
         . "dbname={$config['db']};charset=utf8mb4";

    // Crear la conexion con PDO
    $pdo = new PDO(
        $dsn,
        $config['user'],
        $config['pass'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]
    );

    return $pdo;
}