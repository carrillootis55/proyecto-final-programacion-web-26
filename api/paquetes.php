<?php
// api/paquetes.php migrado de api/data/paquetes.php a MySQL (PDO).
// Implementa CRUD completo (GET público, POST/PUT/DELETE para roles 'admin' y 'gestor_catalogo' con CSRF).
// Utiliza transacciones al insertar/actualizar paquetes junto con sus registros en `paquete_detalles`.
// Mantiene la estructura JSON esperada por el frontend público (id = slug, precio como float, detalles = []).

require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';
require __DIR__ . '/imagenes.php';

establecerCabeceras();

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!in_array($metodo, ['GET', 'POST', 'PUT', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, DELETE');
    responder(['error' => 'Método no permitido.'], 405);
}

// Escritura reservada para admin y gestor_catalogo
if ($metodo !== 'GET') {
    requerirRol(['admin', 'gestor_catalogo']);
    verificarCSRF();
}

/**
 * Formatea un registro de `paquetes` junto con sus detalles de `paquete_detalles`.
 */
function formatearPaquete(PDO $pdo, array $fila): array
{
    $stmtDet = $pdo->prepare(
        'SELECT id_detalle, destacado, texto, orden
           FROM paquete_detalles
          WHERE id_paquete = :id_paquete
          ORDER BY orden ASC, id_detalle ASC'
    );
    $stmtDet->execute(['id_paquete' => (int) $fila['id_paquete']]);
    $detalles = $stmtDet->fetchAll();

    foreach ($detalles as &$d) {
        $d['id_detalle'] = (int) $d['id_detalle'];
        $d['orden']      = (int) $d['orden'];
    }
    unset($d);

    return [
        'id'         => $fila['slug'], // Compatibilidad con frontend público (express, caminata, premium)
        'id_paquete' => (int) $fila['id_paquete'],
        'slug'       => $fila['slug'],
        'nombre'     => $fila['nombre'],
        'badge'      => $fila['badge'],
        'precio'     => (float) $fila['precio'],
        'moneda'     => $fila['moneda'],
        'resumen'    => $fila['resumen'],
        'imagen'     => $fila['imagen'],
        'alt'        => $fila['alt'],
        'enlace'     => 'paquete.html?id=' . rawurlencode($fila['slug']),
        'detalles'   => $detalles
    ];
}

/**
 * Valida los datos de entrada para crear/actualizar un paquete.
 */
function validarPaquete(array $entrada): array
{
    $slug    = trim($entrada['slug'] ?? $entrada['id'] ?? '');
    $nombre  = trim($entrada['nombre'] ?? '');
    $badge   = trim($entrada['badge'] ?? '');
    $precio  = $entrada['precio'] ?? null;
    $moneda  = strtoupper(trim($entrada['moneda'] ?? 'MXN'));
    $resumen = trim($entrada['resumen'] ?? '');
    $imagen  = trim($entrada['imagen'] ?? 'assets/imgIndex/DSC_0586.jpg');
    $alt     = trim($entrada['alt'] ?? $nombre);
    $enlace  = trim($entrada['enlace'] ?? '');
    $detalles = $entrada['detalles'] ?? [];

    if ($slug === '' && $nombre !== '') {
        $slug = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $nombre));
        $slug = trim($slug, '-');
    }

    if (
        !preg_match('/^[a-z0-9\-]{2,40}$/', $slug) || $slug === 'otro' || ctype_digit($slug) ||
        mb_strlen($nombre) < 2 || mb_strlen($nombre) > 80 ||
        mb_strlen($badge) < 1 || mb_strlen($badge) > 60 ||
        !is_numeric($precio) || (float) $precio < 0.01 || (float) $precio > 99999999.99 ||
        mb_strlen($moneda) < 2 || mb_strlen($moneda) > 10 ||
        mb_strlen($resumen) < 5 || mb_strlen($resumen) > 255 ||
        !rutaImagenValida($imagen) || mb_strlen($imagen) > 255 ||
        mb_strlen($alt) < 2 || mb_strlen($alt) > 180
    ) {
        responder(['error' => 'Datos de paquete inválidos. Revisa slug (minúsculas/guiones), nombre, badge, precio > 0 y resumen.'], 422);
    }

    if (!is_array($detalles) || count($detalles) > 20) {
        responder(['error' => 'El campo detalles debe ser un arreglo.'], 422);
    }

    $detallesLimpios = [];
    foreach ($detalles as $idx => $det) {
        if (!is_array($det)) continue;
        $destacado = trim($det['destacado'] ?? '');
        $texto     = trim($det['texto'] ?? '');
        if ($destacado === '' && $texto === '') continue;
        if (mb_strlen($destacado) > 60 || mb_strlen($texto) > 180) {
            responder(['error' => 'Un detalle excede la longitud permitida (60/180 caracteres).'], 422);
        }
        $detallesLimpios[] = [
            'destacado' => $destacado,
            'texto'     => $texto,
            'orden'     => isset($det['orden']) && is_numeric($det['orden']) ? (int) $det['orden'] : ($idx + 1)
        ];
    }

    return [
        'slug'     => $slug,
        'nombre'   => $nombre,
        'badge'    => $badge,
        'precio'   => round((float) $precio, 2),
        'moneda'   => $moneda,
        'resumen'  => $resumen,
        'imagen'   => $imagen,
        'alt'      => $alt,
        'enlace'   => $enlace !== '' ? $enlace : null,
        'detalles' => $detallesLimpios
    ];
}

try {
    $pdo = conectar();

    switch ($metodo) {

        // ============================================================
        // GET: Listar todos o consultar uno por ?id= (numérico o slug)
        // ============================================================
        case 'GET':
            if (isset($_GET['id'])) {
                $idParam = trim((string) $_GET['id']);
                if ($idParam === '') {
                    responder(['error' => 'Identificador de paquete inválido.'], 400);
                }

                if (ctype_digit($idParam)) {
                    $stmt = $pdo->prepare('SELECT * FROM paquetes WHERE id_paquete = :id LIMIT 1');
                    $stmt->execute(['id' => (int) $idParam]);
                } else {
                    $stmt = $pdo->prepare('SELECT * FROM paquetes WHERE slug = :slug LIMIT 1');
                    $stmt->execute(['slug' => $idParam]);
                }

                $fila = $stmt->fetch();
                if (!$fila) {
                    responder(['error' => 'No se encontró el paquete solicitado.'], 404);
                }

                responder(formatearPaquete($pdo, $fila), 200);
            }

            $stmt = $pdo->prepare('SELECT * FROM paquetes ORDER BY id_paquete ASC');
            $stmt->execute();
            $filas = $stmt->fetchAll();

            $resultado = [];
            foreach ($filas as $fila) {
                $resultado[] = formatearPaquete($pdo, $fila);
            }

            responder($resultado, 200);
            break;

        // ============================================================
        // POST: Crear paquete y sus detalles en transacción
        // ============================================================
        case 'POST':
            $entrada = leerCuerpoJSON();
            $datos = validarPaquete($entrada);

            // Verificar que el slug no exista
            $stmtDup = $pdo->prepare('SELECT id_paquete FROM paquetes WHERE slug = :slug LIMIT 1');
            $stmtDup->execute(['slug' => $datos['slug']]);
            if ($stmtDup->fetch()) {
                responder(['error' => 'Ya existe un paquete con ese identificador (slug).'], 409);
            }

            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare(
                    'INSERT INTO paquetes (slug, nombre, badge, precio, moneda, resumen, imagen, alt, enlace)
                     VALUES (:slug, :nombre, :badge, :precio, :moneda, :resumen, :imagen, :alt, :enlace)'
                );
                $stmt->execute([
                    'slug'    => $datos['slug'],
                    'nombre'  => $datos['nombre'],
                    'badge'   => $datos['badge'],
                    'precio'  => $datos['precio'],
                    'moneda'  => $datos['moneda'],
                    'resumen' => $datos['resumen'],
                    'imagen'  => $datos['imagen'],
                    'alt'     => $datos['alt'],
                    'enlace'  => $datos['enlace']
                ]);

                $nuevoId = (int) $pdo->lastInsertId();

                if (!empty($datos['detalles'])) {
                    $stmtDet = $pdo->prepare(
                        'INSERT INTO paquete_detalles (id_paquete, destacado, texto, orden)
                         VALUES (:id_paquete, :destacado, :texto, :orden)'
                    );
                    foreach ($datos['detalles'] as $det) {
                        $stmtDet->execute([
                            'id_paquete' => $nuevoId,
                            'destacado'  => $det['destacado'],
                            'texto'      => $det['texto'],
                            'orden'      => $det['orden']
                        ]);
                    }
                }

                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $ex;
            }

            $stmtGet = $pdo->prepare('SELECT * FROM paquetes WHERE id_paquete = :id');
            $stmtGet->execute(['id' => $nuevoId]);
            responder(formatearPaquete($pdo, $stmtGet->fetch()), 201);
            break;

        // ============================================================
        // PUT: Actualizar paquete y reemplazar sus detalles en transacción
        // ============================================================
        case 'PUT':
            $idPaquete = obtenerIdGet('id');
            $entrada = leerCuerpoJSON();
            $datos = validarPaquete($entrada);

            $stmtExiste = $pdo->prepare('SELECT id_paquete FROM paquetes WHERE id_paquete = :id LIMIT 1');
            $stmtExiste->execute(['id' => $idPaquete]);
            if (!$stmtExiste->fetch()) {
                responder(['error' => 'Paquete no encontrado.'], 404);
            }

            // Verificar slug duplicado en otro registro
            $stmtDup = $pdo->prepare('SELECT id_paquete FROM paquetes WHERE slug = :slug AND id_paquete <> :id LIMIT 1');
            $stmtDup->execute(['slug' => $datos['slug'], 'id' => $idPaquete]);
            if ($stmtDup->fetch()) {
                responder(['error' => 'Ya existe otro paquete con ese identificador (slug).'], 409);
            }

            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare(
                    'UPDATE paquetes
                        SET slug = :slug,
                            nombre = :nombre,
                            badge = :badge,
                            precio = :precio,
                            moneda = :moneda,
                            resumen = :resumen,
                            imagen = :imagen,
                            alt = :alt,
                            enlace = :enlace
                      WHERE id_paquete = :id'
                );
                $stmt->execute([
                    'slug'    => $datos['slug'],
                    'nombre'  => $datos['nombre'],
                    'badge'   => $datos['badge'],
                    'precio'  => $datos['precio'],
                    'moneda'  => $datos['moneda'],
                    'resumen' => $datos['resumen'],
                    'imagen'  => $datos['imagen'],
                    'alt'     => $datos['alt'],
                    'enlace'  => $datos['enlace'],
                    'id'      => $idPaquete
                ]);

                // Reemplazar detalles solo si se envió el arreglo 'detalles' en el payload
                if (array_key_exists('detalles', $entrada)) {
                    $pdo->prepare('DELETE FROM paquete_detalles WHERE id_paquete = :id')
                        ->execute(['id' => $idPaquete]);

                    if (!empty($datos['detalles'])) {
                        $stmtDet = $pdo->prepare(
                            'INSERT INTO paquete_detalles (id_paquete, destacado, texto, orden)
                             VALUES (:id_paquete, :destacado, :texto, :orden)'
                        );
                        foreach ($datos['detalles'] as $det) {
                            $stmtDet->execute([
                                'id_paquete' => $idPaquete,
                                'destacado'  => $det['destacado'],
                                'texto'      => $det['texto'],
                                'orden'      => $det['orden']
                            ]);
                        }
                    }
                }

                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $ex;
            }

            $stmtGet = $pdo->prepare('SELECT * FROM paquetes WHERE id_paquete = :id');
            $stmtGet->execute(['id' => $idPaquete]);
            responder(formatearPaquete($pdo, $stmtGet->fetch()), 200);
            break;

        // ============================================================
        // DELETE: Eliminar paquete
        // ============================================================
        case 'DELETE':
            $idPaquete = obtenerIdGet('id');

            $stmtExiste = $pdo->prepare('SELECT id_paquete FROM paquetes WHERE id_paquete = :id LIMIT 1');
            $stmtExiste->execute(['id' => $idPaquete]);
            if (!$stmtExiste->fetch()) {
                responder(['error' => 'Paquete no encontrado.'], 404);
            }

            try {
                $stmt = $pdo->prepare('DELETE FROM paquetes WHERE id_paquete = :id');
                $stmt->execute(['id' => $idPaquete]);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') {
                    responder(['error' => 'No se puede eliminar el paquete porque tiene registros relacionados.'], 409);
                }
                throw $e;
            }

            http_response_code(204);
            exit;
    }

} catch (PDOException $e) {
    error_log('[paquetes.php] ' . $e->getMessage());
    responder(['error' => 'Error interno del servidor.'], 500);
}
