<?php

/**
 * Envía una respuesta  en formato JSON con el código de estado HTTP correspondiente.
 */
function responder($datos, $codigo = 200) {
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Inicia la sesión de PHP de manera segura si aún no ha sido iniciada.
 * Configura opciones de cookies seguras (HttpOnly, SameSite).
 */
function iniciarSesionSegura() {
    if (session_status() === PHP_SESSION_NONE) {
        $opcionesCookie = [
            'lifetime' => 0,
            'path'     => '/',
            'domain'   => '',
            'secure'   => false, // Permitido en entorno local de desarrollo HTTP
            'httponly' => true,
            'samesite' => 'Lax'
        ];
        session_set_cookie_params($opcionesCookie);
        session_start();
    }
}

/**
 * Comprueba si la solicitud actual proviene de un administrador debidamente autenticado.
 */
function esAdminAutenticado(): bool {
    iniciarSesionSegura();
    return !empty($_SESSION['admin_autenticado']) && $_SESSION['admin_autenticado'] === true;
}

/**
 * Lee y decodifica un archivo JSON de forma segura.
 */
function leerJsonArchivo(string $rutaArchivo): array {
    if (!file_exists($rutaArchivo)) {
        return [];
    }

    $contenido = @file_get_contents($rutaArchivo);
    if ($contenido === false) {
        throw new Exception("No se pudo leer el archivo de datos.");
    }

    $contenidoTrim = trim($contenido);
    if ($contenidoTrim === '') {
        return [];
    }

    $datos = json_decode($contenidoTrim, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($datos)) {
        throw new Exception("El archivo de datos contiene un formato JSON inválido.");
    }

    return $datos;
}

/**
 * Guarda datos en un archivo JSON con bloqueo exclusivo y formato ordenado.
 */
function guardarJsonArchivo(string $rutaArchivo, array $datos): bool {
    $directorio = dirname($rutaArchivo);
    if (!is_dir($directorio)) {
        @mkdir($directorio, 0777, true);
    }

    $json = json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if ($json === false) {
        return false;
    }

    $resultado = @file_put_contents($rutaArchivo, $json, LOCK_EX);
    return $resultado !== false;
}
