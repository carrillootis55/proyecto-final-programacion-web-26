<?php

// Funcion para conectar PHP con MySQL
function conectar(): PDO
{
    static $pdo = null;

    // Si ya existe una conexion, se reutiliza
    if ($pdo !== null) {
        return $pdo;
    }

    // Obtener los datos de configuracion
    $config = require __DIR__ . '/config.php';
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