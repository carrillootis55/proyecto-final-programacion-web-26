<?php
// Validación y almacenamiento compartidos por los módulos de imágenes.
/**
 * Procesa y guarda una imagen subida en $_FILES['imagen'] de forma segura.
 * Valida MIME real (finfo), extensión y tamaño máximo (5 MB).
 */
function procesarImagenSubida(): string
{
    $archivo = $_FILES['imagen'] ?? null;
    if (!$archivo || $archivo['error'] === UPLOAD_ERR_NO_FILE) {
        responder(['error' => 'Debes seleccionar una imagen para subir.'], 422);
    }

    // El archivo superó el límite configurado en PHP (upload_max_filesize / MAX_FILE_SIZE).
    if ($archivo['error'] === UPLOAD_ERR_INI_SIZE || $archivo['error'] === UPLOAD_ERR_FORM_SIZE) {
        responder(['error' => 'La imagen debe pesar menos de 5 MB.'], 422);
    }

    if ($archivo['error'] !== UPLOAD_ERR_OK) {
        responder(['error' => 'Error al subir el archivo de imagen.'], 400);
    }

    // Límite de 5 MB
    $maxBytes = 5 * 1024 * 1024;
    if ($archivo['size'] >= $maxBytes || $archivo['size'] <= 0) {
        responder(['error' => 'La imagen debe pesar menos de 5 MB.'], 422);
    }

    // Validar tipo MIME real con Fileinfo
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($archivo['tmp_name']);
    $mimesPermitidos = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp'
    ];

    if (!isset($mimesPermitidos[$mime])) {
        responder(['error' => 'Formato de imagen no permitido. Usa JPG, PNG o WebP.'], 422);
    }

    $ext = $mimesPermitidos[$mime];
    $directorioDestino = dirname(__DIR__) . '/assets/uploads';
    if (!is_dir($directorioDestino)) {
        @mkdir($directorioDestino, 0755, true);
    }

    // Nombre aleatorio seguro (nunca usar el nombre del cliente)
    $nombreSeguro = 'foto_' . bin2hex(random_bytes(8)) . '.' . $ext;
    $rutaFisica = $directorioDestino . '/' . $nombreSeguro;

    if (!move_uploaded_file($archivo['tmp_name'], $rutaFisica)) {
        responder(['error' => 'No se pudo guardar la imagen en el servidor.'], 500);
    }

    // Algunos hostings crean el archivo con permisos 0600 y el servidor web no puede mostrarlo.
    @chmod($rutaFisica, 0644);

    return 'assets/uploads/' . $nombreSeguro;
}

// Solo se aceptan imágenes existentes dentro de las carpetas públicas del proyecto.
function rutaImagenValida(string $ruta): bool {
    if (!preg_match('~^assets/(imgIndex|uploads)/[^/]+\.(jpe?g|png|webp)$~i', $ruta) || (str_contains($ruta, '..') || str_contains($ruta, chr(92)))) return false;
    $real = realpath(dirname(__DIR__) . '/' . $ruta);
    $base = realpath(dirname(__DIR__) . '/assets');
    return $real !== false && $base !== false && str_starts_with($real, $base . DIRECTORY_SEPARATOR) && is_file($real);
}