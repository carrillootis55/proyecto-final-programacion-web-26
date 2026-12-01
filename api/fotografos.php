<?php
// API REST CRUD para el módulo de fotógrafos.
// Consulta la tabla `fotografos` mediante PDO sin exponer teléfonos en el catálogo público. Los gestores autorizados reciben el valor descifrado.
// GET es público (solo devuelve estado = 'ACTIVO' para usuarios no autenticados;
// admin y gestor_catalogo ven todos).
// POST, PUT y DELETE requieren rol 'admin' o 'gestor_catalogo' + token CSRF.

require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';
require __DIR__ . '/imagenes.php';
require __DIR__ . '/cifrado.php';

establecerCabeceras();

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!in_array($metodo, ['GET', 'POST', 'PUT', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, DELETE');
    responder(['error' => 'Método no permitido.'], 405);
}

if ($metodo !== 'GET') {
    requerirRol(['admin', 'gestor_catalogo']);
    verificarCSRF();
}

function validarFotografo(array $entrada): array
{
    $nombre       = trim($entrada['nombre'] ?? '');
    $especialidad = trim($entrada['especialidad'] ?? '');
    $descripcion  = trim($entrada['descripcion'] ?? '');
    $imagen       = trim($entrada['imagen'] ?? 'assets/imgIndex/gabo.jpg');
    $estado       = strtoupper(trim($entrada['estado'] ?? 'ACTIVO'));
    $telefono = trim($entrada['telefono'] ?? '');

    if (
        mb_strlen($nombre) < 2 || mb_strlen($nombre) > 100 ||
        mb_strlen($especialidad) < 3 || mb_strlen($especialidad) > 120 ||
        mb_strlen($descripcion) < 10 ||
        !rutaImagenValida($imagen) || mb_strlen($imagen) > 255 ||
        !in_array($estado, ['ACTIVO', 'INACTIVO'], true)
    ) {
        responder(['error' => 'Datos de fotógrafo inválidos. Verifica nombre, especialidad, descripción (mín. 10), imagen y estado.'], 422);
    }

    return [
        'nombre'       => $nombre,
        'especialidad' => $especialidad,
        'descripcion'  => $descripcion,
        'imagen'       => $imagen,
        'telefono'     => $telefono,
        'estado'       => $estado
    ];
}

try {
    $pdo = conectar();

    switch ($metodo) {

        case 'GET':
            $esGestor = estaAutenticado() && in_array(obtenerRolSesion(), ['admin', 'gestor_catalogo'], true);

            $esGestor = $esGestor && ($_GET['publico'] ?? '') !== '1';
            $colTelefono = $esGestor ? ', telefono' : '';
            if (isset($_GET['id'])) {
                $id = obtenerIdGet('id');
                $sql = 'SELECT id_fotografo, nombre, especialidad, descripcion, imagen, estado' . $colTelefono . '
                          FROM fotografos
                         WHERE id_fotografo = :id';
                if (!$esGestor) {
                    $sql .= " AND estado = 'ACTIVO'";
                }
                $sql .= ' LIMIT 1';

                $stmt = $pdo->prepare($sql);
                $stmt->execute(['id' => $id]);
                $fotografo = $stmt->fetch();

                if (!$fotografo) {
                    responder(['error' => 'Fotógrafo no encontrado.'], 404);
                }

                $fotografo['id_fotografo'] = (int) $fotografo['id_fotografo'];
                prepararTelefonoPrivado($fotografo);
                responder($fotografo, 200);
            }

            $sql = 'SELECT id_fotografo, nombre, especialidad, descripcion, imagen, estado' . $colTelefono . ' FROM fotografos';
            if (!$esGestor || (isset($_GET['publico']) && $_GET['publico'] === '1')) {
                $sql .= " WHERE estado = 'ACTIVO'";
            }
            $sql .= ' ORDER BY id_fotografo ASC';

            $stmt = $pdo->prepare($sql);
            $stmt->execute();
            $lista = $stmt->fetchAll();

            foreach ($lista as &$item) {
                $item['id_fotografo'] = (int) $item['id_fotografo'];
                prepararTelefonoPrivado($item);
            }
            unset($item);

            responder($lista, 200);
            break;

        case 'POST':
            $entrada = leerCuerpoJSON();
            $datos = validarFotografo($entrada);

            $stmt = $pdo->prepare(
                'INSERT INTO fotografos (nombre, especialidad, descripcion, imagen, telefono, estado)
                 VALUES (:nombre, :especialidad, :descripcion, :imagen, :telefono, :estado)'
            );
            $datos['telefono'] = cifrarTelefono($datos['telefono']);
            $stmt->execute($datos);

            $nuevoId = (int) $pdo->lastInsertId();
            $stmtGet = $pdo->prepare(
                'SELECT id_fotografo, nombre, especialidad, descripcion, imagen, estado
                   FROM fotografos WHERE id_fotografo = :id'
            );
            $stmtGet->execute(['id' => $nuevoId]);
            $creado = $stmtGet->fetch();
            $creado['id_fotografo'] = (int) $creado['id_fotografo'];

            responder($creado, 201);
            break;

        case 'PUT':
            $id = obtenerIdGet('id');
            $entrada = leerCuerpoJSON();
            $datos = validarFotografo($entrada);

            $stmtExiste = $pdo->prepare('SELECT id_fotografo, telefono FROM fotografos WHERE id_fotografo = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            $actual = $stmtExiste->fetch();
            if (!$actual) {
                responder(['error' => 'Fotógrafo no encontrado.'], 404);
            }

            $stmt = $pdo->prepare(
                'UPDATE fotografos
                    SET nombre = :nombre,
                        especialidad = :especialidad,
                        descripcion = :descripcion,
                        imagen = :imagen,
                        estado = :estado,
                        telefono = :telefono
                  WHERE id_fotografo = :id'
            );
            $stmt->execute([
                'nombre'       => $datos['nombre'],
                'especialidad' => $datos['especialidad'],
                'descripcion'  => $datos['descripcion'],
                'imagen'       => $datos['imagen'],
                'estado'       => $datos['estado'],
                'telefono' => array_key_exists('telefono', $entrada) ? cifrarTelefono($datos['telefono']) : $actual['telefono'],
                'id'           => $id
            ]);

            $stmtGet = $pdo->prepare(
                'SELECT id_fotografo, nombre, especialidad, descripcion, imagen, estado
                   FROM fotografos WHERE id_fotografo = :id'
            );
            $stmtGet->execute(['id' => $id]);
            $actualizado = $stmtGet->fetch();
            $actualizado['id_fotografo'] = (int) $actualizado['id_fotografo'];

            responder($actualizado, 200);
            break;

        case 'DELETE':
            $id = obtenerIdGet('id');

            $stmtExiste = $pdo->prepare('SELECT id_fotografo, telefono FROM fotografos WHERE id_fotografo = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            if (!$stmtExiste->fetch()) {
                responder(['error' => 'Fotógrafo no encontrado.'], 404);
            }

            try {
                $stmt = $pdo->prepare('DELETE FROM fotografos WHERE id_fotografo = :id');
                $stmt->execute(['id' => $id]);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') {
                    responder(['error' => 'No se puede eliminar el fotógrafo porque tiene fotografías asociadas en la galería. Puedes cambiar su estado a INACTIVO.'], 409);
                }
                throw $e;
            }

            http_response_code(204);
            exit;
    }

} catch (PDOException $e) {
    error_log('[fotografos.php] ' . $e->getMessage());
    responder(['error' => 'Error interno del servidor.'], 500);
}
