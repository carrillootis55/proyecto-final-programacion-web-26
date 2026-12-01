<?php
// API REST CRUD para el módulo de modelos.
// Consulta la tabla `modelos` mediante PDO sin exponer teléfonos en el catálogo público. Los gestores autorizados reciben el valor descifrado.
// GET es público (solo devuelve estado = 'ACTIVO' para usuarios no autenticados;
// admin y gestor_contenido ven todos).
// POST, PUT y DELETE requieren rol 'admin' o 'gestor_contenido' + token CSRF.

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
    requerirRol(['admin', 'gestor_contenido']);
    verificarCSRF();
}

function validarModelo(array $entrada): array
{
    $nombre      = trim($entrada['nombre'] ?? '');
    $descripcion = trim($entrada['descripcion'] ?? '');
    $imagen      = trim($entrada['imagen'] ?? 'assets/imgIndex/DSC_0586.jpg');
    $estado      = strtoupper(trim($entrada['estado'] ?? 'ACTIVO'));
    $telefono = trim($entrada['telefono'] ?? '');

    if (
        mb_strlen($nombre) < 2 || mb_strlen($nombre) > 100 ||
        mb_strlen($descripcion) < 10 ||
        !rutaImagenValida($imagen) || mb_strlen($imagen) > 255 ||
        !in_array($estado, ['ACTIVO', 'INACTIVO'], true)
    ) {
        responder(['error' => 'Datos de modelo inválidos. Verifica nombre, descripción (mín. 10), imagen y estado.'], 422);
    }

    return [
        'nombre'      => $nombre,
        'descripcion' => $descripcion,
        'imagen'      => $imagen,
        'telefono'    => $telefono,
        'estado'      => $estado
    ];
}

try {
    $pdo = conectar();

    switch ($metodo) {

        case 'GET':
            $esGestor = estaAutenticado() && in_array(obtenerRolSesion(), ['admin', 'gestor_contenido'], true);

            $esGestor = $esGestor && ($_GET['publico'] ?? '') !== '1';
            $colTelefono = $esGestor ? ', telefono' : '';
            if (isset($_GET['id'])) {
                $id = obtenerIdGet('id');
                $sql = 'SELECT id_modelo, nombre, descripcion, imagen, estado' . $colTelefono . '
                          FROM modelos
                         WHERE id_modelo = :id';
                if (!$esGestor) {
                    $sql .= " AND estado = 'ACTIVO'";
                }
                $sql .= ' LIMIT 1';

                $stmt = $pdo->prepare($sql);
                $stmt->execute(['id' => $id]);
                $modelo = $stmt->fetch();

                if (!$modelo) {
                    responder(['error' => 'Modelo no encontrado.'], 404);
                }

                $modelo['id_modelo'] = (int) $modelo['id_modelo'];
                prepararTelefonoPrivado($modelo);
                responder($modelo, 200);
            }

            $sql = 'SELECT id_modelo, nombre, descripcion, imagen, estado' . $colTelefono . ' FROM modelos';
            if (!$esGestor || (isset($_GET['publico']) && $_GET['publico'] === '1')) {
                $sql .= " WHERE estado = 'ACTIVO'";
            }
            $sql .= ' ORDER BY id_modelo ASC';

            $stmt = $pdo->prepare($sql);
            $stmt->execute();
            $lista = $stmt->fetchAll();

            foreach ($lista as &$item) {
                $item['id_modelo'] = (int) $item['id_modelo'];
                prepararTelefonoPrivado($item);
            }
            unset($item);

            responder($lista, 200);
            break;

        case 'POST':
            $entrada = leerCuerpoJSON();
            $datos = validarModelo($entrada);

            $stmt = $pdo->prepare(
                'INSERT INTO modelos (nombre, descripcion, imagen, telefono, estado)
                 VALUES (:nombre, :descripcion, :imagen, :telefono, :estado)'
            );
            $datos['telefono'] = cifrarTelefono($datos['telefono']);
            $stmt->execute($datos);

            $nuevoId = (int) $pdo->lastInsertId();
            $stmtGet = $pdo->prepare(
                'SELECT id_modelo, nombre, descripcion, imagen, estado
                   FROM modelos WHERE id_modelo = :id'
            );
            $stmtGet->execute(['id' => $nuevoId]);
            $creado = $stmtGet->fetch();
            $creado['id_modelo'] = (int) $creado['id_modelo'];

            responder($creado, 201);
            break;

        case 'PUT':
            $id = obtenerIdGet('id');
            $entrada = leerCuerpoJSON();
            $datos = validarModelo($entrada);

            $stmtExiste = $pdo->prepare('SELECT id_modelo, telefono FROM modelos WHERE id_modelo = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            $actual = $stmtExiste->fetch();
            if (!$actual) {
                responder(['error' => 'Modelo no encontrado.'], 404);
            }

            $stmt = $pdo->prepare(
                'UPDATE modelos
                    SET nombre = :nombre,
                        descripcion = :descripcion,
                        imagen = :imagen,
                        estado = :estado,
                        telefono = :telefono
                  WHERE id_modelo = :id'
            );
            $stmt->execute([
                'nombre'      => $datos['nombre'],
                'descripcion' => $datos['descripcion'],
                'imagen'      => $datos['imagen'],
                'estado'      => $datos['estado'],
                'telefono' => array_key_exists('telefono', $entrada) ? cifrarTelefono($datos['telefono']) : $actual['telefono'],
                'id'          => $id
            ]);

            $stmtGet = $pdo->prepare(
                'SELECT id_modelo, nombre, descripcion, imagen, estado
                   FROM modelos WHERE id_modelo = :id'
            );
            $stmtGet->execute(['id' => $id]);
            $actualizado = $stmtGet->fetch();
            $actualizado['id_modelo'] = (int) $actualizado['id_modelo'];

            responder($actualizado, 200);
            break;

        case 'DELETE':
            $id = obtenerIdGet('id');

            $stmtExiste = $pdo->prepare('SELECT id_modelo, telefono FROM modelos WHERE id_modelo = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            if (!$stmtExiste->fetch()) {
                responder(['error' => 'Modelo no encontrado.'], 404);
            }

            try {
                $stmt = $pdo->prepare('DELETE FROM modelos WHERE id_modelo = :id');
                $stmt->execute(['id' => $id]);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') {
                    responder(['error' => 'No se puede eliminar el modelo porque tiene fotografías asociadas en la galería. Puedes cambiar su estado a INACTIVO.'], 409);
                }
                throw $e;
            }

            http_response_code(204);
            exit;
    }

} catch (PDOException $e) {
    error_log('[modelos.php] ' . $e->getMessage());
    responder(['error' => 'Error interno del servidor.'], 500);
}

