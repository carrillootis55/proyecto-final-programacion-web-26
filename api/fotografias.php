<?php
// API REST CRUD para el módulo de fotografías.
// Consulta y administra la tabla `fotografias` mediante PDO.
// GET es público (permite filtrar por ?orientacion=vertical|horizontal o ?id=X).
// POST, PUT y DELETE requieren rol 'admin' o 'gestor_contenido' + token CSRF.
// Soporta carga segura de imágenes (multipart/form-data) y también JSON con ruta existente.

require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';

establecerCabeceras();

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!in_array($metodo, ['GET', 'POST', 'PUT', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, DELETE');
    responder(['error' => 'Método no permitido.'], 405);
}

if ($metodo !== 'GET') {
    requerirRol(['admin', 'gestor_contenido']);
    verificarCSRF();
}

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

    if ($archivo['error'] !== UPLOAD_ERR_OK) {
        responder(['error' => 'Error al subir el archivo de imagen.'], 400);
    }

    // Límite de 5 MB
    $maxBytes = 5 * 1024 * 1024;
    if ($archivo['size'] > $maxBytes || $archivo['size'] <= 0) {
        responder(['error' => 'La imagen debe pesar máximo 5 MB.'], 422);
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

    return 'assets/uploads/' . $nombreSeguro;
}

/**
 * Valida los campos de una fotografía.
 */
function validarDatosFotografia(array $entrada, bool $requiereRuta = true): array
{
    $titulo      = trim($entrada['titulo'] ?? '');
    $descripcion = trim($entrada['descripcion'] ?? '');
    $ruta        = trim($entrada['ruta'] ?? '');
    $orientacion = strtolower(trim($entrada['orientacion'] ?? ''));
    $orden       = isset($entrada['orden']) && is_numeric($entrada['orden']) ? (int) $entrada['orden'] : 0;

    $idFotografo = isset($entrada['id_fotografo']) && $entrada['id_fotografo'] !== '' && $entrada['id_fotografo'] !== null
        ? (int) $entrada['id_fotografo']
        : null;
    $idModelo = isset($entrada['id_modelo']) && $entrada['id_modelo'] !== '' && $entrada['id_modelo'] !== null
        ? (int) $entrada['id_modelo']
        : null;

    if (!in_array($orientacion, ['vertical', 'horizontal'], true)) {
        responder(['error' => 'La orientación debe ser "vertical" o "horizontal".'], 422);
    }

    if (mb_strlen($titulo) > 120) {
        responder(['error' => 'El título no puede superar 120 caracteres.'], 422);
    }

    if (mb_strlen($descripcion) > 255) {
        responder(['error' => 'La descripción no puede superar 255 caracteres.'], 422);
    }

    if ($requiereRuta && ($ruta === '' || mb_strlen($ruta) > 255)) {
        responder(['error' => 'La ruta de la imagen es obligatoria (máx. 255 caracteres).'], 422);
    }

    // Prevenir rutas peligrosas (javascript:, http:// externo malicioso, etc.)
    if ($ruta !== '' && preg_match('/^(javascript:|data:)/i', $ruta)) {
        responder(['error' => 'Ruta de imagen no permitida.'], 422);
    }

    return [
        'titulo'       => $titulo !== '' ? $titulo : null,
        'descripcion'  => $descripcion !== '' ? $descripcion : null,
        'ruta'         => $ruta,
        'orientacion'  => $orientacion,
        'orden'        => $orden,
        'id_fotografo' => ($idFotografo && $idFotografo > 0) ? $idFotografo : null,
        'id_modelo'    => ($idModelo && $idModelo > 0) ? $idModelo : null,
    ];
}

try {
    $pdo = conectar();

    switch ($metodo) {

        // ============================================================
        // GET: Listar todas, filtrar por orientacion, o consultar una por id
        // ============================================================
        case 'GET':
            if (isset($_GET['id'])) {
                $id = obtenerIdGet('id');
                $stmt = $pdo->prepare(
                    'SELECT f.id_fotografia, f.titulo, f.descripcion, f.ruta, f.orientacion,
                            f.orden, f.fecha_subida, f.id_fotografo, fo.nombre AS nombre_fotografo,
                            f.id_modelo, m.nombre AS nombre_modelo
                       FROM fotografias f
                  LEFT JOIN fotografos fo ON fo.id_fotografo = f.id_fotografo
                  LEFT JOIN modelos m ON m.id_modelo = f.id_modelo
                      WHERE f.id_fotografia = :id
                      LIMIT 1'
                );
                $stmt->execute(['id' => $id]);
                $foto = $stmt->fetch();

                if (!$foto) {
                    responder(['error' => 'Fotografía no encontrada.'], 404);
                }

                $foto['id_fotografia'] = (int) $foto['id_fotografia'];
                $foto['orden']         = (int) $foto['orden'];
                $foto['id_fotografo']  = $foto['id_fotografo'] ? (int) $foto['id_fotografo'] : null;
                $foto['id_modelo']     = $foto['id_modelo'] ? (int) $foto['id_modelo'] : null;
                responder($foto, 200);
            }

            $orientacion = isset($_GET['orientacion']) ? strtolower(trim((string) $_GET['orientacion'])) : '';
            if ($orientacion !== '' && !in_array($orientacion, ['vertical', 'horizontal'], true)) {
                responder(['error' => 'El filtro orientación debe ser "vertical" o "horizontal".'], 400);
            }

            $sql = 'SELECT f.id_fotografia, f.titulo, f.descripcion, f.ruta, f.orientacion,
                           f.orden, f.fecha_subida, f.id_fotografo, fo.nombre AS nombre_fotografo,
                           f.id_modelo, m.nombre AS nombre_modelo
                      FROM fotografias f
                 LEFT JOIN fotografos fo ON fo.id_fotografo = f.id_fotografo
                 LEFT JOIN modelos m ON m.id_modelo = f.id_modelo';

            $params = [];
            if ($orientacion !== '') {
                $sql .= ' WHERE f.orientacion = :orientacion';
                $params['orientacion'] = $orientacion;
            }
            $sql .= ' ORDER BY f.orientacion ASC, f.orden ASC, f.id_fotografia ASC';

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $fotos = $stmt->fetchAll();

            foreach ($fotos as &$f) {
                $f['id_fotografia'] = (int) $f['id_fotografia'];
                $f['orden']         = (int) $f['orden'];
                $f['id_fotografo']  = $f['id_fotografo'] ? (int) $f['id_fotografo'] : null;
                $f['id_modelo']     = $f['id_modelo'] ? (int) $f['id_modelo'] : null;
            }
            unset($f);

            responder($fotos, 200);
            break;

        // ============================================================
        // POST: Crear fotografía (acepta multipart/form-data o JSON)
        // ============================================================
        case 'POST':
            $esMultipart = isset($_SERVER['CONTENT_TYPE']) && stripos($_SERVER['CONTENT_TYPE'], 'multipart/form-data') !== false;

            if ($esMultipart) {
                $rutaGuardada = procesarImagenSubida();
                $entrada = $_POST;
                $entrada['ruta'] = $rutaGuardada;
                $datos = validarDatosFotografia($entrada, true);
            } else {
                $entrada = leerCuerpoJSON();
                $datos = validarDatosFotografia($entrada, true);
            }

            try {
                $stmt = $pdo->prepare(
                    'INSERT INTO fotografias (titulo, descripcion, ruta, orientacion, orden, id_fotografo, id_modelo)
                     VALUES (:titulo, :descripcion, :ruta, :orientacion, :orden, :id_fotografo, :id_modelo)'
                );
                $stmt->execute($datos);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') {
                    responder(['error' => 'El fotógrafo o modelo seleccionado no existe.'], 422);
                }
                throw $e;
            }

            $nuevoId = (int) $pdo->lastInsertId();
            $stmtGet = $pdo->prepare(
                'SELECT f.id_fotografia, f.titulo, f.descripcion, f.ruta, f.orientacion,
                        f.orden, f.fecha_subida, f.id_fotografo, fo.nombre AS nombre_fotografo,
                        f.id_modelo, m.nombre AS nombre_modelo
                   FROM fotografias f
              LEFT JOIN fotografos fo ON fo.id_fotografo = f.id_fotografo
              LEFT JOIN modelos m ON m.id_modelo = f.id_modelo
                  WHERE f.id_fotografia = :id'
            );
            $stmtGet->execute(['id' => $nuevoId]);
            $creada = $stmtGet->fetch();
            $creada['id_fotografia'] = (int) $creada['id_fotografia'];
            $creada['orden']         = (int) $creada['orden'];
            responder($creada, 201);
            break;

        // ============================================================
        // PUT: Actualizar registro de fotografía
        // ============================================================
        case 'PUT':
            $id = obtenerIdGet('id');
            $entrada = leerCuerpoJSON();

            $stmtExiste = $pdo->prepare('SELECT * FROM fotografias WHERE id_fotografia = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            $actual = $stmtExiste->fetch();
            if (!$actual) {
                responder(['error' => 'Fotografía no encontrada.'], 404);
            }

            if (empty($entrada['ruta'])) {
                $entrada['ruta'] = $actual['ruta'];
            }
            $datos = validarDatosFotografia($entrada, true);
            $datos['id'] = $id;

            try {
                $stmt = $pdo->prepare(
                    'UPDATE fotografias
                        SET titulo = :titulo,
                            descripcion = :descripcion,
                            ruta = :ruta,
                            orientacion = :orientacion,
                            orden = :orden,
                            id_fotografo = :id_fotografo,
                            id_modelo = :id_modelo
                      WHERE id_fotografia = :id'
                );
                $stmt->execute($datos);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') {
                    responder(['error' => 'El fotógrafo o modelo seleccionado no existe.'], 422);
                }
                throw $e;
            }

            $stmtGet = $pdo->prepare(
                'SELECT f.id_fotografia, f.titulo, f.descripcion, f.ruta, f.orientacion,
                        f.orden, f.fecha_subida, f.id_fotografo, fo.nombre AS nombre_fotografo,
                        f.id_modelo, m.nombre AS nombre_modelo
                   FROM fotografias f
              LEFT JOIN fotografos fo ON fo.id_fotografo = f.id_fotografo
              LEFT JOIN modelos m ON m.id_modelo = f.id_modelo
                  WHERE f.id_fotografia = :id'
            );
            $stmtGet->execute(['id' => $id]);
            $actualizada = $stmtGet->fetch();
            $actualizada['id_fotografia'] = (int) $actualizada['id_fotografia'];
            $actualizada['orden']         = (int) $actualizada['orden'];
            responder($actualizada, 200);
            break;

        // ============================================================
        // DELETE: Eliminar fotografía
        // ============================================================
        case 'DELETE':
            $id = obtenerIdGet('id');

            $stmtExiste = $pdo->prepare('SELECT id_fotografia, ruta FROM fotografias WHERE id_fotografia = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            $foto = $stmtExiste->fetch();
            if (!$foto) {
                responder(['error' => 'Fotografía no encontrada.'], 404);
            }

            $stmt = $pdo->prepare('DELETE FROM fotografias WHERE id_fotografia = :id');
            $stmt->execute(['id' => $id]);

            // Si el archivo fue subido a assets/uploads/, eliminarlo también del disco
            if (strpos($foto['ruta'], 'assets/uploads/') === 0) {
                $rutaArchivo = dirname(__DIR__) . '/' . $foto['ruta'];
                if (is_file($rutaArchivo)) {
                    @unlink($rutaArchivo);
                }
            }

            http_response_code(204);
            exit;
    }

} catch (PDOException $e) {
    error_log('[fotografias.php] ' . $e->getMessage());
    responder(['error' => 'Error interno del servidor.'], 500);
}

